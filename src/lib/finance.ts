/**
 * Finanzberechnung. Reine Funktionen ohne UI- oder Speicherzugriff, alle Beträge in Cent.
 */
import type { Balance, Budget, Expense, ExpenseCategory, FixedItem, Payment } from '../data/schema';
import { EXPENSE_CATEGORIES } from '../data/schema';
import type { Cents } from './money';
import {
  addMonths, berlinParts, berlinToInstant, budgetWeek, clampedDay, daysInMonth, diffDays, isBankDay, monthEnd, monthOf, monthStart, nextBankDay,
  type ISODate, type MonthKey,
} from './dates';

/** `auto`: von der App am Buchungstag gebucht, nicht gespeichert */
export type BookedPayment = Payment & { auto?: boolean };

export interface FinanceData {
  fixedItems: FixedItem[];
  /** Gebuchte Zahlungen aus `bookedPayments` */
  payments: BookedPayment[];
  budgets: Budget[];
  expenses: Expense[];
  balances: Balance[];
}

const sum = (values: Cents[]): Cents => values.reduce((a, b) => a + b, 0);

/* ---------- Variable Budgets ---------- */

/** Monatsbudget: der jüngste Eintrag, der spätestens in diesem Monat gilt. */
export function monthBudget(budgets: Budget[], category: ExpenseCategory, month: MonthKey): Cents {
  let best: Budget | undefined;
  for (const b of budgets) {
    if (b.category === category && b.from <= month && (!best || b.from > best.from)) best = b;
  }
  return best?.amount ?? 0;
}

export const totalMonthBudget = (budgets: Budget[], month: MonthKey): Cents =>
  sum(EXPENSE_CATEGORIES.map((c) => monthBudget(budgets, c, month)));

/** Centgenauer Tagesanteil: die Summe über alle Tage ergibt exakt das Monatsbudget. */
export function dailyShare(monthly: Cents, day: number, days: number): Cents {
  return Math.floor((monthly * day) / days) - Math.floor((monthly * (day - 1)) / days);
}

export function dayBudget(budgets: Budget[], category: ExpenseCategory, date: ISODate): Cents {
  const month = monthOf(date);
  return dailyShare(monthBudget(budgets, category, month), +date.slice(8, 10), daysInMonth(month));
}

/** Wochenbudget (Mo–So). Am Monatsende endet die Woche, der neue Monat beginnt mit einem eigenen Abschnitt. */
export const weekBudget = (budgets: Budget[], category: ExpenseCategory, date: ISODate): Cents =>
  sum(budgetWeek(date).map((d) => dayBudget(budgets, category, d)));

export function spent(expenses: Expense[], category: ExpenseCategory | null, from: ISODate, to: ISODate): Cents {
  return sum(expenses.filter((e) => (!category || e.category === category) && e.date >= from && e.date <= to).map((e) => e.amount));
}

export interface BudgetUsage { budget: Cents; spent: Cents; remaining: Cents }
const usage = (budget: Cents, used: Cents): BudgetUsage => ({ budget, spent: used, remaining: budget - used });

export function weekUsage(d: Pick<FinanceData, 'budgets' | 'expenses'>, category: ExpenseCategory, date: ISODate): BudgetUsage {
  const days = budgetWeek(date);
  return usage(weekBudget(d.budgets, category, date), spent(d.expenses, category, days[0], days.at(-1)!));
}
export function monthUsage(d: Pick<FinanceData, 'budgets' | 'expenses'>, category: ExpenseCategory, month: MonthKey): BudgetUsage {
  return usage(monthBudget(d.budgets, category, month), spent(d.expenses, category, monthStart(month), monthEnd(month)));
}
export const totalUsage = (list: BudgetUsage[]): BudgetUsage =>
  usage(sum(list.map((u) => u.budget)), sum(list.map((u) => u.spent)));

/* ---------- Fixe Einnahmen und Ausgaben ---------- */

