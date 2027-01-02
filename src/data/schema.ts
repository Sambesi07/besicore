import { z } from 'zod';
import { isISODate } from '../lib/dates';

/** Datenmodell. Jeder Datensatz trägt eine ID und `updatedAt` (Grundlage für Zusammenführen und Synchronisation). */
export const SCHEMA_VERSION = 3;

const id = z.string().min(1).max(200);
const instant = z.string().refine((s) => !Number.isNaN(Date.parse(s)), 'Zeitpunkt ungültig');
const date = z.string().refine(isISODate, 'Datum ungültig');
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Monat ungültig');
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Uhrzeit ungültig');
const cents = z.number().int();
const text = z.string().max(5000);
const base = { id, updatedAt: instant };

export const LOG_CATEGORIES = ['gym', 'hip', 'neck', 'sugar'] as const;
const logCategory = z.enum(LOG_CATEGORIES);
export type LogCategory = z.infer<typeof logCategory>;

export const MOBILITY_AREAS = ['hip', 'neck'] as const;
const area = z.enum(MOBILITY_AREAS);
export type MobilityArea = z.infer<typeof area>;

export const EXPENSE_CATEGORIES = ['fuel', 'food', 'lifestyle'] as const;
const expenseCategory = z.enum(EXPENSE_CATEGORIES);
export type ExpenseCategory = z.infer<typeof expenseCategory>;

export const DASHBOARD_CARDS = ['gym', 'hip', 'neck', 'sugar', 'tasks', 'budget', 'shopping'] as const;
const cardId = z.enum(DASHBOARD_CARDS);
export type DashboardCard = z.infer<typeof cardId>;

const priority = z.enum(['low', 'normal', 'high']);
export type Priority = z.infer<typeof priority>;

const reminder = z.object({ on: z.boolean(), time });

const settings = z.object({
  ...base,
  userName: z.string().max(60),
  /** Karten früherer Versionen (`calendar`) werden beim Einlesen alter Sicherungen verworfen. */
  dashboardOrder: z.preprocess((v) => (Array.isArray(v) ? v.filter((c) => c !== 'calendar') : v), z.array(cardId)),
  /** Ab diesem Tag werden vergangene Tage ohne Eintrag automatisch gewertet. */
  autoFrom: date.optional(),
  /** Geplante Ruhetage beim Training, Montag = 0 */
  gymRestWeekdays: z.array(z.number().int().min(0).max(6)),
  reminders: z.object({
    gym: reminder, hip: reminder, neck: reminder, sugar: reminder,
    taskOverview: reminder,
    tasks: z.object({ on: z.boolean(), minutesBefore: z.number().int().min(0).max(1440) }),
  }),
});

/** Wochenziel, gültig ab `weekStart`; frühere Wochen behalten ihr damaliges Ziel. */
const goal = z.object({ ...base, category: logCategory, weekStart: date, target: z.number().int().min(1).max(7) });

/** Version 1 kannte beim Training nur einen Bereich (`workoutTypeId`). */
export function upgradeLog(raw: unknown): unknown {
  if (typeof raw !== 'object' || !raw || !('workoutTypeId' in raw)) return raw;
  const { workoutTypeId, ...rest } = raw;
  return { workoutTypeIds: workoutTypeId ? [workoutTypeId] : [], ...rest };
}

/** Nur eigene Eingaben. Tage ohne Datensatz wertet `dayStatus` automatisch. `missed` heißt beim Zucker-Log „Süßigkeiten gegessen“. */
const log = z.preprocess(upgradeLog, z.object({
  ...base,
  category: logCategory,
  date,
  status: z.enum(['done', 'missed']),
  /** Trainierte Bereiche beim Gym Workout */
  workoutTypeIds: z.array(id),
  routineId: id.nullable(),
  note: text,
}));

const workoutType = z.object({ ...base, name: z.string().min(1).max(60), order: z.number() });

const exercise = z.object({
  ...base,
  area,
  name: z.string().min(1).max(100),
  description: text,
  imageId: id.nullable(),
  durationSec: z.number().int().positive().nullable(),
  reps: z.number().int().positive().nullable(),
  sets: z.number().int().positive().nullable(),
  order: z.number(),
});
const routine = z.object({ ...base, area, name: z.string().min(1).max(100), note: text, exerciseIds: z.array(id), order: z.number() });
const image = z.object({ ...base, dataUrl: z.string().regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/) });

