import type { Goal, Log, LogCategory } from '../data/schema';
import { addDays, weekDays, weekStart, type ISODate } from './dates';

export const logId = (category: LogCategory, date: ISODate) => `${category}:${date}`;
export const DEFAULT_GOALS: Record<LogCategory, number> = { gym: 4, hip: 7, neck: 7, sugar: 7 };

/** Ziel einer Woche: der jüngste Eintrag, der spätestens in dieser Woche gilt. */
export function goalFor(goals: Goal[], category: LogCategory, date: ISODate): number {
  const week = weekStart(date);
  const own = goals.filter((g) => g.category === category).sort((a, b) => a.weekStart.localeCompare(b.weekStart));
  if (!own.length) return DEFAULT_GOALS[category];
  return (own.filter((g) => g.weekStart <= week).at(-1) ?? own[0]).target;
}

/** Datumsangaben aller erledigten Tage einer Kategorie. */
export const doneDates = (logs: Log[], category: LogCategory): Set<ISODate> =>
  new Set(logs.filter((l) => l.category === category && l.status === 'done').map((l) => l.date));

export const countInWeek = (done: Set<ISODate>, date: ISODate) => weekDays(date).filter((d) => done.has(d)).length;
export const countWithPrefix = (done: Set<ISODate>, prefix: string) => [...done].filter((d) => d.startsWith(prefix)).length;

/** Aufeinanderfolgende erledigte Tage. Ein noch nicht erfasster heutiger Tag beendet die Serie nicht. */
export function streaks(done: Set<ISODate>, todayIs: ISODate, brokenToday = false): { current: number; longest: number } {
  let current = 0;
  if (!brokenToday) {
    let d = done.has(todayIs) ? todayIs : addDays(todayIs, -1);
    while (done.has(d)) { current++; d = addDays(d, -1); }
  }
  let longest = 0;
  for (const d of done) {
    if (done.has(addDays(d, -1))) continue;
    let n = 1;
    while (done.has(addDays(d, n))) n++;
    longest = Math.max(longest, n);
  }
  return { current, longest };
}
