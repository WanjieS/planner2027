import * as SecureStore from 'expo-secure-store';
import type { SecretStore } from '../lib/vault';

/** Readable only on this phone, only while it is unlocked, and never copied into a phone backup. */
const here: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const bio: SecureStore.SecureStoreOptions = {
  ...here,
  requireAuthentication: true,
  authenticationPrompt: 'Open your planner',
  keychainService: 'bloom.biometric',
};

export const secrets: SecretStore = {
  get: (k) => SecureStore.getItemAsync(k, here),
  set: (k, v) => SecureStore.setItemAsync(k, v, here),
  remove: async (k) => {
    await SecureStore.deleteItemAsync(k, here);
    await SecureStore.deleteItemAsync(k, bio);
  },
  biometricsReady: async () => SecureStore.canUseBiometricAuthentication(),
  getWithBiometrics: async (k) => {
    try {
      return await SecureStore.getItemAsync(k, bio);
    } catch {
      return null; // Cancelled, locked out, or a new face or finger was enrolled. The PIN still works.
    }
  },
  setWithBiometrics: (k, v) => SecureStore.setItemAsync(k, v, bio),
};