const task = z.object({
  ...base,
  title: z.string().min(1).max(300),
  date,
  time: time.nullable(),
  priority,
  note: text,
  done: z.boolean(),
  doneAt: instant.nullable(),
  createdAt: instant,
  /** Herkunft aus einer Wiederholung; `skipped` = dieser Termin wurde gelöscht. */
  ruleId: id.nullable(),
  occurrence: date.nullable(),
  skipped: z.boolean(),
});

const taskRule = z.object({
  ...base,
  title: z.string().min(1).max(300),
  time: time.nullable(),
  priority,
  note: text,
  freq: z.enum(['daily', 'weekly', 'monthly']),
  weekdays: z.array(z.number().int().min(0).max(6)),
  dayOfMonth: z.number().int().min(1).max(31),
  startDate: date,
  endDate: date.nullable(),
  createdAt: instant,
});

const fixedItem = z.object({
  ...base,
  kind: z.enum(['expense', 'income']),
  name: z.string().min(1).max(100),
  /** Buchungstag im Monat; null = noch nicht eingestellt */
  day: z.number().int().min(1).max(31).nullable(),
  startDate: date,
  endDate: date.nullable(),
  /** false = Enddatum ist ein Vorschlag und muss noch bestätigt werden */
  endConfirmed: z.boolean(),
  /** Beträge mit Gültigkeit ab Monat, aufsteigend sortiert */
  amounts: z.array(z.object({ from: month, amount: cents.min(0) })).min(1),
  note: text,
  order: z.number(),
});

const balanceOverride = z.object({ balanceId: id, included: z.boolean() }).nullable();

/**
 * Angabe von Hand zu einer Monatszahlung. Ohne Datensatz bucht die App am Buchungstag selbst (`bookedPayments`).
 * Name und Art bleiben auch nach dem Löschen des Postens erhalten.
 */
const payment = z.object({
  ...base,
  itemId: id,
  month,
  kind: z.enum(['expense', 'income']),
  name: z.string(),
  amount: cents.min(0),
  date,
  confirmedAt: instant,
  balanceOverride,
  /** `open`: bewusst nicht gebucht. Fehlt bei Bestätigungen aus der Zeit vor der automatischen Buchung. */
  status: z.enum(['booked', 'open']).optional(),
});

/** Variables Monatsbudget, gültig ab Monat. */
const budget = z.object({ ...base, category: expenseCategory, from: month, amount: cents.min(0) });

const expense = z.object({
  ...base,
  amount: cents.positive(),
  category: expenseCategory,
  date,
  createdAt: instant,
  note: text,
  balanceOverride,
});

/** Bestätigter Kontostand. Maßgeblich ist der zuletzt angelegte Eintrag. */
const balance = z.object({ ...base, amount: cents, at: instant, createdAt: instant, note: text });

/** Vorgeschlagener Anfangskontostand, bis er bestätigt wurde. */
const proposal = z.object({ ...base, amount: cents, date });

/** Eintrag der Einkaufsliste */
const shoppingItem = z.object({ ...base, title: z.string().min(1).max(200), done: z.boolean(), createdAt: instant });

/** Löschvermerk, damit Zusammenführen gelöschte Einträge nicht zurückholt. */
const tombstone = z.object({ ...base, collection: z.string(), recordId: id });

export const collections = {
  settings, goals: goal, logs: log, workoutTypes: workoutType, exercises: exercise, routines: routine, images: image,
  tasks: task, taskRules: taskRule, fixedItems: fixedItem, payments: payment, budgets: budget, expenses: expense,
  balances: balance, proposals: proposal, shopping: shoppingItem, tombstones: tombstone,
} as const;

export type CollectionName = keyof typeof collections;
export const COLLECTION_NAMES = Object.keys(collections) as CollectionName[];
export type RecordOf<K extends CollectionName> = z.infer<(typeof collections)[K]>;
export type Data = { [K in CollectionName]: Record<string, RecordOf<K>> };

export type Settings = RecordOf<'settings'>;
export type Goal = RecordOf<'goals'>;
export type Log = RecordOf<'logs'>;
export type WorkoutType = RecordOf<'workoutTypes'>;
export type Exercise = RecordOf<'exercises'>;
export type Routine = RecordOf<'routines'>;
export type Task = RecordOf<'tasks'>;
export type TaskRule = RecordOf<'taskRules'>;
export type FixedItem = RecordOf<'fixedItems'>;
export type Payment = RecordOf<'payments'>;
export type Budget = RecordOf<'budgets'>;
export type Expense = RecordOf<'expenses'>;
export type Balance = RecordOf<'balances'>;
export type ShoppingItem = RecordOf<'shopping'>;

export const emptyData = (): Data => Object.fromEntries(COLLECTION_NAMES.map((n) => [n, {}])) as unknown as Data;
