import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { EXPENSE_ICON } from '../../components/icons';
import { DateInput, Field, MoneyInput, moneyText, readMoney, Segmented, Sheet, useForm } from '../../components/ui';
import { EXPENSE_CATEGORIES, type Expense, type ExpenseCategory } from '../../data/schema';
import { formatDate, formatInstant, formatWeekdayDate, type ISODate } from '../../lib/dates';
import { latestBalance } from '../../lib/finance';
import { formatEuro } from '../../lib/money';
import { addExpense } from '../../state/actions';
import { useToday } from '../../state/app';
import { commit, put, remove, useFinance } from '../../state/store';
import { toast } from '../../state/toast';
import { CATEGORY_LABEL } from '../labels';
import { IncludedField, type Override } from './IncludedField';

const SHORT: Record<ExpenseCategory, string> = { fuel: 'Sprit', food: 'Essen', lifestyle: 'Lifestyle' };
const CATEGORY_OPTIONS = EXPENSE_CATEGORIES.map((c) => ({ value: c, label: SHORT[c], icon: EXPENSE_ICON[c] }));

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

function deleteExpense(expense: Expense) {
  commit(remove('expenses', expense.id));
  toast('Ausgabe gelöscht', { undo: () => commit(put('expenses', expense)) });
}

function Rows({ list, dated, onEdit }: { list: Expense[]; dated?: boolean; onEdit: (e: Expense) => void }) {
  return (
    <ul className="list">
      {list.map((e) => {
        const I = EXPENSE_ICON[e.category], label = `${e.note || CATEGORY_LABEL[e.category]}, ${formatEuro(e.amount)}`;
        const sub = [dated && formatDate(e.date), e.note && CATEGORY_LABEL[e.category]].filter(Boolean).join(', ');
        return (
          <li key={e.id}>
            <I size={18} className="muted" aria-hidden="true" />
            <button type="button" className="list-main" onClick={() => onEdit(e)} aria-label={`${label} bearbeiten`}>
              <span className="row between"><span className="title clip">{e.note || CATEGORY_LABEL[e.category]}</span><b className="num">{formatEuro(e.amount)}</b></span>
              {sub && <small>{sub}</small>}
            </button>
            <button type="button" className="icon-btn" aria-label={`${label} löschen`} onClick={() => deleteExpense(e)}><Trash2 size={17} /></button>
          </li>
        );
      })}
    </ul>
  );
}

/** Ausgaben zum Antippen (bearbeiten) mit Papierkorb, nach Tagen gruppiert oder als kurze Liste mit Datum. */
export function ExpenseList({ list, flat }: { list: Expense[]; flat?: boolean }) {
  const [edit, setEdit] = useState<Expense | null>(null);
  return (
    <>
      {flat ? <Rows dated list={list} onEdit={setEdit} /> : groupByDate(list).map(([date, rows]) => (
        <section key={date} style={{ marginBottom: 10 }}>
          <h3 className="muted small">{formatWeekdayDate(date)}</h3>
          <Rows list={rows} onEdit={setEdit} />
        </section>
      ))}
      {edit && <ExpenseSheet expense={edit} onClose={() => setEdit(null)} />}
    </>
  );
}

/** Neueste zuerst */
export const byDate = (a: Expense, b: Expense) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);

function groupByDate(list: Expense[]): [ISODate, Expense[]][] {
  const map = new Map<ISODate, Expense[]>();
  for (const e of list) map.set(e.date, [...(map.get(e.date) ?? []), e]);
  return [...map];
}

function ExpenseSheet({ expense, onClose }: { expense: Expense; onClose: () => void }) {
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
    deleteExpense(expense);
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