/** Eingestellter Tag im Monat oder null, solange keiner eingestellt ist. */
export const dueDate = (item: Pick<FixedItem, 'day'>, month: MonthKey): ISODate | null =>
  item.day === null ? null : clampedDay(month, item.day);

/** Tag, an dem die Bank bucht: Wochenenden und Feiertage in NRW verschieben auf den nächsten Werktag, auch in den Folgemonat. */
export function bookingDate(item: Pick<FixedItem, 'day'>, month: MonthKey): ISODate | null {
  const due = dueDate(item, month);
  return due && nextBankDay(due);
}

/** Fällt in diesem Monat eine Zahlung an? Ohne Buchungstag zählt der ganze Monat von Start- bis Enddatum. */
export function isActive(item: FixedItem, month: MonthKey): boolean {
  const due = dueDate(item, month);
  if (due) return due >= item.startDate && (!item.endDate || due <= item.endDate);
  return month >= monthOf(item.startDate) && (!item.endDate || month <= monthOf(item.endDate));
}

export function itemAmount(item: FixedItem, month: MonthKey): Cents {
  let current = item.amounts[0];
  for (const a of item.amounts) if (a.from <= month && a.from >= current.from) current = a;
  return current.amount;
}

/** Legt einen Betrag ab einem Monat fest; frühere Monate bleiben unverändert. */
export function withAmountFrom(amounts: FixedItem['amounts'], from: MonthKey, amount: Cents): FixedItem['amounts'] {
  return [...amounts.filter((a) => a.from !== from), { from, amount }].sort((a, b) => a.from.localeCompare(b.from));
}

export const paymentId = (itemId: string, month: MonthKey) => `${itemId}:${month}`;

export const plannedFixed = (items: FixedItem[], kind: FixedItem['kind'], month: MonthKey): Cents =>
  sum(items.filter((i) => i.kind === kind && isActive(i, month)).map((i) => itemAmount(i, month)));

/**
 * Alle Zahlungen, die bis heute gebucht sind: Angaben von Hand und automatisch jeder Posten, dessen Buchungstag erreicht ist.
 * Die Bank bucht früh am Tag, ein am selben Tag eingetragener Kontostand enthält die Buchung also schon.
 */
export function bookedPayments(items: FixedItem[], payments: Payment[], today: ISODate): BookedPayment[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  const settled = new Set<string>(), out: BookedPayment[] = [];
  for (const p of payments) {
    const item = byId.get(p.itemId);
    // Frühere Bestätigung auf einen Tag, an dem die Bank nichts bucht: der echte Buchungstag gilt
    if (!p.status && !p.balanceOverride && item && item.day !== null && !isBankDay(p.date) && p.amount === itemAmount(item, p.month)) continue;
    settled.add(p.id);
    if (p.status !== 'open') out.push(p);
  }
  for (const item of items) {
    for (let month = monthOf(item.startDate); month <= monthOf(today); month = addMonths(month, 1)) {
      const date = bookingDate(item, month);
      if (!date) break;
      const id = paymentId(item.id, month);
      if (date > today || settled.has(id) || !isActive(item, month)) continue;
      const at = berlinToInstant(date, '00:01');
      out.push({ id, updatedAt: at, itemId: item.id, month, kind: item.kind, name: item.name, amount: itemAmount(item, month), date, confirmedAt: at, balanceOverride: null, auto: true });
    }
  }
  return out;
}

export interface MonthPlan { income: Cents; fixed: Cents; variable: Cents; total: Cents; surplus: Cents }

export function monthPlan(d: Pick<FinanceData, 'fixedItems' | 'budgets'>, month: MonthKey): MonthPlan {
  const income = plannedFixed(d.fixedItems, 'income', month);
  const fixed = plannedFixed(d.fixedItems, 'expense', month);
  const variable = totalMonthBudget(d.budgets, month);
  return { income, fixed, variable, total: fixed + variable, surplus: income - fixed - variable };
}

