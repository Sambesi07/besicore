import { Search } from 'lucide-react';
import { useState } from 'react';
import { Card, MonthStepper, Segmented, WeekStepper } from '../../components/ui';
import { EXPENSE_CATEGORIES, type ExpenseCategory } from '../../data/schema';
import { monthOf, weekStart, type ISODate } from '../../lib/dates';
import { centsToInput, formatEuro } from '../../lib/money';
import { useToday } from '../../state/app';
import { useFinance } from '../../state/store';
import { CATEGORY_LABEL } from '../labels';
import { byDate, ExpenseForm, ExpenseList } from './Expenses';

export function ExpenseHistory() {
  const today = useToday();
  const { expenses } = useFinance();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ExpenseCategory | 'all'>('all');
  const [period, setPeriod] = useState<'all' | 'month' | 'week'>('month');
  const [month, setMonth] = useState(monthOf(today));
  const [week, setWeek] = useState<ISODate>(weekStart(today));
  const [limit, setLimit] = useState(100);

  const q = query.trim().toLowerCase();
  const list = expenses
    .filter((e) => category === 'all' || e.category === category)
    .filter((e) => (period === 'month' ? monthOf(e.date) === month : period === 'week' ? weekStart(e.date) === weekStart(week) : true))
    .filter((e) => !q || `${e.note} ${CATEGORY_LABEL[e.category]} ${centsToInput(e.amount)}`.toLowerCase().includes(q))
    .sort(byDate);

  return (
    <div className="columns two">
      <div>
        <Card title="Suche und Filter" icon={Search}>
          <div className="stack">
            <input className="input" type="search" aria-label="Ausgaben durchsuchen" placeholder="Notiz, Kategorie oder Betrag" value={query} onChange={(e) => setQuery(e.target.value)} />
            <select className="input" aria-label="Kategorie" value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory | 'all')}>
              <option value="all">Alle Kategorien</option>
              {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
            </select>
            <Segmented label="Zeitraum" value={period} onChange={setPeriod} options={[{ value: 'week', label: 'Woche' }, { value: 'month', label: 'Monat' }, { value: 'all', label: 'Alle' }]} />
            {period === 'month' && <MonthStepper value={month} onChange={setMonth} />}
            {period === 'week' && <WeekStepper value={week} onChange={setWeek} />}
          </div>
        </Card>
        <Card title="Ausgabe erfassen"><ExpenseForm /></Card>
      </div>
      <div>
        <Card title="Ausgaben" meta={<span className="card-meta"><b>{formatEuro(list.reduce((s, e) => s + e.amount, 0))}</b></span>}>
          {!list.length && <p className="empty">{expenses.length ? 'Keine Ausgabe passt zu diesen Filtern.' : 'Noch keine Ausgaben erfasst.'}</p>}
          <ExpenseList list={list.slice(0, limit)} />
          {list.length > limit && <button type="button" className="btn block small" onClick={() => setLimit(limit + 100)}>Weitere anzeigen</button>}
        </Card>
      </div>
    </div>
  );
}
