import { LOG_CATEGORIES, type Data } from './schema';
import { CATEGORY_LABEL, LOG_META } from '../features/labels';
import { formatDate, formatInstant, formatMonth, type ISODate } from '../lib/dates';
import { areaNames, AUTO_STATUS, autoDates } from '../lib/logs';
import { centsToInput } from '../lib/money';
import { bookedPayments, forecast, itemAmount } from '../lib/finance';

type Cell = string | number | null | undefined;

/** Semikolon-CSV mit BOM für deutsches Excel. Texte werden gegen Formel-Ausführung geschützt. */
export function toCSV(rows: Cell[][]): string {
  const cell = (v: Cell) => {
    let s = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(,\d+)?$/.test(s)) s = `'${s}`;
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '\uFEFF' + rows.map((r) => r.map(cell).join(';')).join('\r\n') + '\r\n';
}

const booked = (d: Data, today: string) => bookedPayments(Object.values(d.fixedItems), Object.values(d.payments), today);
const byDate = <T extends { date: string }>(a: T, b: T) => a.date.localeCompare(b.date);

export const CSV_EXPORTS: { id: string; label: string; build: (d: Data, today: ISODate) => Cell[][] }[] = [
  {
    id: 'ausgaben', label: 'Variable Ausgaben',
    build: (d) => [
      ['Datum', 'Kategorie', 'Betrag (EUR)', 'Notiz', 'Erfasst am', 'ID'],
      ...Object.values(d.expenses).sort(byDate).map((e) => [
        formatDate(e.date), CATEGORY_LABEL[e.category], centsToInput(e.amount), e.note, formatInstant(e.createdAt), e.id,
      ]),
    ],
  },
  {
    id: 'fixposten', label: 'Fixe Einnahmen und Ausgaben',
    build: (d, today) => [
      ['Art', 'Bezeichnung', 'Betrag aktuell (EUR)', 'Buchungstag', 'Start', 'Ende', 'Notiz'],
      ...Object.values(d.fixedItems).sort((a, b) => a.kind.localeCompare(b.kind) || a.order - b.order).map((i) => [
        i.kind === 'income' ? 'Einnahme' : 'Ausgabe', i.name, centsToInput(itemAmount(i, today.slice(0, 7))),
        i.day ?? 'nicht eingestellt', formatDate(i.startDate), i.endDate ? formatDate(i.endDate) : '', i.note,
      ]),
    ],
  },
  {
    id: 'zahlungen', label: 'Gebuchte Zahlungen',
    build: (d, today) => [
      ['Monat', 'Art', 'Bezeichnung', 'Betrag (EUR)', 'Gebucht am'],
      ...booked(d, today).sort(byDate).map((p) => [
        formatMonth(p.month), p.kind === 'income' ? 'Einnahme' : 'Ausgabe', p.name, centsToInput(p.amount), formatDate(p.date),
      ]),
    ],
  },
  {
    id: 'kontostand', label: 'Kontostandhistorie',
    build: (d) => [
      ['Stand', 'Betrag (EUR)', 'Notiz', 'Eingetragen am'],
      ...Object.values(d.balances).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map((b) => [
        formatInstant(b.at), centsToInput(b.amount), b.note, formatInstant(b.createdAt),
      ]),
    ],
  },
  {
    id: 'prognose', label: 'Kontostandprognose',
    build: (d, today) => [
      ['Monat', 'Prognostizierter Kontostand (EUR)'],
      ...(forecast({
        fixedItems: Object.values(d.fixedItems), payments: booked(d, today), budgets: Object.values(d.budgets),
        expenses: Object.values(d.expenses), balances: Object.values(d.balances),
      }, today)?.months.map((m) => [formatMonth(m.month), centsToInput(m.end)]) ?? []),
    ],
  },
  {
    id: 'logs', label: 'Wochen-Logs',
    build: (d, today) => [
      ['Datum', 'Bereich', 'Status', 'Erfassung', 'Gym-Bereiche / Routine', 'Notiz'],
      ...[
        ...Object.values(d.logs).map((l) => ({
          date: l.date, category: l.category, status: l.status, source: 'Eingetragen', note: l.note,
          detail: areaNames(l, d.workoutTypes) || (l.routineId && d.routines[l.routineId]?.name) || '',
        })),
        ...LOG_CATEGORIES.flatMap((category) => autoDates(d.logs, category, today, d.settings.settings.autoFrom)
          .map((date) => ({ date, category, status: AUTO_STATUS[category], source: 'Automatisch', note: '', detail: '' }))),
      ].sort((a, b) => byDate(a, b) || a.category.localeCompare(b.category)).map((l) => {
        const meta = LOG_META[l.category];
        return [formatDate(l.date), meta.label, l.status === 'done' ? meta.doneLabel : meta.missedLabel, l.source, l.detail, l.note];
      }),
    ],
  },
  {
    id: 'aufgaben', label: 'Aufgaben',
    build: (d) => [
      ['Datum', 'Uhrzeit', 'Aufgabe', 'Priorität', 'Status', 'Erledigt am', 'Notiz'],
      ...Object.values(d.tasks).filter((t) => !t.skipped).sort(byDate).map((t) => [
        formatDate(t.date), t.time, t.title, { low: 'Niedrig', normal: 'Normal', high: 'Hoch' }[t.priority],
        t.done ? 'Erledigt' : 'Offen', t.doneAt ? formatInstant(t.doneAt) : '', t.note,
      ]),
    ],
  },
];
