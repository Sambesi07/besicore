import { ArrowRight, Pencil, Plus, Repeat } from 'lucide-react';
import { useState } from 'react';
import { Card, DateInput, Segmented, WeekStepper } from '../../components/ui';
import type { TaskRule } from '../../data/schema';
import { addDays, formatDate, formatInstant, formatWeekdayDate, relativeDay, weekDays, WEEKDAYS_SHORT, type ISODate } from '../../lib/dates';
import { overdueTasks, tasksOn, transferable } from '../../lib/tasks';
import { moveTasks, toggleTask } from '../../state/actions';
import { useToday } from '../../state/app';
import { useList, useStore } from '../../state/store';
import { QuickAdd, TaskList } from './TaskList';
import { TaskSheet } from './TaskSheet';

const describe = (r: TaskRule) =>
  (r.freq === 'daily' ? 'Täglich' : r.freq === 'weekly' ? r.weekdays.map((d) => WEEKDAYS_SHORT[d]).join(', ') : `Monatlich am ${r.dayOfMonth}.`)
  + (r.time ? `, ${r.time} Uhr` : '') + (r.endDate ? `, bis ${formatDate(r.endDate)}` : '');

export function TasksPage() {
  const today = useToday();
  const map = useStore((s) => s.data.tasks);
  const rules = useList('taskRules');
  const [view, setView] = useState<'day' | 'week' | 'history'>('day');
  const [date, setDate] = useState<ISODate>(today);
  const [adding, setAdding] = useState(false);
  const [editRule, setEditRule] = useState<TaskRule | null>(null);
  const [limit, setLimit] = useState(30);
  const dayTasks = tasksOn(map, rules, date);
  const next = addDays(date, 1);
  const carry = transferable(dayTasks, rules, next);
  const overdue = overdueTasks(map, rules, today);
  const activeRules = rules.filter((r) => !r.endDate || r.endDate >= today).sort((a, b) => a.title.localeCompare(b.title, 'de'));
  const history = Object.values(map).filter((t) => t.done && !t.skipped).sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? ''));

  return (
    <>
      <div className="page-head">
        <h1>To-do-Liste</h1>
        <button type="button" className="btn primary" onClick={() => setAdding(true)}><Plus size={18} />Aufgabe anlegen</button>
      </div>
      <div style={{ marginBottom: 14, maxWidth: 460 }}>
        <Segmented label="Ansicht" value={view} onChange={setView} options={[{ value: 'day', label: 'Tag' }, { value: 'week', label: 'Woche' }, { value: 'history', label: 'Erledigt' }]} />
      </div>
      {view === 'history' ? (
        <Card title="Erledigte Aufgaben" meta={<span className="card-meta"><b>{history.length}</b></span>}>
          {!history.length && <p className="empty">Hier erscheinen Aufgaben, sobald du sie abhakst.</p>}
          <ul className="list">
            {history.slice(0, limit).map((t) => (
              <li key={t.id}>
                <span className="list-main"><span className="break">{t.title}</span><small>Erledigt am {t.doneAt && formatInstant(t.doneAt)}</small></span>
                <button type="button" className="btn small" onClick={() => toggleTask(t)}>Wieder öffnen</button>
              </li>
            ))}
          </ul>
          {history.length > limit && <button type="button" className="btn block small" onClick={() => setLimit(limit + 50)}>Weitere anzeigen</button>}
        </Card>
      ) : (
        <div className="columns two">
          <div>
            {overdue.length > 0 && (
              <Card title="Überfällig" meta={<span className="card-meta"><b>{overdue.length}</b></span>}>
                <TaskList tasks={overdue} />
                <button type="button" className="btn block" onClick={() => moveTasks(overdue, today)}><ArrowRight size={17} />Alle auf heute übertragen</button>
              </Card>
            )}
            {view === 'day' && (
              <Card title={relativeDay(date, today)} meta={<DateInput compact label="Tag wählen" value={date} onChange={setDate} />}>
                <TaskList tasks={dayTasks} empty="Keine Aufgaben an diesem Tag." />
                <QuickAdd date={date} />
                {carry.length > 0 && (
                  <button type="button" className="btn block" style={{ marginTop: 10 }} onClick={() => moveTasks(carry, next)}>
                    <ArrowRight size={17} />Unerledigte auf {next === today ? 'heute' : formatWeekdayDate(next)} übertragen
                  </button>
                )}
              </Card>
            )}
            {view === 'week' && (
              <Card title="Woche">
                <WeekStepper value={date} onChange={setDate} />
                {weekDays(date).map((d) => {
                  const list = tasksOn(map, rules, d);
                  return (
                    <section key={d} style={{ marginTop: 14 }}>
                      <div className="row between">
                        <h3 className={d === today ? 'neon' : ''}>{formatWeekdayDate(d)}</h3>
                        <button type="button" className="btn small" onClick={() => { setDate(d); setView('day'); }}>{list.length ? `${list.filter((t) => t.done).length} / ${list.length} erledigt` : 'Planen'}</button>
                      </div>
                      <TaskList tasks={list} />
                    </section>
                  );
                })}
              </Card>
            )}
          </div>
          <div>
            <Card title="Wiederkehrende Aufgaben" icon={Repeat}>
              {!activeRules.length && <p className="empty">Wähle beim Anlegen einer Aufgabe eine Wiederholung, dann erscheint sie hier.</p>}
              <ul className="list">
                {activeRules.map((r) => (
                  <li key={r.id}>
                    <span className="list-main"><span className="break">{r.title}</span><small>{describe(r)}</small></span>
                    <button type="button" className="icon-btn" aria-label={`${r.title} bearbeiten`} onClick={() => setEditRule(r)}><Pencil size={17} /></button>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </div>
      )}
      {adding && <TaskSheet date={date} onClose={() => setAdding(false)} />}
      {editRule && <TaskSheet rule={editRule} onClose={() => setEditRule(null)} />}
    </>
  );
}
