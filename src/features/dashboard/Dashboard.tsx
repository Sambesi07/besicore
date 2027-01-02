import { ArrowRight, ChevronLeft, ChevronRight, ListTodo } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { Card, DateInput } from '../../components/ui';
import { WeekLog } from '../../components/WeekLog';
import type { DashboardCard } from '../../data/schema';
import { addDays, formatDateLong, WEEKDAYS_LONG, weekday, type ISODate } from '../../lib/dates';
import { overdueTasks, tasksOn } from '../../lib/tasks';
import { moveTasks } from '../../state/actions';
import { href, selectDay, useDay } from '../../state/app';
import { useList, useSettings, useStore } from '../../state/store';
import { BalanceReminder } from '../finance/BalanceReminder';
import { BudgetCard } from '../finance/BudgetCard';
import { ShoppingCard } from './ShoppingCard';
import { QuickAdd, TaskList } from '../tasks/TaskList';

const wide = window.matchMedia('(min-width: 720px)');
const useWide = () => useSyncExternalStore((cb) => { wide.addEventListener('change', cb); return () => wide.removeEventListener('change', cb); }, () => wide.matches);

/** Ungefähre Kartenhöhen, um zwei Spalten in der gewählten Reihenfolge gleichmäßig zu füllen */
const WEIGHT: Record<DashboardCard, number> = { gym: 2, hip: 2, neck: 2, sugar: 2, tasks: 3, budget: 7, shopping: 3 };

function TasksCard({ date }: { date: ISODate }) {
  const today = useDay((s) => s.today);
  const map = useStore((s) => s.data.tasks);
  const rules = useList('taskRules');
  const tasks = tasksOn(map, rules, date);
  const overdue = date === today ? overdueTasks(map, rules, today) : [];
  return (
    <Card icon={ListTodo} title="To-do-Liste" href={href('todo')}
      meta={<span className="card-meta"><b>{tasks.filter((t) => t.done).length} / {tasks.length}</b> erledigt</span>}>
      <TaskList tasks={tasks} empty={date === today ? 'Heute steht nichts an.' : 'Keine Aufgaben an diesem Tag.'} />
      <QuickAdd date={date} />
      {overdue.length > 0 && (
        <button type="button" className="btn block small" style={{ marginTop: 10 }} onClick={() => moveTasks(overdue, today)}>
          <ArrowRight size={16} />{overdue.length} überfällige {overdue.length === 1 ? 'Aufgabe' : 'Aufgaben'} auf heute übertragen
        </button>
      )}
    </Card>
  );
}

function render(card: DashboardCard, date: ISODate) {
  if (card === 'tasks') return <TasksCard key={card} date={date} />;
  if (card === 'shopping') return <ShoppingCard key={card} />;
  if (card === 'budget') return <BudgetCard key={card} date={date} />;
  return <WeekLog key={card} category={card} date={date} />;
}

export function Dashboard() {
  const { today, selected } = useDay();
  const { userName, dashboardOrder } = useSettings();
  const columns: DashboardCard[][] = useWide() ? [[], []] : [[]];
  const heights = columns.map(() => 0);
  for (const card of dashboardOrder) {
    const i = heights.indexOf(Math.min(...heights));
    columns[i].push(card);
    heights[i] += WEIGHT[card];
  }
  return (
    <>
      <div className="page-head date-head">
        <div className="grow">
          <h1 className="break">Hallo{userName ? `, ${userName}` : ''}!</h1>
          <p>{WEEKDAYS_LONG[weekday(selected)]}, {formatDateLong(selected)}{selected !== today && <button type="button" onClick={() => selectDay(today)}>Heute</button>}</p>
        </div>
        <div className="row" style={{ gap: 4 }}>
          <button type="button" className="icon-btn" aria-label="Vorheriger Tag" onClick={() => selectDay(addDays(selected, -1))}><ChevronLeft size={20} /></button>
          <DateInput compact label="Datum wählen" value={selected} onChange={selectDay} />
          <button type="button" className="icon-btn" aria-label="Nächster Tag" onClick={() => selectDay(addDays(selected, 1))}><ChevronRight size={20} /></button>
        </div>
      </div>
      <BalanceReminder />
      <div className="columns two">{columns.map((cards, i) => <div key={i}>{cards.map((c) => render(c, selected))}</div>)}</div>
    </>
  );
}
