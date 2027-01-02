import { Scale } from 'lucide-react';
import { Card, Euro } from '../../components/ui';
import { addMonths, formatDate, formatInstant, formatMonth, monthEnd } from '../../lib/dates';
import { monthComparisons, type MonthComparison, type NextComparison } from '../../lib/finance';
import { formatEuro } from '../../lib/money';
import { useToday } from '../../state/app';
import { useFinance } from '../../state/store';

export const comparisonText = (difference: number) =>
  difference < 0 ? 'mehr ausgegeben als geplant' : difference > 0 ? 'weniger ausgegeben als geplant' : 'Genau im Plan';

function Next({ month, target }: Omit<NextComparison, 'shifted'>) {
  const today = useToday(), before = addMonths(month, -1);
  if (target !== null) {
    return <p className="muted small">{today > monthEnd(month) ? `Für ${formatMonth(month)} fehlt noch dein Kontostand vom ${formatDate(monthEnd(month))}.` : `Nächster Vergleich: Trag am ${formatDate(monthEnd(month))} deinen Kontostand ein.`} Nach Plan wären es dann <b className="num">{formatEuro(target)}</b>.</p>;
  }
  if (today <= monthEnd(before)) return <p className="muted small">Der Vergleich beginnt im {formatMonth(month)}. Trag am {formatDate(monthEnd(before))} deinen Kontostand ein, er ist der Startwert.</p>;
  return <p className="muted small">Für {formatMonth(month)} fehlt der Kontostand von Ende {formatMonth(before)}. Trag am {formatDate(monthEnd(month))} deinen Kontostand ein, dann klappt der Vergleich ab {formatMonth(addMonths(month, 1))}.</p>;
}

function Latest({ month, start, end, planned, actual, difference }: MonthComparison) {
  return (
    <>
      <p className="muted small">{formatMonth(month)}</p>
      <p className={`big ${difference < 0 ? 'danger' : difference > 0 ? 'neon' : ''}`}>{formatEuro(Math.abs(difference))}</p>
      <p className="small">{comparisonText(difference)}</p>
      <table style={{ margin: '12px 0' }}>
        <tbody>
          <tr><th scope="row">Kontostand am Anfang<small className="muted" style={{ display: 'block' }}>{formatInstant(start.at)}</small></th><td><Euro value={start.amount} /></td></tr>
          <tr><th scope="row">Kontostand am Ende<small className="muted" style={{ display: 'block' }}>{formatInstant(end.at)}</small></th><td><Euro value={end.amount} /></td></tr>
          <tr><th scope="row">Tatsächlicher Überschuss</th><td><Euro sign value={actual} /></td></tr>
          <tr><th scope="row">Geplanter Überschuss</th><td><Euro sign value={planned} /></td></tr>
          <tr className="sum"><th scope="row">Unterschied</th><td><Euro sign value={difference} /></td></tr>
        </tbody>
      </table>
    </>
  );
}

/** Geplanter Überschuss gegen die echte Veränderung des Kontostands, immer von Monatsende zu Monatsende. */
export function ComparisonCard() {
  const { done, next } = monthComparisons(useFinance(), useToday());
  if (!done.length && !next) return null;
  return (
    <Card title="Monatsvergleich" icon={Scale}>
      {done.length > 0 && <Latest {...done[0]} />}
      {next && <Next {...next} />}
      {done.length > 1 && (
        <table style={{ marginTop: 14 }}>
          <thead><tr><th scope="col">Monat</th><th scope="col">Überschuss</th><th scope="col">Unterschied</th></tr></thead>
          <tbody>
            {done.map((c) => (
              <tr key={c.month}>
                <th scope="row">{formatMonth(c.month)}<small className="muted" style={{ display: 'block' }}>geplant {formatEuro(c.planned)}</small></th>
                <td><Euro value={c.actual} /></td><td><b><Euro sign value={c.difference} /></b></td>
              </tr>
            ))}
            <tr className="sum"><th scope="row">Zusammen</th><td><Euro value={done.reduce((s, c) => s + c.actual, 0)} /></td><td><Euro sign value={done.reduce((s, c) => s + c.difference, 0)} /></td></tr>
          </tbody>
        </table>
      )}
      {done.length > 0 && <p className="muted small" style={{ marginTop: 10 }}>Verglichen wird, was auf dem Konto wirklich passiert ist. Auch ungeplante Einnahmen und früher oder später gebuchte Zahlungen verändern den Unterschied.</p>}
      {(next?.shifted || done.some((c) => c.shifted)) && <p className="muted small" style={{ marginTop: 10 }}>Zahlungen vom Monatsende, die auf ein Wochenende oder einen Feiertag fallen, zählen hier zum Folgemonat.</p>}
    </Card>
  );
}
