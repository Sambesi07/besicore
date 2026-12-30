import { useEffect } from 'react';
import { FINANCE_TABS, href, type FinanceTab } from '../../state/app';
import { AccountSection } from './Account';
import { ExpenseHistory } from './ExpenseHistory';
import { FixedSection } from './Fixed';
import { ForecastSection } from './ForecastSection';
import { Overview } from './Overview';
import { VariableSection } from './Variable';

const TITLES: Record<FinanceTab, string> = {
  uebersicht: 'Übersicht', ausgaben: 'Fixe Ausgaben', einnahmen: 'Fixe Einnahmen', variabel: 'Variable Kosten',
  historie: 'Historie', kontostand: 'Kontostand', prognose: 'Prognose',
};

export function FinancePage({ tab }: { tab: string }) {
  const current: FinanceTab = (FINANCE_TABS as readonly string[]).includes(tab) ? (tab as FinanceTab) : 'uebersicht';
  useEffect(() => { window.scrollTo(0, 0); }, [current]);
  return (
    <>
      <div className="page-head"><h1>Finanzen</h1></div>
      <nav className="tabs" aria-label="Finanzbereiche">
        {FINANCE_TABS.map((t) => <a key={t} className="chip" href={href('finanzen', t)} aria-current={t === current ? 'page' : undefined}>{TITLES[t]}</a>)}
      </nav>
      {current === 'uebersicht' && <Overview />}
      {current === 'ausgaben' && <FixedSection key="expense" kind="expense" />}
      {current === 'einnahmen' && <FixedSection key="income" kind="income" />}
      {current === 'variabel' && <VariableSection />}
      {current === 'historie' && <ExpenseHistory />}
      {current === 'kontostand' && <AccountSection />}
      {current === 'prognose' && <ForecastSection />}
    </>
  );
}
