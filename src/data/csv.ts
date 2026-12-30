import type { Data } from './schema';
import { CATEGORY_LABEL, LOG_META } from '../features/labels';
import { formatDate, formatInstant, formatMonth, type ISODate } from '../lib/dates';
import { centsToInput } from '../lib/money';
import { forecast, itemAmount } from '../lib/finance';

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
    id: 'zahlungen', label: 'Bestätigte Zahlungen',
    build: (d) => [
      ['Monat', 'Art', 'Bezeichnung', 'Betrag (EUR)', 'Gebucht am'],
      ...Object.values(d.payments).sort(byDate).map((p) => [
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
        fixedItems: Object.values(d.fixedItems), payments: Object.values(d.payments), budgets: Object.values(d.budgets),
        expenses: Object.values(d.expenses), balances: Object.values(d.balances),
      }, today)?.months.map((m) => [formatMonth(m.month), centsToInput(m.end)]) ?? []),
    ],
  },
  {
    id: 'logs', label: 'Wochen-Logs',
    build: (d) => [
      ['Datum', 'Bereich', 'Status', 'Trainingsart / Routine', 'Notiz'],
      ...Object.values(d.logs).sort((a, b) => byDate(a, b) || a.category.localeCompare(b.category)).map((l) => [
        formatDate(l.date), LOG_META[l.category].label,
        l.status === 'missed' ? 'Süßigkeiten gegessen' : l.category === 'sugar' ? 'Süßigkeitenfrei' : 'Erledigt',
        (l.workoutTypeId && d.workoutTypes[l.workoutTypeId]?.name) || (l.routineId && d.routines[l.routineId]?.name) || '', l.note,
      ]),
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
