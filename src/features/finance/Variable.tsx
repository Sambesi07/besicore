import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { EXPENSE_ICON } from '../../components/icons';
import { Bar, Card, Euro, Field, MoneyInput, moneyText, MonthStepper, readMoney, Sheet, Tile } from '../../components/ui';
import { EXPENSE_CATEGORIES, type ExpenseCategory } from '../../data/schema';
import { addDays, addMonths, formatMonth, budgetWeek, formatBudgetWeek, isoWeek, monthEnd, monthOf, monthStart, weekStart, type MonthKey } from '../../lib/dates';
import { monthBudget, monthUsage, totalUsage, weekUsage } from '../../lib/finance';
import { formatEuro } from '../../lib/money';
import { setBudget } from '../../state/actions';
import { useToday } from '../../state/app';
import { commit, put, remove, useFinance } from '../../state/store';
import { toast } from '../../state/toast';
import { CATEGORY_LABEL } from '../labels';
import { byDate, ExpenseForm, ExpenseList } from './Expenses';

export function VariableSection() {
  const today = useToday();
  const data = useFinance();
  const current = monthOf(today);
  const [month, setMonth] = useState<MonthKey>(current);
  const [edit, setEdit] = useState<ExpenseCategory | null>(null);
  const total = totalUsage(EXPENSE_CATEGORIES.map((c) => monthUsage(data, c, month)));
  const expenses = data.expenses.filter((e) => monthOf(e.date) === month).sort(byDate);
  const weeks: string[] = [];
  for (let d = weekStart(monthStart(month)); d <= monthEnd(month); d = addDays(d, 7)) weeks.push(d < monthStart(month) ? monthStart(month) : d);

  return (
    <div className="columns two">
      <div>
        <Card title="Monatsbudgets">
          <MonthStepper value={month} onChange={setMonth} />
          <div className="tiles" style={{ marginTop: 10 }}>
            <Tile label="Budget gesamt" value={<Euro value={total.budget} />} />
            <Tile label="Verbleibend" value={<Euro value={total.remaining} />} />
          </div>
        </Card>
        {EXPENSE_CATEGORIES.map((c) => {
          const m = monthUsage(data, c, month), w = weekUsage(data, c, today);
          return (
            <Card key={c} icon={EXPENSE_ICON[c]} title={CATEGORY_LABEL[c]} meta={<button type="button" className="btn small" aria-label={`Budget für ${CATEGORY_LABEL[c]} ändern`} onClick={() => setEdit(c)}><Pencil size={15} />Budget</button>}>
              <Bar label={`${CATEGORY_LABEL[c]}: Monatsverbrauch`} used={m.spent} total={m.budget} />
              <table style={{ marginTop: 8 }}>
                <thead><tr><th scope="col"><span className="sr">Wert</span></th><th scope="col">{month === current ? 'Monat' : formatMonth(month)}</th>{month === current && <th scope="col">Diese Woche</th>}</tr></thead>
                <tbody>
                  <tr><th scope="row">Budget</th><td><Euro value={m.budget} /></td>{month === current && <td><Euro value={w.budget} /></td>}</tr>
                  <tr><th scope="row">Ausgegeben</th><td>{formatEuro(m.spent)}</td>{month === current && <td>{formatEuro(w.spent)}</td>}</tr>
                  <tr className="sum"><th scope="row">Verbleibend</th><td><Euro value={m.remaining} /></td>{month === current && <td><Euro value={w.remaining} /></td>}</tr>
                </tbody>
              </table>
            </Card>
          );
        })}
      </div>
      <div>
        <Card title="Ausgabe erfassen" icon={Plus}><ExpenseForm /></Card>
        <Card title={`Ausgaben im ${formatMonth(month)}`} meta={expenses.length > 0 && <span className="card-meta"><b>{formatEuro(total.spent)}</b></span>}>
          {expenses.length ? <ExpenseList list={expenses} /> : <p className="empty">In diesem Monat ist noch nichts erfasst.</p>}
        </Card>
        <Card title="Wochenbudgets">
          <table>
            <thead><tr><th scope="col">Woche</th><th scope="col">Budget</th><th scope="col">Rest</th></tr></thead>
            <tbody>
              {weeks.map((d) => {
                const u = totalUsage(EXPENSE_CATEGORIES.map((c) => weekUsage(data, c, d)));
                return (
                  <tr key={d}>
                    <th scope="row"><span className={d === budgetWeek(today)[0] ? 'neon' : ''}>KW {isoWeek(d).week}</span><small className="muted" style={{ display: 'block' }}>{formatBudgetWeek(d)}</small></th>
                    <td><Euro value={u.budget} /></td><td><Euro value={u.remaining} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="muted small" style={{ marginTop: 10 }}>Am Monatsende endet die Woche, und ab dem 1. gilt das neue Monatsbudget. Reste werden nicht auf die nächste Woche übertragen, bleiben aber im Monatsbudget.</p>
        </Card>
      </div>
      {edit && <BudgetSheet category={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

export function BudgetSheet({ category, onClose }: { category: ExpenseCategory; onClose: () => void }) {
  const current = monthOf(useToday());
  const { budgets } = useFinance();
  const [amount, setAmount] = useState(moneyText(monthBudget(budgets, category, current)));
  const [from, setFrom] = useState(current);
  const [error, setError] = useState('');
  const list = budgets.filter((b) => b.category === category).sort((a, b) => b.from.localeCompare(a.from));
  const save = () => {
    const cents = readMoney(amount);
    if (cents === null || cents < 0) return setError('Gib einen Betrag ein, zum Beispiel 120,00.');
    setBudget(category, from, cents);
    toast(`Budget gilt ab ${formatMonth(from)}`);
    onClose();
  };
  return (
    <Sheet title={`Budget ${CATEGORY_LABEL[category]}`} onClose={onClose} onSubmit={save} footer={<button className="btn primary">Speichern</button>}>
      <div className="grid2">
        <Field label="Monatsbudget" error={error}><MoneyInput value={amount} invalid={!!error} onChange={(v) => { setAmount(v); setError(''); }} /></Field>
        <Field label="Gilt ab">
          <select className="input" value={from} onChange={(e) => setFrom(e.target.value)}>
            {Array.from({ length: 13 }, (_, i) => addMonths(current, i)).map((m) => <option key={m} value={m}>{formatMonth(m)}</option>)}
          </select>
        </Field>
      </div>
      <p className="muted small">Frühere Monate behalten ihr damaliges Budget.</p>
      {list.length > 0 && (
        <div className="field"><span>Verlauf</span>
          <ul className="list">
            {list.map((b) => (
              <li key={b.id}><span className="grow">ab {formatMonth(b.from)}</span><b className="num">{formatEuro(b.amount)}</b>
                {b.from > current && <button type="button" className="icon-btn" aria-label={`Änderung ab ${formatMonth(b.from)} löschen`} onClick={() => { commit(remove('budgets', b.id)); toast('Geplante Änderung gelöscht', { undo: () => commit(put('budgets', b)) }); }}><Trash2 size={17} /></button>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Sheet>
  );
}
