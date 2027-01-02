/**
 * Datumslogik. Kalendertage sind Zeichenketten 'JJJJ-MM-TT', Monate 'JJJJ-MM'.
 * Gerechnet wird in UTC, damit Sommerzeitwechsel keine Tage verschieben.
 * Zeitpunkte sind ISO-Strings in UTC und werden in Europe/Berlin angezeigt.
 */
export type ISODate = string;
export type MonthKey = string;

export const TIME_ZONE = 'Europe/Berlin';
export const WEEKDAYS_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'] as const;
export const WEEKDAYS_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'] as const;
export const MONTHS = [
  'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
  'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember',
] as const;

const pad = (n: number, len = 2) => String(n).padStart(len, '0');
const DAY_MS = 86_400_000;

const toUTC = (d: ISODate) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const fromUTC = (ms: number): ISODate => new Date(ms).toISOString().slice(0, 10);

export function isISODate(v: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(toUTC(v)) && fromUTC(toUTC(v)) === v;
}

const berlinFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

/** Kalendertag und Uhrzeit eines Zeitpunkts in Berlin. */
export function berlinParts(at: Date | string): { date: ISODate; time: string } {
  const p: Record<string, string> = {};
  for (const { type, value } of berlinFormat.formatToParts(new Date(at))) p[type] = value;
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

export const today = (now: Date = new Date()): ISODate => berlinParts(now).date;

/** Wandelt Berliner Ortszeit in einen UTC-Zeitpunkt um (inkl. Sommerzeit). */
export function berlinToInstant(date: ISODate, time = '00:00'): string {
  const wanted = toUTC(date) + (+time.slice(0, 2) * 60 + +time.slice(3, 5)) * 60_000;
  let guess = wanted;
  for (let i = 0; i < 2; i++) {
    const p = berlinParts(new Date(guess));
    const shown = toUTC(p.date) + (+p.time.slice(0, 2) * 60 + +p.time.slice(3, 5)) * 60_000;
    guess += wanted - shown;
  }
  return new Date(guess).toISOString();
}

export const addDays = (d: ISODate, n: number): ISODate => fromUTC(toUTC(d) + n * DAY_MS);
export const diffDays = (a: ISODate, b: ISODate): number => Math.round((toUTC(b) - toUTC(a)) / DAY_MS);

/** Montag = 0 … Sonntag = 6 */
export const weekday = (d: ISODate): number => (new Date(toUTC(d)).getUTCDay() + 6) % 7;
export const weekStart = (d: ISODate): ISODate => addDays(d, -weekday(d));
export const weekDays = (d: ISODate): ISODate[] => {
  const start = weekStart(d);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
};

/** Budgetwoche: Montag bis Sonntag, am Monatswechsel in zwei Abschnitte geteilt. */
export const budgetWeek = (d: ISODate): ISODate[] => weekDays(d).filter((x) => monthOf(x) === monthOf(d));

/** Kalenderwoche nach ISO 8601. */
export function isoWeek(d: ISODate): { year: number; week: number } {
  const thursday = addDays(weekStart(d), 3);
  const year = +thursday.slice(0, 4);
  return { year, week: Math.floor(diffDays(`${year}-01-01`, thursday) / 7) + 1 };
}

export const monthOf = (d: ISODate): MonthKey => d.slice(0, 7);
export const daysInMonth = (m: MonthKey): number => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate();
export const monthStart = (m: MonthKey): ISODate => `${m}-01`;
export const monthEnd = (m: MonthKey): ISODate => `${m}-${pad(daysInMonth(m))}`;
export function addMonths(m: MonthKey, n: number): MonthKey {
  const total = +m.slice(0, 4) * 12 + (+m.slice(5, 7) - 1) + n;
  return `${pad(Math.floor(total / 12), 4)}-${pad((((total % 12) + 12) % 12) + 1)}`;
}
export const monthDays = (m: MonthKey): ISODate[] =>
  Array.from({ length: daysInMonth(m) }, (_, i) => `${m}-${pad(i + 1)}`);

/** Tag im Monat; in kürzeren Monaten der letzte Kalendertag. */
export const clampedDay = (m: MonthKey, day: number): ISODate => `${m}-${pad(Math.min(day, daysInMonth(m)))}`;

/* ---------- Bankarbeitstage ---------- */

/** Ostersonntag (gregorianisch, Verfahren nach Meeus/Jones/Butcher) */
function easterSunday(year: number): ISODate {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4;
  const g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return `${year}-${pad(Math.floor(n / 31))}-${pad((n % 31) + 1)}`;
}

const holidayCache = new Map<number, Set<ISODate>>();
/** Gesetzliche Feiertage in Nordrhein-Westfalen */
export function holidaysNRW(year: number): Set<ISODate> {
  let days = holidayCache.get(year);
  if (!days) {
    const easter = easterSunday(year);
    days = new Set([
      ...['01-01', '05-01', '10-03', '11-01', '12-25', '12-26'].map((d) => `${year}-${d}`),
      // Karfreitag, Ostermontag, Christi Himmelfahrt, Pfingstmontag, Fronleichnam
      ...[-2, 1, 39, 50, 60].map((n) => addDays(easter, n)),
    ]);
    holidayCache.set(year, days);
  }
  return days;
}

/** Montag bis Freitag, kein Feiertag in NRW */
export const isBankDay = (d: ISODate): boolean => weekday(d) < 5 && !holidaysNRW(+d.slice(0, 4)).has(d);
/** Der Tag selbst oder der nächste Bankarbeitstag danach */
export function nextBankDay(d: ISODate): ISODate {
  let day = d;
  while (!isBankDay(day)) day = addDays(day, 1);
  return day;
}

export const formatDate = (d: ISODate): string => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;
export const formatDateShort = (d: ISODate): string => `${d.slice(8, 10)}.${d.slice(5, 7)}.`;
export const formatDateLong = (d: ISODate): string => `${+d.slice(8, 10)}. ${MONTHS[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
export const formatWeekdayDate = (d: ISODate): string => `${WEEKDAYS_SHORT[weekday(d)]}, ${formatDate(d)}`;
export const formatMonth = (m: MonthKey): string => `${MONTHS[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}`;
const formatRange = (days: ISODate[]): string =>
  days.length === 1 ? formatDate(days[0]) : `${formatDateShort(days[0])} – ${formatDate(days.at(-1)!)}`;
export const formatWeekRange = (d: ISODate): string => formatRange(weekDays(d));
export const formatBudgetWeek = (d: ISODate): string => formatRange(budgetWeek(d));
export const formatInstant = (iso: string): string => {
  const p = berlinParts(iso);
  return `${formatDate(p.date)}, ${p.time} Uhr`;
};

export function relativeDay(d: ISODate, ref: ISODate): string {
  const n = diffDays(ref, d);
  if (n === 0) return 'Heute';
  if (n === 1) return 'Morgen';
  if (n === -1) return 'Gestern';
  return formatWeekdayDate(d);
}
