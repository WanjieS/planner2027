import { create } from 'zustand';
import type { Item } from '../data/types';

/** The quick entry sheet can be opened from anywhere, blank, part filled, or on an existing item. */
export const useEntrySheet = create<{ draft: Partial<Item> | null; n: number }>(() => ({ draft: null, n: 0 }));
export const openEntry = (draft: Partial<Item> = {}) => useEntrySheet.setState((s) => ({ draft, n: s.n + 1 }));
export const closeEntry = () => useEntrySheet.setState({ draft: null });
