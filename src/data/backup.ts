import { z } from 'zod';
import { COLLECTION_NAMES, collections, emptyData, SCHEMA_VERSION, type CollectionName, type Data } from './schema';

export interface Backup { format: 'besicore-backup'; version: number; exportedAt: string; data: Data }

export const createBackup = (data: Data, exportedAt: string): Backup => ({
  format: 'besicore-backup', version: SCHEMA_VERSION, exportedAt, data,
});

const envelope = z.object({
  format: z.literal('besicore-backup'),
  version: z.number().int().positive(),
  exportedAt: z.string(),
  data: z.record(z.string(), z.unknown()),
});

export class BackupError extends Error {}

/** Prüft jede Sicherung vollständig, bevor irgendetwas überschrieben wird. */
export function parseBackup(json: string): Backup {
  let raw: unknown;
  try { raw = JSON.parse(json); } catch { throw new BackupError('Die Datei enthält kein gültiges JSON.'); }
  const env = envelope.safeParse(raw);
  if (!env.success) throw new BackupError('Die Datei ist keine BesiCore-Sicherung.');
  if (env.data.version > SCHEMA_VERSION) {
    throw new BackupError('Die Sicherung stammt aus einer neueren App-Version. Aktualisiere zuerst BesiCore.');
  }
  return { ...env.data, data: parseData(env.data.data) };
}

export function parseData(raw: Record<string, unknown>): Data {
  const data = emptyData();
  for (const name of COLLECTION_NAMES) {
    const parsed = z.record(z.string(), collections[name]).safeParse(raw[name] ?? {});
    if (!parsed.success) {
      throw new BackupError(`Die Sicherung ist beschädigt (Bereich „${name}“: ${parsed.error.issues[0]?.path.join('.')}).`);
    }
    for (const [key, rec] of Object.entries(parsed.data)) {
      if (rec.id !== key) throw new BackupError(`Die Sicherung ist beschädigt (Bereich „${name}“: ID passt nicht).`);
    }
    (data as Record<CollectionName, unknown>)[name] = parsed.data;
  }
  if (!data.settings.settings) throw new BackupError('Die Sicherung enthält keine Einstellungen.');
  return data;
}

/**
 * Führt zwei Datenstände zusammen: je Datensatz gewinnt die neuere Änderung,
 * Löschvermerke verhindern, dass Gelöschtes zurückkehrt. Basis für eine spätere Synchronisation.
 */
export function mergeData(local: Data, remote: Data): Data {
  const out = emptyData();
  for (const name of COLLECTION_NAMES) {
    const target = out[name] as Record<string, { id: string; updatedAt: string }>;
    for (const side of [local, remote]) {
      for (const rec of Object.values(side[name]) as { id: string; updatedAt: string }[]) {
        const seen = target[rec.id];
        if (!seen || rec.updatedAt > seen.updatedAt) target[rec.id] = rec;
      }
    }
  }
  for (const t of Object.values(out.tombstones)) {
    const target = out[t.collection as CollectionName] as Record<string, { updatedAt: string }> | undefined;
    const rec = target?.[t.recordId];
    if (!rec) continue;
    if (rec.updatedAt <= t.updatedAt) delete target![t.recordId];
    else delete out.tombstones[t.id];
  }
  return out;
}
