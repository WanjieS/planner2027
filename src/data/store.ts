import { useMemo } from 'react';
import { create } from 'zustand';
import type { Db } from './sql';
import { type CollectionName, type Collections, COLLECTIONS, DEFAULT_SETTINGS, type Item, type Settings } from './types';

type Data = { [K in CollectionName]: Record<string, Collections[K]> };
const empty = () => Object.fromEntries(COLLECTIONS.map((c) => [c, {}])) as Data;

/** Everything the screens read. It exists only while BLOOM is unlocked and is wiped on lock. */
export const useData = create<{ data: Data; saveError: string | null }>(() => ({ data: empty(), saveError: null }));

/** Opportunities used to share a folder with a content tracker, under that name. */
function modern(i: Item) {
  i.pillars = i.pillars.map((p) => ((p as string) === 'content' ? 'opps' : p));
}

let db: Db | null = null;
let queue: Promise<unknown> = Promise.resolve();

/** Writes run one after another, so two quick taps can never land in the wrong order. */
function write(job: (db: Db) => Promise<unknown>): Promise<void> {
  const target = db;
  if (!target) return Promise.reject(new Error('BLOOM is locked'));
  const run = queue.then(() => job(target));
  queue = run.catch(() => {});
  return run.then(
    () => {},
    () => useData.setState({ saveError: 'That last change could not be saved. Check that your phone has free space.' }),
  );
}

export async function openStore(next: Db) {
  const rows = await next.all();
  const data = empty();
  for (const r of rows) {
    if (!(r.collection in data)) continue;
    const value = JSON.parse(r.data) as { id: string };
    if (r.collection === 'item') modern(value as Item);
    (data[r.collection as CollectionName] as Record<string, unknown>)[value.id] = value;
  }
  db = next;
  useData.setState({ data, saveError: null });
}

export async function closeStore() {
  const old = db;
  db = null;
  useData.setState({ data: empty(), saveError: null });
  await queue;
  await old?.close();
}

export async function reloadStore() {
  if (db) {
    await queue;
    await openStore(db);
  }
}

export function saveAll<K extends CollectionName>(c: K, items: Collections[K][]): Promise<void> {
  if (!items.length) return Promise.resolve();
  useData.setState((s) => ({ data: { ...s.data, [c]: { ...s.data[c], ...Object.fromEntries(items.map((i) => [i.id, i])) } } }));
  return write((d) => d.put(items.map((i) => ({ collection: c, id: i.id, data: JSON.stringify(i) }))));
}
export const save = <K extends CollectionName>(c: K, item: Collections[K]) => saveAll(c, [item]);

/** Swaps a whole collection for a fresh copy, for records that only mirror another service. */
export async function replaceAll<K extends CollectionName>(c: K, items: Collections[K][], mine: (old: Collections[K]) => boolean = () => true) {
  const keep = new Set(items.map((i) => i.id));
  for (const old of all(c)) if (mine(old) && !keep.has(old.id)) await remove(c, old.id);
  await saveAll(c, items);
}

export function remove(c: CollectionName, id: string): Promise<void> {
  useData.setState((s) => {
    const { [id]: _gone, ...rest } = s.data[c] as Record<string, unknown>;
    return { data: { ...s.data, [c]: rest } as Data };
  });
  return write((d) => d.remove(c, id));
}

export const removeBlob = (id: string) => write((d) => d.removeBlob(id));
export async function getBlob(id: string) {
  if (!db) return null;
  await queue;
  return db?.getBlob(id) ?? null;
}
export const withDb = <T>(job: (d: Db) => Promise<T>): Promise<T> => {
  const target = db;
  if (!target) return Promise.reject(new Error('BLOOM is locked'));
  const run = queue.then(() => job(target));
  queue = run.catch(() => {});
  return run;
};

/** Unlike other writes this one throws, so the caller can keep the original file. */
export const putBlob = (id: string, mime: string, bytes: Uint8Array) => withDb((d) => d.putBlob(id, mime, bytes));

export function useAll<K extends CollectionName>(c: K): Collections[K][] {
  const map = useData((s) => s.data[c]);
  return useMemo(() => Object.values(map) as Collections[K][], [map]);
}
export const all = <K extends CollectionName>(c: K) => Object.values(useData.getState().data[c]) as Collections[K][];

const merge = (s: Settings | undefined): Settings =>
  s ? { ...DEFAULT_SETTINGS, ...s, reminders: { ...DEFAULT_SETTINGS.reminders, ...s.reminders } } : DEFAULT_SETTINGS;
export const settings = () => merge(useData.getState().data.settings.settings);
export function useSettings(): Settings {
  const raw = useData((s) => s.data.settings.settings);
  return useMemo(() => merge(raw), [raw]);
}
export const saveSettings = (patch: Partial<Settings>) => save('settings', { ...settings(), ...patch });
