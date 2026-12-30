import type { Task, TaskRule } from '../data/schema';
import { clampedDay, monthOf, weekday, type ISODate } from './dates';

export const occurrenceId = (ruleId: string, date: ISODate) => `${ruleId}:${date}`;

export function ruleOccursOn(rule: TaskRule, date: ISODate): boolean {
  if (date < rule.startDate || (rule.endDate && date > rule.endDate)) return false;
  if (rule.freq === 'daily') return true;
  if (rule.freq === 'weekly') return rule.weekdays.includes(weekday(date));
  return clampedDay(monthOf(date), rule.dayOfMonth) === date;
}

/** Termin einer Wiederholung als Aufgabe. Gespeichert wird er erst, wenn er abgehakt oder geändert wird. */
export const occurrenceTask = (rule: TaskRule, date: ISODate): Task => ({
  id: occurrenceId(rule.id, date), updatedAt: rule.updatedAt, title: rule.title, date, time: rule.time,
  priority: rule.priority, note: rule.note, done: false, doneAt: null, createdAt: rule.createdAt,
  ruleId: rule.id, occurrence: date, skipped: false,
});

const rank = { high: 0, normal: 1, low: 2 } as const;
export const compareTasks = (a: Task, b: Task): number =>
  Number(a.done) - Number(b.done)
  || (a.time ?? '99').localeCompare(b.time ?? '99')
  || rank[a.priority] - rank[b.priority]
  || a.createdAt.localeCompare(b.createdAt)
  || a.id.localeCompare(b.id);

export function tasksOn(tasks: Record<string, Task>, rules: TaskRule[], date: ISODate): Task[] {
  const stored = Object.values(tasks).filter((t) => t.date === date && !t.skipped);
  const virtual = rules
    .filter((r) => ruleOccursOn(r, date) && !tasks[occurrenceId(r.id, date)])
    .map((r) => occurrenceTask(r, date));
  return [...stored, ...virtual].sort(compareTasks);
}

/** Offene Aufgaben eines Tages, die sich auf `to` übertragen lassen (ohne Wiederholungen, die dort ohnehin anstehen). */
export function transferable(list: Task[], rules: TaskRule[], to: ISODate): Task[] {
  return list.filter((t) => {
    if (t.done) return false;
    const rule = t.ruleId ? rules.find((r) => r.id === t.ruleId) : undefined;
    return !rule || !ruleOccursOn(rule, to);
  });
}

/** Gespeicherte offene Aufgaben vor heute. */
export const overdueTasks = (tasks: Record<string, Task>, rules: TaskRule[], todayIs: ISODate): Task[] =>
  transferable(Object.values(tasks).filter((t) => t.date < todayIs && !t.skipped), rules, todayIs)
    .sort((a, b) => a.date.localeCompare(b.date) || compareTasks(a, b));
