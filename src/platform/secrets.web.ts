import type { SecretStore } from '../lib/vault';

/** Browser preview only: kept in memory and gone on refresh. */
const map = new Map<string, string>();
export const secrets: SecretStore = {
  get: async (k) => map.get(k) ?? null,
  set: async (k, v) => void map.set(k, v),
  remove: async (k) => void map.delete(k),
  biometricsReady: async () => false,
  getWithBiometrics: async () => null,
  setWithBiometrics: async () => {},
};