/**
 * Monat, dessen Planwerte die Übersicht zeigt: der laufende Monat oder,
 * wenn der Plan erst später beginnt, der erste Planmonat.
 */
export function planMonth(items: FixedItem[], current: MonthKey): MonthKey {
  if (!items.length || items.some((i) => monthOf(i.startDate) <= current)) return current;
  return items.map((i) => monthOf(i.startDate)).sort()[0];
}

/** Geplanter Überschuss nach echten Buchungstagen: Was die Bank erst im Folgemonat bucht, zählt dort. */
export function bookedSurplus(d: Pick<FinanceData, 'fixedItems' | 'budgets'>, month: MonthKey): Cents {
  const fixed = [addMonths(month, -1), month].flatMap((m) => d.fixedItems
    .filter((i) => isActive(i, m) && monthOf(bookingDate(i, m) ?? monthStart(m)) === month)
    .map((i) => (i.kind === 'income' ? itemAmount(i, m) : -itemAmount(i, m))));
  return sum(fixed) - totalMonthBudget(d.budgets, month);
}

/* ---------- Kontostand ---------- */

/** Maßgeblich ist der zuletzt bestätigte Eintrag. */
export function latestBalance(balances: Balance[]): Balance | null {
  let best: Balance | null = null;
  for (const b of balances) if (!best || b.createdAt > best.createdAt) best = b;
  return best;
}

type Booking = { date: ISODate; recordedAt: string; balanceOverride: Expense['balanceOverride'] };

/**
 * Steckt eine Buchung schon im bestätigten Kontostand?
 * Ja, wenn sie vor dem Tag des Kontostands liegt oder am selben Tag vorher erfasst wurde.
 * Eine ausdrückliche Angabe des Nutzers gilt nur für den Kontostand, zu dem sie gemacht wurde.
 */
export function isIncluded(b: Booking, balance: Balance): boolean {
  if (b.balanceOverride?.balanceId === balance.id) return b.balanceOverride.included;
  const day = berlinParts(balance.at).date;
  if (b.date !== day) return b.date < day;
  return b.recordedAt <= balance.at;
}

export interface OpenBooking {
  id: string; source: 'expense' | 'payment'; label: string; date: ISODate; amount: Cents; included: boolean;
}

export interface BalanceState {
  anchor: Balance;
  /** Aktueller Kontostand = bestätigter Stand + noch nicht enthaltene Buchungen */
  current: Cents;
  /** Vorzeichenrichtige Summe der Buchungen seit dem bestätigten Stand */
  delta: Cents;
  notIncluded: number;
}

export function balanceState(d: FinanceData): BalanceState | null {
  const anchor = latestBalance(d.balances);
  if (!anchor) return null;
  const deltas = [
    ...d.expenses
      .filter((e) => !isIncluded({ ...e, recordedAt: e.createdAt }, anchor))
      .map((e) => -e.amount),
    ...d.payments
      .filter((p) => !isIncluded({ ...p, recordedAt: p.confirmedAt }, anchor))
      .map((p) => (p.kind === 'income' ? p.amount : -p.amount)),
  ];
  const delta = sum(deltas);
  return { anchor, delta, current: anchor.amount + delta, notIncluded: deltas.length };
}

/* ---------- Monatsvergleich ---------- */

/** So viele Tage neben dem Monatsletzten zählt ein Kontostand noch als Monatsende. */
const CLOSING_DAYS = 3;

/**
 * Kontostand am Monatsende: der Eintrag, der dem Monatsletzten am nächsten liegt, bei gleichem Tag der zuletzt bestätigte.
 * 0:00 Uhr am 1. ist das Ende des Vormonats. Solange der Monat läuft, zählt noch kein Eintrag von vor dem letzten Tag.
 */
