import { z } from 'zod';
import privateSeed from 'virtual:seed';
import { berlinToInstant, monthEnd, monthOf, monthStart, type ISODate } from '../lib/dates';
import { eurosToCents } from '../lib/money';
import { emptyData, EXPENSE_CATEGORIES, type Data, type FixedItem, type WorkoutType } from './schema';

/** Startdaten zählen als „sehr alt“, damit eigene Änderungen beim Zusammenführen immer gewinnen. */
export const SEED_TIME = '2000-01-01T00:00:00.000Z';

const money = z.number().min(0);
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const entry = z.object({ name: z.string().min(1), amount: money, endMonth: month.optional(), note: z.string().optional() });
export const seedFile = z.object({
  format: z.literal('besicore-seed'),
  version: z.literal(1),
  userName: z.string().max(60).optional(),
  planStart: month,
  balance: z.object({ amount: z.number(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).optional(),
  income: z.array(entry),
  expenses: z.array(entry),
  budgets: z.object({ fuel: money, food: money, lifestyle: money }),
  expected: z.record(z.string(), z.number()).optional(),
});
export type SeedFile = z.infer<typeof seedFile>;

export const bundledSeed = (): SeedFile | null => (privateSeed ? seedFile.parse(privateSeed) : null);

const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Finanz-Startdaten als Datensätze. Feste IDs verhindern Dubletten beim Zusammenführen zweier Geräte. */
export function financeSeed(seed: SeedFile, todayIs: ISODate): Pick<Data, 'fixedItems' | 'budgets' | 'proposals'> {
  const out: Pick<Data, 'fixedItems' | 'budgets' | 'proposals'> = { fixedItems: {}, budgets: {}, proposals: {} };
  const add = (kind: FixedItem['kind'], list: SeedFile['income']) =>
    list.forEach((e, order) => {
      const id = `seed-${kind}-${slug(e.name)}`;
      out.fixedItems[id] = {
        id, updatedAt: SEED_TIME, kind, name: e.name, day: null,
        startDate: monthStart(seed.planStart),
        endDate: e.endMonth ? monthEnd(e.endMonth) : null,
        endConfirmed: !e.endMonth,
        amounts: [{ from: seed.planStart, amount: eurosToCents(e.amount) }],
        note: e.note ?? '', order,
      };
    });
  add('expense', seed.expenses);
  add('income', seed.income);
  // Die Budgets gelten ab sofort, damit das Wochenbudget vom ersten Tag an nutzbar ist.
  const from = monthOf(todayIs) < seed.planStart ? monthOf(todayIs) : seed.planStart;
  for (const category of EXPENSE_CATEGORIES) {
    const id = `${category}:${from}`;
    out.budgets[id] = { id, updatedAt: SEED_TIME, category, from, amount: eurosToCents(seed.budgets[category]) };
  }
  if (seed.balance) {
    out.proposals.balance = { id: 'balance', updatedAt: SEED_TIME, amount: eurosToCents(seed.balance.amount), date: seed.balance.date };
  }
  return out;
}

export const seedTypeId = (name: string) => `seed-type-${slug(name)}`;
/** Vorgegebene Bereiche beim Gym Workout */
export const gymAreas = (): WorkoutType[] =>
  ['Bizeps', 'Trizeps', 'Rücken', 'Bauch', 'Beine', 'Ausdauer', 'Hyrox'].map((name, order) => ({ id: seedTypeId(name), updatedAt: SEED_TIME, name, order }));

/** Name in der Begrüßung, bis in den Einstellungen ein anderer eingetragen wird. */
export const defaultName = (seed: SeedFile | null = bundledSeed()) => seed?.userName ?? 'Sambesi';

export function initialData(todayIs: ISODate, seed: SeedFile | null = bundledSeed()): Data {
  const data = emptyData();
  const off = (time: string) => ({ on: false, time });
  data.settings.settings = {
    id: 'settings', updatedAt: SEED_TIME, userName: defaultName(seed),
    dashboardOrder: ['gym', 'hip', 'neck', 'sugar', 'tasks', 'budget', 'shopping'],
    autoFrom: todayIs,
    gymRestWeekdays: [],
    reminders: {
      gym: off('18:00'), hip: off('20:00'), neck: off('20:15'), sugar: off('21:00'),
      taskOverview: off('08:00'), tasks: { on: false, minutesBefore: 15 },
    },
  };
  for (const t of gymAreas()) data.workoutTypes[t.id] = t;
  return seed ? { ...data, ...financeSeed(seed, todayIs) } : data;
}

export const proposalInstant = (date: ISODate) => berlinToInstant(date);
