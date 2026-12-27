import Database from 'better-sqlite3-multiple-ciphers';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rawKey, SQL } from '../sql';

const dir = mkdtempSync(join(tmpdir(), 'bloom-'));
afterAll(() => rmSync(dir, { recursive: true }));

const open = (name: string, key: string) => {
  const db = new Database(join(dir, name));
  db.pragma("cipher = 'sqlcipher'");
  db.exec(rawKey(key));
  return db;
};
const K1 = 'a1'.repeat(32);
const K2 = 'b2'.repeat(32);

test('nothing readable reaches the disk, and only the right key opens it', () => {
  const db = open('main.db', K1);
  db.exec(SQL.create);
  db.prepare(SQL.put).run('tx', '1', '{"party":"SECRET-SHOP"}', 1);
  db.prepare(SQL.put).run('tx', '1', '{"party":"SECRET-SHOP-2"}', 2);
  db.prepare(SQL.putBlob).run('p1', 'image/jpeg', Buffer.from('SECRET-PHOTO'));
  expect(db.prepare(SQL.all).all()).toEqual([{ collection: 'tx', data: '{"party":"SECRET-SHOP-2"}' }]);
  db.close();
  const raw = readFileSync(join(dir, 'main.db')).toString('latin1');
  expect(raw).not.toContain('SECRET');
  expect(raw.startsWith('SQLite format')).toBe(false);
  expect(() => open('main.db', K2).prepare(SQL.all).all()).toThrow(/not a database/);
});

test('a backup restores onto a phone with a different key, and a wrong passphrase changes nothing', () => {
  const a = open('main.db', K1);
  const path = join(dir, 'backup.bloom');
  a.prepare(SQL.attachBackup).run(path, "it's a passphrase");
  a.exec(SQL.fillBackup);
  a.exec(SQL.detachBackup);
  a.close();
  expect(readFileSync(path).toString('latin1')).not.toContain('SECRET');

  const b = open('other.db', K2);
  b.exec(SQL.create);
  b.prepare(SQL.put).run('task', '9', '{"keep":true}', 1);
  expect(() => {
    b.prepare(SQL.attachBackup).run(path, 'wrong');
    b.prepare(SQL.backupCount).get();
  }).toThrow();
  expect(b.prepare(SQL.all).all()).toHaveLength(1);
  try {
    b.exec(SQL.detachBackup);
  } catch {
    // Some builds refuse the attach itself, leaving nothing to detach.
  }

  b.prepare(SQL.attachBackup).run(path, "it's a passphrase");
  expect(b.prepare(SQL.backupVersion).get()).toEqual({ user_version: 1 });
  b.exec(`BEGIN;${SQL.restore}COMMIT;`);
  b.exec(SQL.detachBackup);
  expect(b.prepare(SQL.all).all()).toEqual([{ collection: 'tx', data: '{"party":"SECRET-SHOP-2"}' }]);
  expect((b.prepare(SQL.getBlob).get('p1') as { data: Buffer }).data.toString()).toBe('SECRET-PHOTO');
});

test('keys that are not plain hex never reach the database', () => {
  expect(() => rawKey(`${'a'.repeat(63)}'`)).toThrow();
});
