/**
 * Zweitkopie aller Daten als Datei im App-Verzeichnis der iPhone-App.
 * iOS darf den Browser-Speicher einer WebView bei Platzmangel leeren; diese Datei bleibt erhalten
 * und wird beim Start automatisch zurückgelesen.
 */
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { createBackup, parseBackup } from '../data/backup';
import type { Data } from '../data/schema';
import { isNative } from './platform';

const FILE = { path: 'besicore-daten.json', directory: Directory.Library, encoding: Encoding.UTF8 };

export async function writeMirror(data: Data): Promise<void> {
  if (!isNative() || !data.settings.settings) return;
  try {
    await Filesystem.writeFile({ ...FILE, data: JSON.stringify(createBackup(data, new Date().toISOString())) });
  } catch (e) {
    console.error('Zweitkopie konnte nicht geschrieben werden', e);
  }
}

export async function readMirror(): Promise<Data | null> {
  if (!isNative()) return null;
  try {
    const { data } = await Filesystem.readFile(FILE);
    return parseBackup(data as string).data;
  } catch {
    return null;
  }
}
