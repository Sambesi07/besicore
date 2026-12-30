import type { Goal, Log, LogCategory, WorkoutType } from '../data/schema';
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

export type DayStatus = 'done' | 'missed' | 'rest';
/** Was am Ende eines Tages ohne Eintrag gilt. */
export const AUTO_STATUS: Record<LogCategory, DayStatus> = { gym: 'rest', hip: 'missed', neck: 'missed', sugar: 'done' };

/** Vergangene Tage ab `autoFrom` werden automatisch gewertet, der laufende Tag erst nach Mitternacht. */
export const isAutoDay = (date: ISODate, todayIs: ISODate, autoFrom: ISODate | undefined) => !!autoFrom && date >= autoFrom && date < todayIs;

/** Stand eines Tages: die eigene Eingabe, sonst die automatische Wertung. undefined = noch offen. */
export function dayStatus(logs: Record<string, Log>, category: LogCategory, date: ISODate, todayIs: ISODate, autoFrom: ISODate | undefined): DayStatus | undefined {
  return logs[logId(category, date)]?.status ?? (isAutoDay(date, todayIs, autoFrom) ? AUTO_STATUS[category] : undefined);
}

/** Automatisch gewertete Tage einer Kategorie, also Tage ohne eigene Eingabe. */
export function autoDates(logs: Record<string, Log>, category: LogCategory, todayIs: ISODate, autoFrom: ISODate | undefined): ISODate[] {
  const out: ISODate[] = [];
  for (let d = autoFrom; d && d < todayIs; d = addDays(d, 1)) if (!logs[logId(category, d)]) out.push(d);
  return out;
}

/** Alle geschafften Tage einer Kategorie, beim Zucker-Log einschließlich der automatisch gewerteten. */
export function doneDates(logs: Record<string, Log>, category: LogCategory, todayIs: ISODate, autoFrom: ISODate | undefined): Set<ISODate> {
  const own = Object.values(logs).filter((l) => l.category === category && l.status === 'done').map((l) => l.date);
  return new Set(AUTO_STATUS[category] === 'done' ? [...own, ...autoDates(logs, category, todayIs, autoFrom)] : own);
}

/** Namen der trainierten Bereiche in fester Reihenfolge, gelöschte Bereiche entfallen. */
export const areaNames = (log: Log, types: Record<string, WorkoutType>): string =>
  log.workoutTypeIds.flatMap((id) => types[id] ?? []).sort((a, b) => a.order - b.order).map((t) => t.name).join(', ');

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
