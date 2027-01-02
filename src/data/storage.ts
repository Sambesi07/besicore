import { openDB, type IDBPDatabase } from 'idb';
import { COLLECTION_NAMES, emptyData, type CollectionName, type Data } from './schema';

export type Op =
  | { type: 'put'; collection: CollectionName; record: { id: string; updatedAt: string } }
  | { type: 'delete'; collection: CollectionName; id: string };

/** Austauschbare Speicherschicht. Eine spätere Synchronisation setzt an denselben Operationen an. */
export interface Storage {
  load(): Promise<Data>;
  apply(ops: Op[]): Promise<void>;
  replaceAll(data: Data): Promise<void>;
}

/** Erhöhen, sobald `collections` einen neuen Bereich bekommt. Vorhandene Bereiche bleiben dabei unverändert. */
const DB_VERSION = 2;

interface Events {
  /** Ein anderes Fenster mit älterer Version hält die Datenbank offen. */
  onBlocked?: () => void;
  /** Ein anderes Fenster braucht eine neuere Datenbank, diese Verbindung ist jetzt geschlossen. */
  onOutdated?: () => void;
}

export class IndexedDbStorage implements Storage {
  private db: Promise<IDBPDatabase>;
  constructor(name = 'besicore', { onBlocked, onOutdated }: Events = {}) {
    this.db = openDB(name, DB_VERSION, {
      blocked: () => onBlocked?.(),
      blocking: (_current, _next, event) => { (event.target as IDBDatabase).close(); onOutdated?.(); },
      upgrade(db) {
        for (const c of COLLECTION_NAMES) if (!db.objectStoreNames.contains(c)) db.createObjectStore(c, { keyPath: 'id' });
      },
    });
  }
  async load(): Promise<Data> {
    const tx = (await this.db).transaction(COLLECTION_NAMES);
    const data = emptyData();
    await Promise.all(COLLECTION_NAMES.map(async (c) => {
      const target = data[c] as Record<string, unknown>;
      for (const rec of await tx.objectStore(c).getAll()) target[rec.id] = rec;
    }));
    return data;
  }
  /** Alle Änderungen eines Vorgangs landen gemeinsam oder gar nicht in der Datenbank. */
  async apply(ops: Op[]): Promise<void> {
    if (!ops.length) return;
    const tx = (await this.db).transaction([...new Set(ops.map((o) => o.collection))], 'readwrite');
    for (const o of ops) {
      if (o.type === 'put') void tx.objectStore(o.collection).put(o.record).catch(() => {});
      else void tx.objectStore(o.collection).delete(o.id).catch(() => {});
    }
    await tx.done;
  }
  async replaceAll(data: Data): Promise<void> {
    const tx = (await this.db).transaction(COLLECTION_NAMES, 'readwrite');
    for (const c of COLLECTION_NAMES) {
      const store = tx.objectStore(c);
      void store.clear().catch(() => {});
      for (const rec of Object.values(data[c])) void store.put(rec).catch(() => {});
    }
    await tx.done;
  }
}
