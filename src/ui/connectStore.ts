import { create } from 'zustand';
import { go } from './nav';

/** Which connection is open in Settings, so any page can lead straight to the one it needs. */
export const useConnect = create<{ id: string | null }>(() => ({ id: null }));
export const closeConnection = () => useConnect.setState({ id: null });
export function openConnection(id: string) {
  go('settings');
  useConnect.setState({ id });
}
