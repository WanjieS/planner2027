import { deleteDatabaseAsync, openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { type Db, rawKey, type Row, SCHEMA_VERSION, SQL } from './sql';

const NAME = 'bloom.db';

export async function openDb(keyHex: string): Promise<Db> {
  const db = await openDatabaseAsync(NAME, { useNewConnection: true });
  try {
    await db.execAsync(rawKey(keyHex));
    // Plain SQLite ignores PRAGMA key and would write everything unencrypted, so stop here instead.
    const cipher = await db.getFirstAsync<{ cipher_version: string }>('PRAGMA cipher_version');
    if (!cipher?.cipher_version) throw new Error('This build has no SQLCipher, so BLOOM will not store data in it.');
    await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA secure_delete = ON; PRAGMA temp_store = MEMORY;');
    await db.execAsync(SQL.create);
  } catch (e) {
    await db.closeAsync().catch(() => {});
    throw e;
  }
  return wrap(db);
}

export const destroyDb = async () => {
  await deleteDatabaseAsync(NAME).catch((e) => {
    // Nothing to delete is fine; a file that is still there is not.
    if (!/not found|does not exist/i.test(String(e))) throw e;
  });
};

function wrap(db: SQLiteDatabase): Db {
  const withBackup = async (path: string, passphrase: string, work: () => Promise<void>) => {
    await db.runAsync(SQL.attachBackup, path, passphrase);
    try {
      await work();
    } finally {
      await db.execAsync(SQL.detachBackup);
    }
  };
  return {
    all: () => db.getAllAsync<Row>(SQL.all),
    put: (rows) =>
      db.withTransactionAsync(async () => {
        for (const r of rows) await db.runAsync(SQL.put, r.collection, r.id, r.data, Date.now());
      }),
    remove: async (c, id) => void (await db.runAsync(SQL.remove, c, id)),
    putBlob: async (id, mime, data) => void (await db.runAsync(SQL.putBlob, id, mime, data)),
    getBlob: (id) => db.getFirstAsync<{ mime: string; data: Uint8Array }>(SQL.getBlob, id),
    removeBlob: async (id) => void (await db.runAsync(SQL.removeBlob, id)),
    exportTo: (path, pass) => withBackup(path, pass, () => db.withTransactionAsync(() => db.execAsync(SQL.fillBackup))),
    importFrom: (path, pass) =>
      withBackup(path, pass, async () => {
        await db.getFirstAsync(SQL.backupCount);
        const v = await db.getFirstAsync<{ user_version: number }>(SQL.backupVersion);
        if (!v || v.user_version > SCHEMA_VERSION) throw new Error('This backup was made by a newer version of BLOOM.');
        await db.withTransactionAsync(() => db.execAsync(SQL.restore));
      }),
    close: () => db.closeAsync(),
  };
}
