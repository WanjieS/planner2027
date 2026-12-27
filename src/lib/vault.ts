import { gcm } from '@noble/ciphers/aes.js';
import { scryptAsync } from '@noble/hashes/scrypt.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';

/**
 * The database key is random and never stored in the clear. One copy is sealed with a key derived
 * from the PIN; an optional second copy sits behind Face ID or fingerprint. Both live in the
 * Keychain or Keystore, so guessing PINs offline first needs the phone's secure hardware.
 */
export interface SecretStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
  biometricsReady(): Promise<boolean>;
  /** Shows the system biometric prompt. Null when cancelled, failed or no longer valid. */
  getWithBiometrics(key: string): Promise<string | null>;
  setWithBiometrics(key: string, value: string): Promise<void>;
}

type Sealed = { v: 1; salt: string; nonce: string; box: string; N: number };
type Attempts = { fails: number; until: number };

const PIN_BOX = 'bloom.pin';
const BIO_KEY = 'bloom.bio';
const BIO_ON = 'bloom.bio.on';
const ATTEMPTS = 'bloom.attempts';
const FREE_TRIES = 5;

export type UnlockResult = { ok: true; key: string } | { ok: false; reason: 'wrong' | 'wait' | 'none'; waitMs: number };

export const isPin = (s: string) => /^\d{6}$/.test(s);

/** Refuses the PINs that anyone would try first. */
export function weakPin(pin: string): boolean {
  if (/^(\d)\1{5}$/.test(pin) || /^(\d\d)\1\1$/.test(pin) || /^(\d{3})\1$/.test(pin)) return true;
  return '01234567890'.includes(pin) || '09876543210'.includes(pin);
}

/** 30 s after the fifth miss, doubling up to an hour. */
export const lockoutMs = (fails: number) => (fails < FREE_TRIES ? 0 : Math.min(3_600_000, 30_000 * 2 ** (fails - FREE_TRIES)));

export class Vault {
  constructor(
    private store: SecretStore,
    private random: (n: number) => Uint8Array,
    private now: () => number = Date.now,
    private cost = 2 ** 14,
  ) {}

  async exists() {
    return (await this.store.get(PIN_BOX)) !== null;
  }

  async create(pin: string): Promise<string> {
    const key = bytesToHex(this.random(32));
    await this.setPin(pin, key);
    return key;
  }

  async setPin(pin: string, key: string) {
    if (!isPin(pin)) throw new Error('PIN must be six digits');
    const salt = this.random(16);
    const nonce = this.random(12);
    const box = gcm(await this.derive(pin, salt, this.cost), nonce).encrypt(hexToBytes(key));
    const sealed: Sealed = { v: 1, salt: bytesToHex(salt), nonce: bytesToHex(nonce), box: bytesToHex(box), N: this.cost };
    await this.store.set(PIN_BOX, JSON.stringify(sealed));
    await this.store.remove(ATTEMPTS);
  }

  async waitMs(): Promise<number> {
    const a = await this.attempts();
    // A clock wound back must not shorten or stretch the wait beyond its own length.
    return Math.min(Math.max(0, a.until - this.now()), lockoutMs(a.fails));
  }

  async unlockWithPin(pin: string): Promise<UnlockResult> {
    const raw = await this.store.get(PIN_BOX);
    if (!raw) return { ok: false, reason: 'none', waitMs: 0 };
    const wait = await this.waitMs();
    if (wait > 0) return { ok: false, reason: 'wait', waitMs: wait };

    // Count the try before checking it, so closing the app mid-check does not give a free guess.
    const { fails } = await this.attempts();
    const next = fails + 1;
    await this.store.set(ATTEMPTS, JSON.stringify({ fails: next, until: this.now() + lockoutMs(next) }));
    const s = JSON.parse(raw) as Sealed;
    try {
      const key = gcm(await this.derive(pin, hexToBytes(s.salt), s.N), hexToBytes(s.nonce)).decrypt(hexToBytes(s.box));
      await this.store.remove(ATTEMPTS);
      return { ok: true, key: bytesToHex(key) };
    } catch {
      return { ok: false, reason: 'wrong', waitMs: lockoutMs(next) };
    }
  }

  async biometricsOn() {
    return (await this.store.get(BIO_ON)) === '1' && (await this.store.biometricsReady());
  }

  async enableBiometrics(key: string) {
    await this.store.setWithBiometrics(BIO_KEY, key);
    await this.store.set(BIO_ON, '1');
  }

  async disableBiometrics() {
    await this.store.remove(BIO_ON);
    await this.store.remove(BIO_KEY);
  }

  async unlockWithBiometrics(): Promise<string | null> {
    const key = await this.store.getWithBiometrics(BIO_KEY);
    if (!key || !/^[0-9a-f]{64}$/.test(key)) return null;
    await this.store.remove(ATTEMPTS);
    return key;
  }

  async destroy() {
    for (const k of [PIN_BOX, BIO_KEY, BIO_ON, ATTEMPTS]) await this.store.remove(k);
  }

  private derive(pin: string, salt: Uint8Array, N: number) {
    return scryptAsync(utf8ToBytes(pin), salt, { N, r: 8, p: 1, dkLen: 32, asyncTick: 12 });
  }

  private async attempts(): Promise<Attempts> {
    const raw = await this.store.get(ATTEMPTS);
    return raw ? (JSON.parse(raw) as Attempts) : { fails: 0, until: 0 };
  }
}
