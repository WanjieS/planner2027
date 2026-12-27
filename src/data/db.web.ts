import type { Db } from './sql';

/** The browser preview keeps data in memory only: closing the tab forgets everything. */
export async function openDb(_keyHex: string): Promise<Db> {
  const rows = new Map<string, { collection: string; data: string }>();
  const blobs = new Map<string, { mime: string; data: Uint8Array }>();
  const phoneOnly = async () => {
    throw new Error('Backups work in the phone app.');
  };
  return {
    all: async () => [...rows.values()],
    put: async (rs) => rs.forEach((r) => rows.set(`${r.collection}/${r.id}`, r)),
    remove: async (c, id) => void rows.delete(`${c}/${id}`),
    putBlob: async (id, mime, data) => void blobs.set(id, { mime, data }),
    getBlob: async (id) => blobs.get(id) ?? null,
    removeBlob: async (id) => void blobs.delete(id),
    exportTo: phoneOnly,
    importFrom: phoneOnly,
    close: async () => {},
  };
}
export const destroyDb = async () => {};
