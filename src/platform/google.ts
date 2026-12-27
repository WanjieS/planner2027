import { sha256 } from '@noble/hashes/sha2.js';
import { getRandomBytes } from 'expo-crypto';
import { openAuthSessionAsync } from 'expo-web-browser';
import { Platform } from 'react-native';
import { authUrl, codeFrom, exchangeCode, GoogleError, redirectFor, refreshAccess, revoke, type Tokens, validClientId } from '../lib/google';
import { keepOpen } from '../lib/hold';
import { secrets } from './secrets';

const SLOT = 'bloom.google';
const PACKAGE = 'ke.bloom.planner';
/** The long-lived half of the sign-in. The short-lived access token stays in memory and is never saved. */
type Saved = { clientId: string; refresh: string; scopes: string[] };
let live: Tokens | null = null;

const saved = async (): Promise<Saved | null> => JSON.parse((await secrets.get(SLOT)) ?? 'null') as Saved | null;
export const googleScopes = async () => (await saved())?.scopes ?? [];
export const googleClientId = async () => (await saved())?.clientId ?? '';

const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export async function signInToGoogle(rawId: string, scopes: string[]) {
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
  if (!scopes.every((s) => t.scopes.includes(s))) throw new GoogleError('One of the boxes on the Google page was left unticked. Try again and allow each one.');
  live = t;
  await secrets.set(SLOT, JSON.stringify({ clientId, refresh: t.refresh, scopes: t.scopes } satisfies Saved));
}

export async function googleAccess(): Promise<string> {
  if (live && live.expiresAt > Date.now()) return live.access;
  const s = await saved();
  if (!s) throw new GoogleError('Connect Google again. Sign-ins are not part of a backup.', true);
  live = await refreshAccess(fetch, s, Date.now());
  return live.access;
}

export async function signOutOfGoogle() {
  live = null;
  const s = await saved();
  await secrets.remove(SLOT);
  // Best effort: with no signal, the token is still gone from this phone.
  if (s) await revoke(fetch, s.refresh).catch(() => {});
}
