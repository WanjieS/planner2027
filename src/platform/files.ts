import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import { getBlob, putBlob, withDb } from '../data/store';
import { keepOpen } from '../lib/hold';
import { newId } from '../lib/id';

/** SQLite wants a plain path, while the file APIs hand out encoded file:// addresses. */
const plainPath = (uri: string) => decodeURIComponent(uri.replace(/^file:\/\//, ''));
const temp = (name: string) => new File(Paths.cache, name);

export const canBackUp = true;

/** Moves a temporary file into the encrypted database and deletes the readable copy. */
export async function absorb(uri: string, mime: string): Promise<string> {
  const file = new File(uri);
  const id = newId();
  // Deleted only once it is safely stored, so a failed save can be tried again.
  await putBlob(id, mime, new Uint8Array(await file.arrayBuffer()));
  if (file.exists) file.delete();
  return id;
}

/** Writes a decrypted copy for the player to open. Call `done` as soon as playback ends. */
export async function reveal(id: string): Promise<{ uri: string; done: () => void } | null> {
  const blob = await getBlob(id);
  if (!blob) return null;
  const file = temp(`play-${id}.${blob.mime === 'audio/wav' ? 'wav' : 'm4a'}`);
  if (file.exists) file.delete();
  file.create();
  file.write(blob.data);
  return { uri: file.uri, done: () => file.exists && file.delete() };
}

export async function photoUri(id: string): Promise<string | null> {
  const blob = await getBlob(id);
  if (!blob) return null;
  let s = '';
  for (let i = 0; i < blob.data.length; i += 8192) s += String.fromCharCode(...blob.data.subarray(i, i + 8192));
  return `data:${blob.mime};base64,${btoa(s)}`;
}

export async function pickPhoto(): Promise<string | null> {
  const r = await keepOpen(() => ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 }));
  if (r.canceled || !r.assets[0]) return null;
  // Resizing also re-encodes the picture, which drops the location hidden in the original.
  const image = await ImageManipulator.manipulate(r.assets[0].uri).resize({ width: 1000 }).renderAsync();
  const small = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.75 });
  return absorb(small.uri, 'image/jpeg');
}

export async function shareBackup(passphrase: string, stamp: string): Promise<void> {
  const file = temp(`bloom-${stamp}.bloom`);
  if (file.exists) file.delete();
  try {
    await withDb((d) => d.exportTo(plainPath(file.uri), passphrase));
    await keepOpen(() => Sharing.shareAsync(file.uri, { dialogTitle: 'Save your encrypted backup', mimeType: 'application/octet-stream' }));
  } finally {
    if (file.exists) file.delete();
  }
}

export async function pickBackup(): Promise<string | null> {
  const r = await keepOpen(() => DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true }));
  return r.canceled ? null : (r.assets[0]?.uri ?? null);
}

export async function restoreBackup(uri: string, passphrase: string): Promise<void> {
  try {
    await withDb((d) => d.importFrom(plainPath(uri), passphrase));
  } catch (e) {
    if (/newer version/.test(String(e))) throw e;
    throw new Error('That passphrase does not open this file.');
  } finally {
    const f = new File(uri);
    if (f.exists) f.delete();
  }
}

/** Clears readable copies that a crash may have left behind. */
export function sweepTemp() {
  for (const f of Paths.cache.list()) if (f instanceof File && /^(play-|note-).*\.(wav|m4a)$/.test(f.name)) f.delete();
}
