import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { describe, expect, it } from 'vitest';
import { createBackup, mergeData, parseBackup } from '../src/data/backup';
import { CSV_EXPORTS, toCSV } from '../src/data/csv';
import { bundledSeed, initialData, SEED_TIME, seedFile, seedTypeId } from '../src/data/seed';
import { upgradeData } from '../src/data/upgrade';
import { IndexedDbStorage } from '../src/data/storage';
import { forecast, monthPlan, planMonth } from '../src/lib/finance';
import example from '../src/data/seed.example.json';
import { balance, expense } from './helpers';

const data = () => initialData('2026-12-30', seedFile.parse(example));

describe('Speicherung', () => {
  it('behält Daten nach einem Neustart', async () => {
    const d = data();
    const first = new IndexedDbStorage('t1');
    await first.replaceAll(d);
    const e = expense('2027-01-02', 1234);
    await first.apply([{ type: 'put', collection: 'expenses', record: e }]);
    const second = new IndexedDbStorage('t1');
    expect(await second.load()).toEqual({ ...d, expenses: { [e.id]: e } });
    await second.apply([{ type: 'delete', collection: 'expenses', id: e.id }]);
    expect((await new IndexedDbStorage('t1').load()).expenses).toEqual({});
  });
  it('erweitert die Datenbank der Vorversion ohne Datenverlust, auch wenn sie noch offen ist', async () => {
    const d = data(), { shopping: _, ...before } = d;
    const old = await openDB('t2', 1, { upgrade: (db) => { for (const c of Object.keys(before)) db.createObjectStore(c, { keyPath: 'id' }); } });
    for (const [c, records] of Object.entries(before)) for (const r of Object.values(records)) await old.put(c, r);
    let blocked = 0;
    const next = new IndexedDbStorage('t2', { onBlocked: () => { blocked++; old.close(); } });
    expect(await next.load()).toEqual(d);
    expect(blocked).toBe(1);
    await next.apply([{ type: 'put', collection: 'shopping', record: { id: 'a', updatedAt: SEED_TIME } }]);
    expect(Object.keys((await next.load()).shopping)).toEqual(['a']);
  });
});

