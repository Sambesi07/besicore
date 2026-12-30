import { Ellipsis } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Logo, NAV } from './components/icons';
import { Sheet, Toasts } from './components/ui';
import { Dashboard } from './features/dashboard/Dashboard';
import { FinancePage } from './features/finance/FinancePage';
import { LogPage } from './features/logs/LogPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { TasksPage } from './features/tasks/TasksPage';
import { InstallHint } from './features/InstallHint';
import { href, useRoute, type Route } from './state/app';
import { useStore } from './state/store';

const MAIN: Route[] = ['dashboard', 'gym', 'todo', 'finanzen'];

function Page({ route, sub }: { route: Route; sub: string }) {
  switch (route) {
    case 'dashboard': return <Dashboard />;
    case 'gym': return <LogPage key="gym" category="gym" />;
    case 'huefte': return <LogPage key="hip" category="hip" />;
    case 'nacken': return <LogPage key="neck" category="neck" />;
    case 'zucker': return <LogPage key="sugar" category="sugar" />;
    case 'todo': return <TasksPage />;
    case 'finanzen': return <FinancePage tab={sub} />;
    case 'einstellungen': return <SettingsPage />;
  }
}

export function App() {
  const status = useStore((s) => s.status);
  const { route, sub } = useRoute();
  const [more, setMore] = useState(false);
  useEffect(() => { window.scrollTo(0, 0); setMore(false); }, [route]);

  if (status === 'failed') {
    return (
      <div className="boot"><div className="stack">
        <Logo />
        <p>Der lokale Speicher ist nicht erreichbar. Schließe andere BesiCore-Fenster und beende den privaten Modus des Browsers.</p>
        <button type="button" className="btn primary" onClick={() => window.location.reload()}>Erneut versuchen</button>
      </div></div>
    );
  }
  if (status === 'loading') return <div className="boot" aria-busy="true"><Logo /></div>;

  return (
    <div className="shell">
      <header className="topbar"><a href={href('dashboard')} aria-label="Zum Dashboard"><Logo /></a></header>
      <nav className="side nav" aria-label="Hauptnavigation">
        <a href={href('dashboard')} aria-label="Zum Dashboard"><Logo /></a>
        <ul>
          {NAV.map(({ route: r, label, icon: I }) => (
            <li key={r}><a href={href(r)} aria-current={r === route ? 'page' : undefined}><I size={19} strokeWidth={1.9} />{label}</a></li>
          ))}
        </ul>
      </nav>
      <main className="page"><InstallHint /><Page route={route} sub={sub} /></main>
      <nav className="bottom-nav nav" aria-label="Hauptnavigation">
        {NAV.filter((n) => MAIN.includes(n.route)).map(({ route: r, label, short, icon: I }) => (
          <a key={r} href={href(r)} aria-current={r === route ? 'page' : undefined}><I size={21} strokeWidth={1.9} />{short ?? label}</a>
        ))}
        <button type="button" data-active={MAIN.includes(route) ? undefined : ''} aria-haspopup="dialog" onClick={() => setMore(true)}><Ellipsis size={21} />Mehr</button>
      </nav>
      {more && (
        <Sheet title="Alle Bereiche" onClose={() => setMore(false)}>
          <nav className="more-grid nav" aria-label="Alle Bereiche">
            {NAV.map(({ route: r, label, icon: I }) => (
              <a key={r} href={href(r)} aria-current={r === route ? 'page' : undefined} onClick={() => setMore(false)}><I size={20} strokeWidth={1.9} />{label}</a>
            ))}
          </nav>
        </Sheet>
      )}
      <Toasts />
    </div>
  );
}
