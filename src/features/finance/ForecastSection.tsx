import { AlertCircle } from 'lucide-react';
import { Card, Euro } from '../../components/ui';
import { formatInstant, formatMonth, monthOf } from '../../lib/dates';
import { forecast } from '../../lib/finance';
import { href, useToday } from '../../state/app';
import { useFinance } from '../../state/store';
import { BalanceProposal } from './Account';
import { OpenPoints } from './Overview';

export function ForecastSection() {
  const today = useToday();
  const data = useFinance();
  const result = forecast(data, today);
  if (!result) {
    return (
      <div className="stack" style={{ gap: 'var(--gap)' }}>
        <BalanceProposal />
        <Card title="Prognose"><p className="muted">Sobald dein Kontostand bestätigt ist, stehen hier der laufende Monat und die zwölf Folgemonate. <a className="neon" href={href('finanzen', 'kontostand')}>Zum Kontostand</a></p></Card>
      </div>
    );
  }
  const [now, ...next] = result.months;
  const future = result.baseMonth > monthOf(today);
  return (
    <div className="columns two">
      <div>
        <Card title={`Ende ${formatMonth(now.month)}`}>
          <p className="big"><Euro value={now.end} /></p>
          {future ? (
            <p className="muted small" style={{ marginTop: 8 }}>Dein bestätigter Kontostand gilt erst ab {formatMonth(result.baseMonth)}. Bis dahin bleibt er unverändert, gerechnet wird ab diesem Monat.</p>
          ) : (
            <table style={{ marginTop: 12 }}>
              <tbody>
                <tr><th scope="row">Aktueller Kontostand</th><td><Euro value={now.start} /></td></tr>
                <tr><th scope="row">Offene fixe Einnahmen</th><td><Euro sign value={now.openIncome} /></td></tr>
                <tr><th scope="row">Offene fixe Ausgaben</th><td><Euro value={-now.openFixed} /></td></tr>
                <tr><th scope="row">Restliche variable Budgets</th><td><Euro value={-now.openVariable} /></td></tr>
                <tr className="sum"><th scope="row">Prognose Monatsende</th><td><Euro value={now.end} /></td></tr>
              </tbody>
            </table>
          )}
          {result.overdue.length > 0 && (
            <div className="notice" style={{ marginTop: 12 }}><AlertCircle size={18} /><span><b>{result.overdue.length} {result.overdue.length === 1 ? 'Zahlung' : 'Zahlungen'} aus Vormonaten noch offen.</b> Sie sind hier eingerechnet. Bestätige sie unter <a className="neon" href={href('finanzen', 'ausgaben')}>Fixe Ausgaben</a> oder <a className="neon" href={href('finanzen', 'einnahmen')}>Fixe Einnahmen</a>.</span></div>
          )}
        </Card>
        <OpenPoints />
      </div>
      <div>
        <Card title="Die nächsten zwölf Monate">
          <table>
            <thead><tr><th scope="col">Monat</th><th scope="col">Kontostand am Monatsende</th></tr></thead>
            <tbody>{next.map((m) => <tr key={m.month}><th scope="row">{formatMonth(m.month)}</th><td><b><Euro value={m.end} /></b></td></tr>)}</tbody>
          </table>
          <p className="muted small" style={{ marginTop: 10 }}>Grundlage: Kontostand mit Stand {formatInstant([...data.balances].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0].at)}, geplante Einnahmen, fixe Ausgaben und volle variable Budgets.</p>
        </Card>
      </div>
    </div>
  );
}
