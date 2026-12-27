import { sha256 } from '@noble/hashes/sha2.js';
import { getRandomBytes } from 'expo-crypto';
import { openAuthSessionAsync } from 'expo-web-browser';
import { Platform } from 'react-native';
import BloomGoogle from '../../modules/bloom-google';
import { allows, authUrl, codeFrom, exchangeCode, GoogleError, playProblem, redirectFor, refreshAccess, revoke, type Tokens, validClientId } from '../lib/google';
import { keepOpen } from '../lib/hold';
import { secrets } from './secrets';

/** Classroom signs in on its own, because a school account is often not the everyday one. */
export type Account = 'main' | 'school';
const SLOT: Record<Account, string> = { main: 'bloom.google', school: 'bloom.google.school' };
/**
 * iPhone keeps the long-lived half of the sign-in. Android keeps only which account was chosen, and asks
 * Google Play services for access each time. The short-lived access token is never saved on either.
 */
type Saved = { clientId?: string; refresh?: string; account?: string; scopes: string[] };
const live: Partial<Record<Account, Tokens>> = {};
const other = (who: Account): Account => (who === 'main' ? 'school' : 'main');

async function saved(who: Account): Promise<Saved | null> {
  const s = JSON.parse((await secrets.get(SLOT[who])) ?? 'null') as Saved | null;
  return s && (Platform.OS === 'android' ? s.account : s.refresh) ? s : null;
}
export const googleScopes = async (who: Account = 'main') => (await saved(who))?.scopes ?? [];
/** The same client ID usually serves both, so one fills in the other. */
export const googleClientId = async (who: Account = 'main') => ((await saved(who)) ?? (await saved(other(who))))?.clientId ?? '';

const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const UNTICKED = 'One of the boxes on the Google page was left unticked. Try again and allow each one.';
const CLOSED = 'Google sign-in was closed before it finished.';

/** Google's own sign-in on Android, which no longer accepts the browser kind used on iPhone. */
const play = () => {
  if (!BloomGoogle) throw new GoogleError('Google sign-in is missing from this version of the app. Install the newest one.');
  return BloomGoogle;
};
const viaPlay = async <T,>(job: () => Promise<T>): Promise<T> => {
  try {
    return await job();
  } catch (e) {
    throw e instanceof GoogleError ? e : playProblem((e as { code?: string }).code ?? '', e instanceof Error ? e.message : '');
  }
};

async function signInWithPlay(scopes: string[], who: Account) {
  // Adding a second service keeps the account already in use.
  const account = (await saved(who))?.account ?? (await viaPlay(() => keepOpen(() => play().chooseAccount())));
  if (!account) throw new GoogleError(CLOSED);
  const grant = await viaPlay(() => keepOpen(() => play().authorize(account, scopes, true)));
  if (!grant) throw new GoogleError(CLOSED);
  if (!allows(grant.scopes, scopes)) throw new GoogleError(UNTICKED);
  live[who] = { access: grant.token, expiresAt: Date.now() + FRESH, scopes: grant.scopes };
  await secrets.set(SLOT[who], JSON.stringify({ account, scopes: grant.scopes } satisfies Saved));
}

/** Play services does not say how long a token has left, so it is asked again after a minute. */
const FRESH = 60_000;
async function accessFromPlay(who: Account, s: Saved): Promise<string> {
  const old = live[who];
  delete live[who];
  // Dropping the last token first means one that Google has cancelled cannot come back from the cache.
  if (old) await play().clearToken(old.access).catch(() => {});
  const grant = await viaPlay(() => play().authorize(s.account!, s.scopes, false));
  if (!grant) throw new GoogleError('Google ended this sign-in. Disconnect, then connect again.', true);
  live[who] = { access: grant.token, expiresAt: Date.now() + FRESH, scopes: grant.scopes };
  return grant.token;
}

/** `rawId` is only used on iPhone. */
export async function signInToGoogle(rawId: string, scopes: string[], who: Account = 'main') {
  if (Platform.OS === 'web') throw new GoogleError('Google sign-in works in the phone app.');
  if (Platform.OS === 'android') return signInWithPlay(scopes, who);
  const clientId = rawId.trim();
  if (!validClientId(clientId)) throw new GoogleError('That does not look like a Google client ID. It ends in .apps.googleusercontent.com.');
  const verifier = b64url(getRandomBytes(48));
  const state = b64url(getRandomBytes(24));
  const redirect = redirectFor(clientId);
  const challenge = b64url(sha256(new TextEncoder().encode(verifier)));
  // The phone's own browser shows Google's page, so the password never passes through this app.
  const r = await keepOpen(() => openAuthSessionAsync(authUrl({ clientId, redirect, scopes, challenge, state }), redirect));
  if (r.type !== 'success') throw new GoogleError(CLOSED);
  const t = await exchangeCode(fetch, { clientId, redirect, code: codeFrom(r.url, state), verifier }, Date.now());
  if (!t.refresh) throw new GoogleError('Google did not give lasting access. Please try again.');
  if (!allows(t.scopes, scopes)) throw new GoogleError(UNTICKED);
  live[who] = t;
  await secrets.set(SLOT[who], JSON.stringify({ clientId, refresh: t.refresh, scopes: t.scopes } satisfies Saved));
}

export async function googleAccess(who: Account = 'main'): Promise<string> {
  const now = live[who];
  if (now && now.expiresAt > Date.now()) return now.access;
  const s = await saved(who);
  if (!s) throw new GoogleError('Connect Google again. Sign-ins are not part of a backup.', true);
  if (Platform.OS === 'android') return accessFromPlay(who, s);
  const next = await refreshAccess(fetch, { clientId: s.clientId!, refresh: s.refresh! }, Date.now());
  live[who] = next;
  return next.access;
}

export async function signOutOfGoogle(who: Account = 'main') {
  delete live[who];
  const s = await saved(who);
  await secrets.remove(SLOT[who]);
  if (!s) return;
  // Best effort: with no signal, the sign-in is still gone from this device.
  if (Platform.OS !== 'android') await revoke(fetch, s.refresh!).catch(() => {});
  // Google withdraws everything the app holds for an account, so one still in use by the other sign-in is left.
  else if ((await saved(other(who)))?.account !== s.account) await play().revoke(s.account!, s.scopes).catch(() => {});
}
