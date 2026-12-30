import { Plus, Wallet } from 'lucide-react';
import { useState } from 'react';
import { EXPENSE_ICON } from '../../components/icons';
import { Bar, Card, DateInput, Euro, Field, MoneyInput, readMoney, Segmented } from '../../components/ui';
import { EXPENSE_CATEGORIES, type ExpenseCategory } from '../../data/schema';
import { formatWeekRange, type ISODate } from '../../lib/dates';
import { totalUsage, weekUsage, type BudgetUsage } from '../../lib/finance';
import { formatEuro } from '../../lib/money';
import { addExpense } from '../../state/actions';
import { href, useToday } from '../../state/app';
import { useFinance } from '../../state/store';
import { CATEGORY_LABEL } from '../labels';

export function UsageRow({ category, usage, label = CATEGORY_LABEL[category] }: { category: ExpenseCategory; usage: BudgetUsage; label?: string }) {
  const I = EXPENSE_ICON[category];
  return (
    <div className="budget-row">
      <div className="row between">
        <span className="name"><I size={17} strokeWidth={1.9} aria-hidden="true" />{label}</span>
        <span className="left"><Euro value={usage.remaining} /></span>
      </div>
      <Bar label={`${label}: Budgetverbrauch`} used={usage.spent} total={usage.budget} />
      <div className="sub"><span>{formatEuro(usage.spent)} ausgegeben</span><span>Budget {formatEuro(usage.budget)}</span></div>
    </div>
  );
}

const SHORT: Record<ExpenseCategory, string> = { fuel: 'Sprit', food: 'Essen', lifestyle: 'Lifestyle' };
export const CATEGORY_OPTIONS = EXPENSE_CATEGORIES.map((c) => ({ value: c, label: SHORT[c], icon: EXPENSE_ICON[c] }));

export function ExpenseForm() {
  const today = useToday();
  const [category, setCategory] = useState<ExpenseCategory>('fuel');
  const [amount, setAmount] = useState('');
  const [picked, setDate] = useState<ISODate | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const add = () => {
    const cents = readMoney(amount);
    if (!cents || cents < 0) return setError('Gib einen Betrag ein, zum Beispiel 12,50.');
    addExpense(cents, category, picked ?? today, note.trim());
    setAmount(''); setNote(''); setDate(null); setError('');
  };
  return (
    <form className="stack" noValidate onSubmit={(e) => { e.preventDefault(); add(); }}>
      <Segmented stacked label="Kategorie" value={category} onChange={setCategory} options={CATEGORY_OPTIONS} />
      <div className="grid2">
        <Field label="Betrag"><MoneyInput value={amount} invalid={!!error} onChange={(v) => { setAmount(v); setError(''); }} /></Field>
        <Field label="Datum"><DateInput value={picked ?? today} max={today} onChange={setDate} /></Field>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <input className="input" aria-label="Notiz (optional)" placeholder="Notiz (optional)" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      <button className="btn primary"><Plus size={18} />Hinzufügen</button>
    </form>
  );
}

export function BudgetCard({ date }: { date: ISODate }) {
  const data = useFinance();
  const rows = EXPENSE_CATEGORIES.map((category) => ({ category, usage: weekUsage(data, category, date) }));
  const total = totalUsage(rows.map((r) => r.usage));
  return (
    <Card icon={Wallet} title="Wochenbudget" href={href('finanzen', 'variabel')} meta={<span className="card-meta">{formatWeekRange(date).replace(/\.\d{4}$/, '.')}</span>}>
      <p className="big"><Euro value={total.remaining} /></p>
      <p className="muted small">{total.remaining < 0 ? 'über dem Wochenbudget' : 'verbleiben'} von {formatEuro(total.budget)}</p>
      {data.budgets.length === 0 && <div className="notice" style={{ marginTop: 12 }}><span>Noch keine Budgets festgelegt. <a className="neon" href={href('finanzen', 'variabel')}>Budgets einstellen</a></span></div>}
      <div className="budget-rows">{rows.map((r) => <UsageRow key={r.category} {...r} />)}</div>
      <hr className="divider" />
      <ExpenseForm />
    </Card>
  );
}
