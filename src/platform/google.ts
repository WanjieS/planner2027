import { sha256 } from '@noble/hashes/sha2.js';
import { getRandomBytes } from 'expo-crypto';
import { openAuthSessionAsync } from 'expo-web-browser';
import { Platform } from 'react-native';
import { allows, authUrl, codeFrom, exchangeCode, GoogleError, redirectFor, refreshAccess, revoke, type Tokens, validClientId } from '../lib/google';
import { keepOpen } from '../lib/hold';
import { secrets } from './secrets';

/** Classroom signs in on its own, because a school account is often not the everyday one. */
export type Account = 'main' | 'school';
const SLOT: Record<Account, string> = { main: 'bloom.google', school: 'bloom.google.school' };
const PACKAGE = 'ke.bloom.planner';
/** The long-lived half of the sign-in. The short-lived access token stays in memory and is never saved. */
type Saved = { clientId: string; refresh: string; scopes: string[] };
const live: Partial<Record<Account, Tokens>> = {};

const saved = async (who: Account): Promise<Saved | null> => JSON.parse((await secrets.get(SLOT[who])) ?? 'null') as Saved | null;
export const googleScopes = async (who: Account = 'main') => (await saved(who))?.scopes ?? [];
/** The same client ID usually serves both, so one fills in the other. */
export const googleClientId = async (who: Account = 'main') => ((await saved(who)) ?? (await saved(who === 'main' ? 'school' : 'main')))?.clientId ?? '';

const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export async function signInToGoogle(rawId: string, scopes: string[], who: Account = 'main') {
  if (Platform.OS === 'web') throw new GoogleError('Google sign-in works in the phone app.');
  const clientId = rawId.trim();
  if (!validClientId(clientId)) throw new GoogleError('That does not look like a Google client ID. It ends in .apps.googleusercontent.com.');
  const verifier = b64url(getRandomBytes(48));
  const state = b64url(getRandomBytes(24));
  const redirect = redirectFor(clientId, Platform.OS, PACKAGE);
  const challenge = b64url(sha256(new TextEncoder().encode(verifier)));
  // The phone's own browser shows Google's page, so the password never passes through this app.
  const r = await keepOpen(() => openAuthSessionAsync(authUrl({ clientId, redirect, scopes, challenge, state }), redirect));
  if (r.type !== 'success') throw new GoogleError('Google sign-in was closed before it finished.');
  const t = await exchangeCode(fetch, { clientId, redirect, code: codeFrom(r.url, state), verifier }, Date.now());
  if (!t.refresh) throw new GoogleError('Google did not give lasting access. Please try again.');
  if (!allows(t.scopes, scopes)) throw new GoogleError('One of the boxes on the Google page was left unticked. Try again and allow each one.');
  live[who] = t;
  await secrets.set(SLOT[who], JSON.stringify({ clientId, refresh: t.refresh, scopes: t.scopes } satisfies Saved));
}

export async function googleAccess(who: Account = 'main'): Promise<string> {
  const now = live[who];
  if (now && now.expiresAt > Date.now()) return now.access;
  const s = await saved(who);
  if (!s) throw new GoogleError('Connect Google again. Sign-ins are not part of a backup.', true);
  const next = await refreshAccess(fetch, s, Date.now());
  live[who] = next;
  return next.access;
}

export async function signOutOfGoogle(who: Account = 'main') {
  delete live[who];
  const s = await saved(who);
  await secrets.remove(SLOT[who]);
  // Best effort: with no signal, the token is still gone from this phone.
  if (s) await revoke(fetch, s.refresh).catch(() => {});
}
