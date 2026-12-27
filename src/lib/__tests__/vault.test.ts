import { randomBytes } from 'node:crypto';
import { lockoutMs, type SecretStore, Vault, weakPin } from '../vault';

function memory(): SecretStore & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    get: async (k) => map.get(k) ?? null,
    set: async (k, v) => void map.set(k, v),
    remove: async (k) => void map.delete(k),
    biometricsReady: async () => true,
    getWithBiometrics: async (k) => map.get(k) ?? null,
    setWithBiometrics: async (k, v) => void map.set(k, v),
  };
}
let clock = 1_000_000;
const make = (s: SecretStore) => new Vault(s, (n) => new Uint8Array(randomBytes(n)), () => clock, 2 ** 8);

test('PIN opens the vault, and the key is never stored in the clear', async () => {
  const s = memory();
  const key = await make(s).create('280427');
  expect(key).toMatch(/^[0-9a-f]{64}$/);
  expect([...s.map.values()].join()).not.toContain(key);
  expect(await make(s).unlockWithPin('280427')).toEqual({ ok: true, key });
  expect(await make(s).unlockWithPin('280428')).toMatchObject({ ok: false, reason: 'wrong' });
});

test('five misses start a wait that survives a restart, and even the right PIN must wait', async () => {
  const s = memory();
  await make(s).create('280427');
  for (let i = 0; i < 5; i++) await make(s).unlockWithPin('111112');
  expect(await make(s).unlockWithPin('280427')).toMatchObject({ ok: false, reason: 'wait', waitMs: 30_000 });
  clock -= 10_000_000;
  expect(await make(s).waitMs()).toBe(30_000);
  clock += 10_000_000 + 30_001;
  expect((await make(s).unlockWithPin('280427')).ok).toBe(true);
  expect(await make(s).waitMs()).toBe(0);
  expect(lockoutMs(50)).toBe(3_600_000);
});

test('changing the PIN keeps the key; tampering is rejected', async () => {
  const s = memory();
  const v = make(s);
  const key = await v.create('280427');
  await v.setPin('731946', key);
  expect(await v.unlockWithPin('731946')).toEqual({ ok: true, key });
  expect((await v.unlockWithPin('280427')).ok).toBe(false);
  const box = JSON.parse(s.map.get('bloom.pin')!);
  box.box = box.box.replace(/^../, box.box.startsWith('00') ? '01' : '00');
  s.map.set('bloom.pin', JSON.stringify(box));
  expect((await v.unlockWithPin('731946')).ok).toBe(false);
});

test('weak PINs', () => {
  expect(['123456', '654321', '111111', '121212', '123123'].every(weakPin)).toBe(true);
  expect(weakPin('280427')).toBe(false);
});