export function closingBalance(balances: Balance[], month: MonthKey, today: ISODate): Balance | null {
  const end = monthEnd(month);
  let best: Balance | null = null, distance = Infinity;
  for (const b of balances) {
    const { date, time } = berlinParts(b.at);
    const days = diffDays(end, date);
    const off = days === 1 && time === '00:00' ? 0 : Math.abs(days);
    if (off > CLOSING_DAYS || (days < 0 && today <= end)) continue;
    if (off < distance || (off === distance && b.createdAt > best!.createdAt)) { best = b; distance = off; }
  }
  return best;
}

export interface MonthComparison {
  month: MonthKey; start: Balance; end: Balance;
  /** Geplanter Überschuss und tatsächliche Veränderung des Kontostands */
  planned: Cents; actual: Cents;
  /** Positiv: weniger ausgegeben als geplant. Negativ: mehr ausgegeben. */
  difference: Cents;
  /** Buchungen vom Monatsende sind in den oder aus dem Nachbarmonat gerutscht. */
  shifted: boolean;
}
/** Der Monat, dessen Kontostand als Nächstes fehlt. Ohne Startwert ist noch kein Zielwert bekannt. */
export interface NextComparison { month: MonthKey; target: Cents | null; shifted: boolean }

/** Vergleicht je Monat den geplanten Überschuss mit der Veränderung des Kontostands von Monatsende zu Monatsende. */
export function monthComparisons(d: Pick<FinanceData, 'fixedItems' | 'budgets' | 'balances'>, today: ISODate): { done: MonthComparison[]; next: NextComparison | null } {
  const current = monthOf(today), done: MonthComparison[] = [];
  const plan = (m: MonthKey) => { const planned = bookedSurplus(d, m); return { planned, shifted: planned !== monthPlan(d, m).surplus }; };
  if (!d.fixedItems.length) return { done, next: null };
  const closing = (m: MonthKey) => closingBalance(d.balances, m, today);
  const first = d.balances.map((b) => monthOf(berlinParts(b.at).date)).sort()[0] ?? current;
  for (let month = first; month <= current; month = addMonths(month, 1)) {
    const start = closing(addMonths(month, -1)), end = closing(month);
    if (!start || !end || !d.fixedItems.some((i) => isActive(i, month))) continue;
    const { planned, shifted } = plan(month), actual = end.amount - start.amount;
    done.unshift({ month, start, end, planned, actual, difference: actual - planned, shifted });
  }
  // Bis zum 3. lässt sich der Vormonat noch nachtragen
  const previous = addMonths(current, -1);
  const late = +today.slice(8, 10) <= CLOSING_DAYS && !closing(previous) && closing(addMonths(previous, -1)) && d.fixedItems.some((i) => isActive(i, previous));
  const month = late ? previous : planMonth(d.fixedItems, current);
  if (closing(month)) return { done, next: null };
  const start = closing(addMonths(month, -1)), { planned, shifted } = plan(month);
  return { done, next: { month, target: start ? start.amount + planned : null, shifted } };
}

/**
 * Monat, für den der Kontostand am Monatsende einzutragen ist: am letzten Tag, bis ein Eintrag von diesem Tag da ist,
 * danach bis zum 3., solange der Abschluss des Vormonats fehlt.
 */
export function balanceDue(d: Pick<FinanceData, 'fixedItems' | 'balances'>, today: ISODate): MonthKey | null {
  if (!d.fixedItems.length && !d.balances.length) return null;
  const month = monthOf(today), previous = addMonths(month, -1);
  if (today === monthEnd(month)) return d.balances.some((b) => berlinParts(b.at).date === today) ? null : month;
  return +today.slice(8, 10) <= CLOSING_DAYS && !closingBalance(d.balances, previous, today) ? previous : null;
}

/* ---------- Prognose ---------- */

/** `due`: Tag, an dem die Bank bucht */
export interface OpenPayment { item: FixedItem; month: MonthKey; amount: Cents; due: ISODate | null }

