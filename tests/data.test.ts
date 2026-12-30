import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createBackup, mergeData, parseBackup } from '../src/data/backup';
import { CSV_EXPORTS, toCSV } from '../src/data/csv';
import { bundledSeed, initialData, seedFile } from '../src/data/seed';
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
});

describe('Sicherung', () => {
  it('stellt alle Daten verlustfrei wieder her', () => {
    const d = data();
    const b = balance('2027-01-01', '00:00', 5);
    d.balances[b.id] = b;
    expect(parseBackup(JSON.stringify(createBackup(d, '2027-01-01T00:00:00.000Z'))).data).toEqual(d);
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
