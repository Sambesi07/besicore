import { Wallet } from 'lucide-react';
import { EXPENSE_ICON } from '../../components/icons';
import { Bar, Card, Euro } from '../../components/ui';
import { EXPENSE_CATEGORIES, type ExpenseCategory } from '../../data/schema';
import { formatBudgetWeek, formatMonth, monthOf, type ISODate } from '../../lib/dates';
import { monthUsage, totalUsage, weekUsage, type BudgetUsage } from '../../lib/finance';
import { formatEuro } from '../../lib/money';
import { href } from '../../state/app';
import { useFinance } from '../../state/store';
import { CATEGORY_LABEL } from '../labels';
import { ExpenseForm, ExpenseList } from './Expenses';

/** Wochenrichtwert in klein: was in dieser Woche noch drin ist oder schon darüber liegt. */
const WeekGuide = ({ label, week }: { label: string; week: BudgetUsage }) => (
  <p className="week-guide"><span>{label}</span>
    {week.remaining < 0
      ? <span><b className="danger">{formatEuro(-week.remaining)} über</b> {formatEuro(week.budget)}</span>
      : <span>noch <b>{formatEuro(week.remaining)}</b> von {formatEuro(week.budget)}</span>}
  </p>
);

/** Nur hier gibt es einen Richtwert pro Woche, Sprit und Lifestyle werden über den Monat geplant. */
const WEEKLY: ExpenseCategory[] = ['food'];

function UsageRow({ category, month, week }: { category: ExpenseCategory; month: BudgetUsage; week: BudgetUsage }) {
  const I = EXPENSE_ICON[category], label = CATEGORY_LABEL[category];
  return (
    <div className="budget-row">
      <div className="row between">
        <span className="name"><I size={17} strokeWidth={1.9} aria-hidden="true" />{label}</span>
        <span className="left"><Euro value={month.remaining} /></span>
      </div>
      <Bar label={`${label}: Verbrauch im Monat`} used={month.spent} total={month.budget} />
      <div className="sub"><span>{formatEuro(month.spent)} ausgegeben</span><span>Budget {formatEuro(month.budget)}</span></div>
      {WEEKLY.includes(category) && <WeekGuide label="Diese Woche" week={week} />}
    </div>
  );
}

/** Monatsbudget groß, der Richtwert für die gewählte Woche klein darunter. */
export function BudgetCard({ date }: { date: ISODate }) {
  const data = useFinance();
  const month = monthOf(date);
  const rows = EXPENSE_CATEGORIES.map((category) => ({ category, month: monthUsage(data, category, month), week: weekUsage(data, category, date) }));
  const recent = data.expenses.filter((e) => monthOf(e.date) === month).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3);
  const total = totalUsage(rows.map((r) => r.month)), week = totalUsage(rows.map((r) => r.week));
  return (
    <Card icon={Wallet} title="Monatsbudget" href={href('finanzen', 'variabel')} meta={<span className="card-meta">{formatMonth(month)}</span>}>
      <p className="big"><Euro value={total.remaining} /></p>
      <p className="muted small">{total.remaining < 0 ? 'über dem Monatsbudget' : 'verbleiben'} von {formatEuro(total.budget)}</p>
      <WeekGuide label={`Woche ${formatBudgetWeek(date).replace(/\d{4}$/, '')}`} week={week} />
      {data.budgets.length === 0 && <div className="notice" style={{ marginTop: 12 }}><span>Noch keine Budgets festgelegt. <a className="neon" href={href('finanzen', 'variabel')}>Budgets einstellen</a></span></div>}
      <div className="budget-rows">{rows.map((r) => <UsageRow key={r.category} {...r} />)}</div>
      <hr className="divider" />
      <ExpenseForm />
      {recent.length > 0 && (
        <div style={{ marginTop: 18 }}>
          <div className="row between"><h3>Zuletzt erfasst</h3><a className="neon small" href={href('finanzen', 'historie')}>Alle anzeigen</a></div>
          <ExpenseList flat list={recent} />
        </div>
      )}
    </Card>
  );
}