describe('Sicherung', () => {
  it('stellt alle Daten verlustfrei wieder her', () => {
    const d = data();
    const b = balance('2027-01-01', '00:00', 5);
    d.balances[b.id] = b;
    expect(parseBackup(JSON.stringify(createBackup(d, '2027-01-01T00:00:00.000Z'))).data).toEqual(d);
  });
  it('übernimmt Sicherungen der Version mit Kalender', () => {
    const d = data();
    const { autoFrom: _, ...rest } = d.settings.settings;
    const old = { ...rest, dashboardOrder: ['calendar', 'budget', 'gym', 'hip', 'neck', 'sugar', 'tasks'], calendar: { selectedIds: null, showCalendarName: true } };
    const raw = JSON.stringify(createBackup({ ...d, settings: { settings: old } } as unknown as typeof d, '2027-01-01T00:00:00.000Z'));
    const s = upgradeData(parseBackup(raw).data, '2027-01-05').settings.settings;
    expect(s).toEqual({ ...d.settings.settings, userName: 'Sambesi', autoFrom: '2027-01-05', dashboardOrder: ['budget', 'gym', 'hip', 'neck', 'sugar', 'tasks', 'shopping'] });
    expect(upgradeData(d, '2027-01-05')).toBe(d);
    const own = { ...d, settings: { settings: { ...old, userName: 'Kim', updatedAt: '2027-01-01T00:00:00.000Z' } } } as unknown as typeof d;
    expect(upgradeData(own, '2027-01-05').settings.settings.userName).toBe('Kim');
    expect(initialData('2027-01-05', null).settings.settings.userName).toBe('Sambesi');
  });
  it('übernimmt Trainings mit nur einem Bereich', () => {
    const d = data();
    const log = (date: string, workoutTypeId: string | null) => ({ id: `gym:${date}`, updatedAt: '2027-01-01T00:00:00.000Z', category: 'gym', date, status: 'done', workoutTypeId, routineId: null, note: 'x' });
    const beine = seedTypeId('Beine');
    const old = { ...d, logs: { 'gym:2027-01-01': log('2027-01-01', beine), 'gym:2027-01-02': log('2027-01-02', null) } } as unknown as typeof d;
    const raw = JSON.stringify({ ...createBackup(old, '2027-01-02T00:00:00.000Z'), version: 1 });
    for (const next of [upgradeData(old, '2027-01-05'), parseBackup(raw).data]) {
      expect(next.logs['gym:2027-01-01']).toMatchObject({ workoutTypeIds: [beine], note: 'x' });
      expect(next.logs['gym:2027-01-02'].workoutTypeIds).toEqual([]);
      expect(JSON.stringify(next)).not.toContain('"workoutTypeId"');
      expect(upgradeData(next, '2027-01-05')).toBe(next);
    }
  });
  it('ersetzt alte Gym-Vorgaben, ohne Benutztes, Eigenes oder Gelöschtes anzufassen', () => {
    const d = data();
    const type = (id: string, name: string, order: number, updatedAt = SEED_TIME) => ({ id, name, order, updatedAt });
    const T = '2027-01-01T00:00:00.000Z';
    const ids = ['Push', 'Pull', 'Beine', 'Ganzkörper'].map(seedTypeId);
    d.workoutTypes = Object.fromEntries([...ids.map((id, i) => type(id, ['Push', 'Pull', 'Beine', 'Ganzkörper'][i], i)), type('own', 'hyrox', 4, T)].map((t) => [t.id, t]));
    d.logs['gym:2027-01-01'] = { id: 'gym:2027-01-01', updatedAt: T, category: 'gym', date: '2027-01-01', status: 'done', workoutTypeIds: [ids[0]], routineId: null, note: '' };
    const mark = `workoutTypes/${seedTypeId('Bauch')}`;
    d.tombstones[mark] = { id: mark, updatedAt: T, collection: 'workoutTypes', recordId: seedTypeId('Bauch') };
    const next = upgradeData(d, '2027-01-05');
    const names = Object.values(next.workoutTypes).sort((a, b) => a.order - b.order).map((t) => t.name);
    expect(names).toEqual(['Bizeps', 'Trizeps', 'Rücken', 'Beine', 'Ausdauer', 'Push', 'hyrox']);
    expect(next.logs).toBe(d.logs);
    expect(upgradeData(next, '2027-01-05')).toBe(next);
  });
  it('lehnt fremde, beschädigte und neuere Dateien ab', () => {
    const ok = createBackup(data(), '2027-01-01T00:00:00.000Z');
    expect(() => parseBackup('kein json')).toThrow(/JSON/);
    expect(() => parseBackup('{"a":1}')).toThrow(/keine BesiCore/);
    expect(() => parseBackup(JSON.stringify({ ...ok, version: 99 }))).toThrow(/neueren/);
    const bad = structuredClone(ok) as unknown as { data: { expenses: Record<string, unknown> } };
    bad.data.expenses.x = { id: 'x', amount: 1.5 };
    expect(() => parseBackup(JSON.stringify(bad))).toThrow(/beschädigt/);
  });
  it('führt Geräte zusammen: neuere Änderung gewinnt, Gelöschtes bleibt gelöscht', () => {
    const a = data(), b = data();
    const e = expense('2027-01-02', 100);
    a.expenses[e.id] = { ...e, amount: 200, updatedAt: '2027-01-03T00:00:00.000Z' };
    b.expenses[e.id] = e;
    const gone = expense('2027-01-02', 100);
    a.expenses[gone.id] = gone;
    b.tombstones.t = { id: 't', updatedAt: '2027-02-01T00:00:00.000Z', collection: 'expenses', recordId: gone.id };
    for (const m of [mergeData(a, b), mergeData(b, a)]) {
      expect(Object.keys(m.expenses)).toEqual([e.id]);
      expect(m.expenses[e.id].amount).toBe(200);
      expect(Object.keys(m.fixedItems)).toHaveLength(3);
    }
  });
});

describe('CSV', () => {
  it('maskiert Trennzeichen und Formeln', () => {
    expect(toCSV([['a;b', 'x"y', '=1+1', '-5,00', '-abc']])).toBe('\uFEFF"a;b";"x""y";\'=1+1;-5,00;\'-abc\r\n');
  });
  it('erzeugt alle Exporte mit einheitlicher Spaltenzahl', () => {
    const d = data();
    const b = balance('2027-01-01', '00:00', 5);
    d.balances[b.id] = b;
    for (const x of CSV_EXPORTS) {
      const rows = x.build(d, '2027-01-01');
      expect(new Set(rows.map((r) => r.length)).size, x.id).toBe(1);
    }
  });
});

// Läuft nur auf Rechnern, auf denen die private Startdatei liegt.
const own = bundledSeed();
describe.skipIf(!own)('Private Startdaten', () => {
  it('ergeben die erwarteten Excel-Summen', () => {
    const d = initialData('2026-12-30');
    const items = Object.values(d.fixedItems), budgets = Object.values(d.budgets);
    expect(items).toHaveLength(own!.income.length + own!.expenses.length);
    expect(planMonth(items, '2026-12')).toBe(own!.planStart);
    const p = monthPlan({ fixedItems: items, budgets }, own!.planStart);
    const euro = (c: number) => c / 100;
    expect({ income: euro(p.income), expenses: euro(p.fixed), variable: euro(p.variable), total: euro(p.total), surplus: euro(p.surplus) }).toEqual(own!.expected);
    const prop = d.proposals.balance;
    const f = forecast({ fixedItems: items, budgets, payments: [], expenses: [], balances: [balance(prop.date, '00:00', prop.amount)] }, '2027-01-05')!;
    expect(f.months[0].end).toBe(prop.amount + p.surplus);
  });
});
