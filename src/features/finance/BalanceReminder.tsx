import { CalendarPlus, Landmark } from 'lucide-react';
import { Glass } from '../../components/ui';
import { formatMonth, monthOf } from '../../lib/dates';
import { balanceDue } from '../../lib/finance';
import { iosStandalone } from '../../native/files';
import { href, useToday } from '../../state/app';
import { useFinance } from '../../state/store';

/** Steht am Monatsletzten oben im Dashboard, bis der Kontostand eingetragen ist. */
export function BalanceReminder() {
  const today = useToday();
  const month = balanceDue(useFinance(), today);
  if (!month) return null;
  return (
    <Glass className="stack" aria-label="Erinnerung Kontostand" style={{ marginBottom: 'var(--gap)' }}>
      <div>
        <h2 className="row"><Landmark size={18} className="neon" aria-hidden="true" />{month === monthOf(today) ? 'Heute ist Monatsende' : `Kontostand von Ende ${formatMonth(month)} fehlt`}</h2>
        <p className="muted small" style={{ marginTop: 4 }}>Trag deinen Kontostand ein, damit der Monatsvergleich stimmt.</p>
      </div>
      <a className="btn primary" href={href('finanzen', 'kontostand')}>Zum Kontostand</a>
    </Glass>
  );
}

/** Vom Home-Bildschirm gestartet kann iOS die Termindatei nicht selbst öffnen, deshalb geht der Link dort an Safari. */
const calendarLink = () => {
  const url = new URL('kontostand-erinnerung.ics', document.baseURI).href;
  return iosStandalone() ? `x-safari-${url}` : url;
};

export const CalendarReminder = () => (
  <div className="stack">
    <div>
      <h3>Kontostand am Monatsende</h3>
      <p className="muted small" style={{ marginTop: 4 }}>Am letzten Tag des Monats steht der Hinweis im Dashboard. Für eine Mitteilung bei geschlossener App trägst du einmal einen Termin in deinen Kalender ein. Er meldet sich an jedem Monatsletzten um 19:00 Uhr, die Uhrzeit kannst du dort ändern.</p>
    </div>
    <a className="btn" href={calendarLink()}><CalendarPlus size={18} />Termin zum Kalender hinzufügen</a>
  </div>
);
