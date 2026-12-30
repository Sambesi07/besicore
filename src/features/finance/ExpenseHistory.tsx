import { ChevronRight, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { EXPENSE_ICON } from '../../components/icons';
import { Card, DateInput, Field, MoneyInput, moneyText, MonthStepper, readMoney, Segmented, Sheet, useForm, WeekStepper } from '../../components/ui';
import { EXPENSE_CATEGORIES, type Expense, type ExpenseCategory } from '../../data/schema';
import { formatInstant, formatWeekdayDate, monthOf, weekStart, type ISODate } from '../../lib/dates';
import { latestBalance } from '../../lib/finance';
import { centsToInput, formatEuro } from '../../lib/money';
import { useToday } from '../../state/app';
import { commit, put, remove, useFinance } from '../../state/store';
import { toast } from '../../state/toast';
import { CATEGORY_LABEL } from '../labels';
import { CATEGORY_OPTIONS, ExpenseForm } from './BudgetCard';
import { IncludedField, type Override } from './IncludedField';

export function ExpenseHistory() {
  const today = useToday();
  const { expenses } = useFinance();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ExpenseCategory | 'all'>('all');
  const [period, setPeriod] = useState<'all' | 'month' | 'week'>('month');
  const [month, setMonth] = useState(monthOf(today));
  const [week, setWeek] = useState<ISODate>(weekStart(today));
  const [edit, setEdit] = useState<Expense | null>(null);
  const [limit, setLimit] = useState(100);

  const q = query.trim().toLowerCase();
  const list = expenses
    .filter((e) => category === 'all' || e.category === category)
    .filter((e) => (period === 'month' ? monthOf(e.date) === month : period === 'week' ? weekStart(e.date) === weekStart(week) : true))
    .filter((e) => !q || `${e.note} ${CATEGORY_LABEL[e.category]} ${centsToInput(e.amount)}`.toLowerCase().includes(q))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const groups = groupByDate(list.slice(0, limit));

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
          {groups.map(([date, rows]) => (
            <section key={date} style={{ marginBottom: 10 }}>
              <h3 className="muted small">{formatWeekdayDate(date)}</h3>
              <ul className="list">
                {rows.map((e) => {
                  const I = EXPENSE_ICON[e.category];
                  return (
                    <li key={e.id}>
                      <I size={18} className="muted" style={{ flex: 'none' }} aria-hidden="true" />
                      <button type="button" className="list-main" onClick={() => setEdit(e)} aria-label={`${CATEGORY_LABEL[e.category]}, ${formatEuro(e.amount)} bearbeiten`}>
                        <span className="row between"><span className="title clip">{e.note || CATEGORY_LABEL[e.category]}</span><b className="num">{formatEuro(e.amount)}</b></span>
                        {e.note && <small>{CATEGORY_LABEL[e.category]}</small>}
                      </button>
                      <ChevronRight size={17} className="muted" aria-hidden="true" />
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {list.length > limit && <button type="button" className="btn block small" onClick={() => setLimit(limit + 100)}>Weitere anzeigen</button>}
        </Card>
      </div>
      {edit && <ExpenseSheet expense={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function groupByDate(list: Expense[]): [ISODate, Expense[]][] {
  const map = new Map<ISODate, Expense[]>();
  for (const e of list) map.set(e.date, [...(map.get(e.date) ?? []), e]);
  return [...map];
}

export function ExpenseSheet({ expense, onClose }: { expense: Expense; onClose: () => void }) {
  const today = useToday();
  const { balances } = useFinance();
  const [form, set] = useForm({
    amount: moneyText(expense.amount), category: expense.category, date: expense.date, note: expense.note, override: expense.balanceOverride as Override,
  });
  const [error, setError] = useState('');
  const save = () => {
    const amount = readMoney(form.amount);
    if (!amount || amount < 0) return setError('Gib einen Betrag ein, zum Beispiel 12,50.');
    commit(put('expenses', { ...expense, amount, category: form.category, date: form.date, note: form.note.trim(), balanceOverride: form.override }));
    onClose();
  };
  const del = () => {
    commit(remove('expenses', expense.id));
    toast('Ausgabe gelöscht', { undo: () => commit(put('expenses', expense)) });
    onClose();
  };
  return (
    <Sheet title="Ausgabe bearbeiten" onClose={onClose} onSubmit={save} footer={<>
      <button type="button" className="btn danger" onClick={del}><Trash2 size={17} />Löschen</button><button className="btn primary">Speichern</button>
    </>}>
      <Segmented stacked label="Kategorie" value={form.category} onChange={(category) => set({ category })} options={CATEGORY_OPTIONS} />
      <div className="grid2">
        <Field label="Betrag" error={error}><MoneyInput value={form.amount} invalid={!!error} onChange={(amount) => { set({ amount }); setError(''); }} /></Field>
        <Field label="Datum"><DateInput value={form.date} max={today} onChange={(date) => set({ date, override: null })} /></Field>
      </div>
      <Field label="Notiz (optional)"><input className="input" maxLength={500} value={form.note} onChange={(e) => set({ note: e.target.value })} /></Field>
      <IncludedField anchor={latestBalance(balances)} date={form.date} recordedAt={expense.createdAt} value={form.override} onChange={(override) => set({ override })} />
      <p className="muted small">Erfasst am {formatInstant(expense.createdAt)}</p>
    </Sheet>
  );
}
