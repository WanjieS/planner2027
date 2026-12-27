/**
 * Every statement the app runs, kept apart from the driver so the tests can run the same SQL
 * against a real encrypted database. Records are JSON rows because the app always reads a whole
 * collection into memory, while photos and recordings stay on disk as encrypted blobs.
 */
export const SCHEMA_VERSION = 1;

const TABLES = (db: string) => `
CREATE TABLE IF NOT EXISTS ${db}.records (
  collection TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, updated_at INTEGER NOT NULL,
  PRIMARY KEY (collection, id)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS ${db}.blobs (id TEXT PRIMARY KEY, mime TEXT NOT NULL, data BLOB NOT NULL);
PRAGMA ${db}.user_version = ${SCHEMA_VERSION};`;

export const SQL = {
  create: TABLES('main'),
  all: 'SELECT collection, data FROM records',
  put: `INSERT INTO records (collection, id, data, updated_at) VALUES (?, ?, ?, ?)
        ON CONFLICT (collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
  remove: 'DELETE FROM records WHERE collection = ? AND id = ?',
  putBlob: 'INSERT OR REPLACE INTO blobs (id, mime, data) VALUES (?, ?, ?)',
  getBlob: 'SELECT mime, data FROM blobs WHERE id = ?',
  removeBlob: 'DELETE FROM blobs WHERE id = ?',
  attachBackup: 'ATTACH DATABASE ? AS backup KEY ?',
  detachBackup: 'DETACH DATABASE backup',
  fillBackup: `${TABLES('backup')}
INSERT INTO backup.records SELECT * FROM main.records;
INSERT INTO backup.blobs SELECT * FROM main.blobs;`,
  backupVersion: 'PRAGMA backup.user_version',
  /** Reading a table is what proves the passphrase: SQLCipher only decrypts on first read. */
  backupCount: 'SELECT COUNT(*) AS n FROM backup.records',
  restore: `
DELETE FROM main.records;
DELETE FROM main.blobs;
INSERT INTO main.records SELECT collection, id, data, updated_at FROM backup.records;
INSERT INTO main.blobs SELECT id, mime, data FROM backup.blobs;`,
};

export const rawKey = (hex: string) => {
  if (!/^[0-9a-f]{64}$/.test(hex)) throw new Error('Bad database key');
  return `PRAGMA key = "x'${hex}'"`;
};

export type Row = { collection: string; data: string };
export interface Db {
  all(): Promise<Row[]>;
  put(rows: { collection: string; id: string; data: string }[]): Promise<void>;
  remove(collection: string, id: string): Promise<void>;
  putBlob(id: string, mime: string, data: Uint8Array): Promise<void>;
  getBlob(id: string): Promise<{ mime: string; data: Uint8Array } | null>;
  removeBlob(id: string): Promise<void>;
  exportTo(path: string, passphrase: string): Promise<void>;
  /** Replaces everything with the backup's contents. Changes nothing if the passphrase is wrong. */
  importFrom(path: string, passphrase: string): Promise<void>;
  close(): Promise<void>;
}
