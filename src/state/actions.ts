/** Fachliche Änderungen, die mehrere Oberflächen gemeinsam nutzen. */
import type { Balance, ExpenseCategory, Log, LogCategory, Payment, Task, TaskRule } from '../data/schema';
import { addDays, formatDate, today, weekStart, type ISODate, type MonthKey } from '../lib/dates';
import { isIncluded, latestBalance, paymentId, type OpenPayment } from '../lib/finance';
import { logId } from '../lib/logs';
import { occurrenceId } from '../lib/tasks';
import type { Cents } from '../lib/money';
import { commit, getData, newId, put, remove, type Change } from './store';
import { toast } from './toast';

/* ---------- Wochen-Logs ---------- */

/**
 * Antippen eines Tages. Training und Mobility: Haken setzen oder entfernen.
 * Zucker: X setzen oder entfernen, der Haken kommt am Tagesende von selbst.
 */
export function toggleLog(category: LogCategory, date: ISODate) {
  if (date > today()) return;
  const id = logId(category, date);
  const existing = getData().logs[id];
  const status = category === 'sugar' ? 'missed' : 'done';
  if (existing?.status === status) {
    commit(remove('logs', id));
    if (existing.note || existing.workoutTypeIds.length || existing.routineId) {
      toast(`Eintrag vom ${formatDate(date)} entfernt`, { undo: () => commit(put('logs', existing)) });
    }
  } else {
    commit(put('logs', { ...(existing ?? emptyLog(category, date)), status }));
  }
}
export const emptyLog = (category: LogCategory, date: ISODate): Omit<Log, 'updatedAt'> =>
  ({ id: logId(category, date), category, date, status: 'done', workoutTypeIds: [], routineId: null, note: '' });

/** Neues Ziel gilt ab der laufenden Woche. Beim ersten Mal wird das bisherige Ziel für ältere Wochen festgehalten. */
export function setGoal(category: LogCategory, target: number, current: number) {
  const { goals, logs, settings } = getData();
  const week = weekStart(today());
  const changes: Change[] = [];
  if (!Object.values(goals).some((g) => g.category === category)) {
    const dates = Object.values(logs).filter((l) => l.category === category).map((l) => l.date);
    const first = [...dates, settings.settings.autoFrom ?? week].sort()[0];
    if (first && weekStart(first) < week) {
      changes.push(put('goals', { id: `${category}:${weekStart(first)}`, category, weekStart: weekStart(first), target: current }));
    }
  }
  commit(...changes, put('goals', { id: `${category}:${week}`, category, weekStart: week, target }));
}

/* ---------- Aufgaben ---------- */

export const newTask = (title: string, date: ISODate): Omit<Task, 'updatedAt'> => ({
  id: newId(), title, date, time: null, priority: 'normal', note: '', done: false, doneAt: null,
  createdAt: new Date().toISOString(), ruleId: null, occurrence: null, skipped: false,
});

export const toggleTask = (t: Task) =>
  commit(put('tasks', { ...t, done: !t.done, doneAt: t.done ? null : new Date().toISOString() }));

export function deleteTask(t: Task) {
  if (t.ruleId) commit(put('tasks', { ...t, skipped: true }));
  else commit(remove('tasks', t.id));
  toast('Aufgabe gelöscht', { undo: () => commit(put('tasks', t)) });
}

export function moveTasks(list: Task[], to: ISODate) {
  if (!list.length) return;
  commit(...list.map((t) => put('tasks', { ...t, date: to })));
  toast(`${list.length === 1 ? '1 Aufgabe' : `${list.length} Aufgaben`} auf ${formatDate(to)} übertragen`, {
    undo: () => commit(...list.map((t) => put('tasks', t))),
  });
}

/** Beendet eine laufende Wiederholung gestern, damit frühere Termine unverändert bleiben. */
function closeRule(rule: TaskRule): Change[] {
  const now = today();
  return rule.startDate < now ? [put('taskRules', { ...rule, endDate: addDays(now, -1) })] : [remove('taskRules', rule.id)];
}
const futureOverrides = (rule: TaskRule) =>
  Object.values(getData().tasks).filter((t) => t.ruleId === rule.id && t.occurrence! >= today());

export function saveRule(rule: Omit<TaskRule, 'updatedAt'>) {
  const old = getData().taskRules[rule.id];
  if (!old || old.startDate >= today()) return commit(put('taskRules', rule));
  const id = newId();
  const changes = closeRule(old);
  for (const t of futureOverrides(old)) {
    changes.push(remove('tasks', t.id));
    if (t.done || t.skipped || t.date !== t.occurrence) {
      changes.push(put('tasks', { ...t, id: occurrenceId(id, t.occurrence!), ruleId: id }));
    }
  }
  const startDate = rule.startDate > today() ? rule.startDate : today();
  commit(...changes, put('taskRules', { ...rule, id, startDate }));
}

export function deleteRule(rule: TaskRule) {
  const gone = futureOverrides(rule).filter((t) => !t.done);
  const previous = gone.map((t) => put('tasks', t));
  commit(...closeRule(rule), ...gone.map((t) => remove('tasks', t.id)));
  toast('Wiederholung beendet', { undo: () => commit(put('taskRules', rule), ...previous) });
}

/* ---------- Finanzen ---------- */

export function addExpense(amount: Cents, category: ExpenseCategory, date: ISODate, note: string) {
  const createdAt = new Date().toISOString();
  const id = newId();
  const expense = { id, amount, category, date, createdAt, note, balanceOverride: null };
  commit(put('expenses', expense));
  const anchor = latestBalance(Object.values(getData().balances));
  const included = anchor && isIncluded({ date, recordedAt: createdAt, balanceOverride: null }, anchor);
  toast(included ? 'Ausgabe gespeichert. Sie liegt vor deinem Kontostand und senkt ihn nicht erneut.' : 'Ausgabe hinzugefügt', {
    undo: () => commit(remove('expenses', id)),
  });
}

export function confirmPayments(
  list: OpenPayment[],
  dateFor: (o: OpenPayment) => ISODate,
  override: Payment['balanceOverride'] = null,
): Change[] {
  const confirmedAt = new Date().toISOString();
  return list.map((o) => put('payments', {
    id: paymentId(o.item.id, o.month), itemId: o.item.id, month: o.month, kind: o.item.kind, name: o.item.name,
    amount: o.amount, date: dateFor(o), confirmedAt, balanceOverride: override, status: 'booked' as const,
  }));
}

export function setBudget(category: ExpenseCategory, from: MonthKey, amount: Cents) {
  commit(put('budgets', { id: `${category}:${from}`, category, from, amount }));
}

export function addBalance(b: Omit<Balance, 'updatedAt' | 'createdAt'>, included: OpenPayment[], day: ISODate) {
  const payments = confirmPayments(included, (o) => (o.due && o.due <= day ? o.due : day), { balanceId: b.id, included: true });
  commit(put('balances', { ...b, createdAt: new Date().toISOString() }), ...payments);
}
