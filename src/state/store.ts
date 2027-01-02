import { useMemo } from 'react';
import { create } from 'zustand';
import { mergeData } from '../data/backup';
import { emptyData, type CollectionName, type Data, type RecordOf, type Settings } from '../data/schema';
import { initialData } from '../data/seed';
import { upgradeData } from '../data/upgrade';
import { IndexedDbStorage, type Op, type Storage } from '../data/storage';
import { bookedPayments, type FinanceData } from '../lib/finance';
import { today } from '../lib/dates';
import { readMirror, writeMirror } from '../native/mirror';
import { useToday } from './app';
import { toast } from './toast';

interface State { status: 'loading' | 'ready' | 'failed'; data: Data }
export const useStore = create<State>(() => ({ status: 'loading', data: emptyData() }));

const storage: Storage = new IndexedDbStorage('besicore', {
  // Zeigt den Hinweis, andere Fenster zu schließen. Danach startet die App von selbst.
  onBlocked: () => useStore.setState({ status: 'failed' }),
  onOutdated: () => location.reload(),
});
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('besicore');
let queue: Promise<unknown> = Promise.resolve();
let mirrorTimer: ReturnType<typeof setTimeout> | undefined;

/** Schreibvorgänge laufen strikt nacheinander; andere offene Fenster werden danach informiert. */
function persist(write: () => Promise<void>) {
  queue = queue.then(write).then(
    () => channel?.postMessage('changed'),
    (e) => {
      console.error(e);
      toast('Speichern fehlgeschlagen. Prüfe den freien Speicherplatz und sichere deine Daten.', { error: true });
    },
  );
  clearTimeout(mirrorTimer);
  mirrorTimer = setTimeout(flushMirror, 800);
}
export const flushMirror = () => void writeMirror(useStore.getState().data);

let started: Promise<void> | undefined;
export function init(): Promise<void> {
  started ??= (async () => {
    try {
      let data = await storage.load();
      if (!data.settings.settings) {
        data = (await readMirror()) ?? initialData(today());
        await storage.replaceAll(data);
      }
      const upgraded = upgradeData(data, today());
      if (upgraded !== data) {
        data = upgraded;
        await storage.replaceAll(data);
      }
      useStore.setState({ status: 'ready', data });
      channel?.addEventListener('message', () => void storage.load().then((d) => useStore.setState({ data: upgradeData(d, today()) })));
      void navigator.storage?.persist?.();
    } catch (e) {
      console.error(e);
      useStore.setState({ status: 'failed' });
    }
  })();
  return started;
}

type Unstamped<K extends CollectionName> = Omit<RecordOf<K>, 'updatedAt'> & { updatedAt?: string };
export type Change = { put: CollectionName; record: { id: string } } | { remove: CollectionName; id: string };

/** Typgeprüfte Bausteine für `commit`. */
export const put = <K extends CollectionName>(collection: K, record: Unstamped<K>): Change => ({ put: collection, record });
export const remove = (collection: CollectionName, id: string): Change => ({ remove: collection, id });

/** Führt Änderungen gemeinsam aus: sofort sichtbar, danach dauerhaft gespeichert. */
export function commit(...changes: Change[]) {
  const updatedAt = new Date().toISOString();
  const data = { ...useStore.getState().data };
  const ops: Op[] = [];
  const set = (c: CollectionName, id: string, record: { id: string; updatedAt: string } | null) => {
    const next = { ...data[c] } as Record<string, unknown>;
    if (record) { next[id] = record; ops.push({ type: 'put', collection: c, record }); }
    else { delete next[id]; ops.push({ type: 'delete', collection: c, id }); }
    (data as Record<string, unknown>)[c] = next;
  };
  for (const change of changes) {
    if ('put' in change) {
      const { record } = change;
      set(change.put, record.id, { ...record, updatedAt });
      const mark = `${change.put}/${record.id}`;
      if (data.tombstones[mark]) set('tombstones', mark, null);
    } else if (data[change.remove][change.id]) {
      set(change.remove, change.id, null);
      const mark = `${change.remove}/${change.id}`;
      set('tombstones', mark, { id: mark, updatedAt, collection: change.remove, recordId: change.id } as RecordOf<'tombstones'>);
    }
  }
  useStore.setState({ data });
  persist(() => storage.apply(ops));
}

export function restore(incoming: Data, mode: 'replace' | 'merge') {
  const local = useStore.getState().data;
  const data = upgradeData(mode === 'merge' ? mergeData(local, incoming) : incoming, local.settings.settings?.autoFrom ?? today());
  useStore.setState({ data });
  persist(() => storage.replaceAll(data));
}

export const getData = () => useStore.getState().data;
export const newId = () => crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;

export function useList<K extends CollectionName>(collection: K): RecordOf<K>[] {
  const map = useStore((s) => s.data[collection]);
  return useMemo(() => Object.values(map) as RecordOf<K>[], [map]);
}
export const useSettings = (): Settings => useStore((s) => s.data.settings.settings);

/** Finanzdaten samt automatisch gebuchter Zahlungen bis heute */
export function useFinance(): FinanceData {
  const today = useToday();
  const fixedItems = useList('fixedItems'), payments = useList('payments'), budgets = useList('budgets');
  const expenses = useList('expenses'), balances = useList('balances');
  return useMemo(() => ({ fixedItems, payments: bookedPayments(fixedItems, payments, today), budgets, expenses, balances }), [fixedItems, payments, budgets, expenses, balances, today]);
}