/** Aktive, noch nicht gebuchte Zahlungen eines Monats. */
export function openPayments(d: Pick<FinanceData, 'fixedItems' | 'payments'>, month: MonthKey): OpenPayment[] {
  const paid = new Set(d.payments.map((p) => paymentId(p.itemId, p.month)));
  return d.fixedItems
    .filter((i) => isActive(i, month) && !paid.has(paymentId(i.id, month)))
    .map((item) => ({ item, month, amount: itemAmount(item, month), due: bookingDate(item, month) }));
}

/** Offene Zahlungen, die in diesem Monat auf dem Konto landen, auch verschobene aus dem Vormonat. */
const openWithin = (d: Pick<FinanceData, 'fixedItems' | 'payments'>, month: MonthKey): OpenPayment[] =>
  [addMonths(month, -1), month].flatMap((m) => openPayments(d, m)).filter((o) => (o.due ? monthOf(o.due) : o.month) === month);

/**
 * Offene Zahlungen aus Monaten vor `month`: ohne festen Tag oder bewusst offen gelassen.
 * Monate vor dem ersten bestätigten Kontostand zählen nicht: sie stecken dort bereits drin.
 */
export function overduePayments(d: Pick<FinanceData, 'fixedItems' | 'payments' | 'balances'>, month: MonthKey): OpenPayment[] {
  if (!d.fixedItems.length || !d.balances.length) return [];
  const result: OpenPayment[] = [];
  let m = d.balances.map((b) => monthOf(berlinParts(b.at).date)).sort()[0];
  for (; m < month; m = addMonths(m, 1)) result.push(...openPayments(d, m));
  return result.filter((o) => !o.due || monthOf(o.due) < month);
}

export interface MonthForecast {
  month: MonthKey;
  start: Cents;
  openIncome: Cents;
  openFixed: Cents;
  openVariable: Cents;
  end: Cents;
}

export interface Forecast {
  /** Erster gerechneter Monat (laufender Monat bzw. Monat eines in der Zukunft liegenden Kontostands) */
  baseMonth: MonthKey;
  overdue: OpenPayment[];
  /** Laufender Monat und zwölf Folgemonate */
  months: MonthForecast[];
}

const openSum = (list: OpenPayment[], kind: FixedItem['kind']) =>
  sum(list.filter((o) => o.item.kind === kind).map((o) => o.amount));

/** Noch nicht verbrauchtes Budget je Kategorie, bei Überschreitung 0. */
export const remainingVariable = (d: Pick<FinanceData, 'budgets' | 'expenses'>, month: MonthKey): Cents =>
  sum(EXPENSE_CATEGORIES.map((c) => Math.max(0, monthUsage(d, c, month).remaining)));

export function forecast(d: FinanceData, today: ISODate, following = 12): Forecast | null {
  const state = balanceState(d);
  if (!state) return null;
  const currentMonth = monthOf(today);
  const anchorMonth = monthOf(berlinParts(state.anchor.at).date);
  // Ein Kontostand mit Stand in einem späteren Monat enthält alles, was davor liegt.
  const baseMonth = anchorMonth > currentMonth ? anchorMonth : currentMonth;
  const overdue = baseMonth === currentMonth ? overduePayments(d, currentMonth) : [];

  const months: MonthForecast[] = [];
  let start = state.current;
  for (let i = 0; i <= following; i++) {
    const month = addMonths(currentMonth, i);
    if (month < baseMonth) {
      months.push({ month, start, openIncome: 0, openFixed: 0, openVariable: 0, end: start });
      continue;
    }
    const open = month === baseMonth ? [...overdue, ...openWithin(d, month)] : openWithin(d, month);
    const openIncome = openSum(open, 'income');
    const openFixed = openSum(open, 'expense');
    const openVariable = remainingVariable(d, month);
    const end = start + openIncome - openFixed - openVariable;
    months.push({ month, start, openIncome, openFixed, openVariable, end });
    start = end;
  }
  return { baseMonth, overdue, months };
}
