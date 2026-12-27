import { getRandomBytes } from 'expo-crypto';
import { create } from 'zustand';
import { Vault } from '../lib/vault';
import { sweepTemp } from '../platform/files';
import { setAiKey } from '../platform/ai';
import { secrets } from '../platform/secrets';
import { syncReminders } from '../platform/notify';
import { destroyDb, openDb } from './db';
import { forgetConnections } from './connections';
import { closeStore, openStore } from './store';

export const vault = new Vault(secrets, getRandomBytes);

export const useSession = create<{ status: 'starting' | 'new' | 'locked' | 'open' }>(() => ({ status: 'starting' }));

/** Lives in memory only while unlocked. Needed to change the PIN or turn biometrics on. */
let key: string | null = null;

export async function startSession() {
  sweepTemp();
  useSession.setState({ status: (await vault.exists()) ? 'locked' : 'new' });
}

async function openWith(k: string) {
  await openStore(await openDb(k));
  key = k;
  useSession.setState({ status: 'open' });
}

export async function createPlanner(pin: string) {
  // A database left by an earlier install was sealed with a key that no longer exists.
  await destroyDb();
  await openWith(await vault.create(pin));
}

export async function unlockWithPin(pin: string) {
  const r = await vault.unlockWithPin(pin);
  if (r.ok) await openWith(r.key);
  return r;
}

export async function unlockWithBiometrics(): Promise<boolean> {
  const k = await vault.unlockWithBiometrics();
  if (!k) return false;
  await openWith(k);
  return true;
}

export async function lock() {
  if (useSession.getState().status !== 'open') return;
  key = null;
  useSession.setState({ status: 'locked' });
  await closeStore();
  sweepTemp();
}

export async function changePin(oldPin: string, newPin: string) {
  const r = await vault.unlockWithPin(oldPin);
  if (r.ok) await vault.setPin(newPin, r.key);
  return r;
}

export async function setBiometrics(on: boolean) {
  if (!on) return vault.disableBiometrics();
  if (!key) throw new Error('BLOOM is locked');
  await vault.enableBiometrics(key);
}

/** Deletes everything. There is no undo and no copy anywhere else. */
export async function eraseEverything() {
  key = null;
  await closeStore();
  await vault.destroy();
  await destroyDb();
  await setAiKey('');
  await forgetConnections();
  await syncReminders([]);
  sweepTemp();
  useSession.setState({ status: 'new' });
}
