import { ChevronRight, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { MonthCalendar } from '../../components/MonthCalendar';
import { Card, NumberStepper, Tile } from '../../components/ui';
import { WeekLog } from '../../components/WeekLog';
import type { LogCategory } from '../../data/schema';
import { formatWeekdayDate, monthOf, weekday, type ISODate } from '../../lib/dates';
import { areaNames, countInWeek, countWithPrefix, dayStatus, doneDates, goalFor, logId, streaks } from '../../lib/logs';
import { setGoal } from '../../state/actions';
import { useToday } from '../../state/app';
import { useList, useSettings, useStore } from '../../state/store';
import { LOG_META } from '../labels';
import { DaySheet } from './DaySheet';
import { RestDays, WorkoutTypes } from './Gym';
import { ExerciseLibrary } from './Mobility';
import { Stats } from './Stats';

const days = (n: number) => `${n} ${n === 1 ? 'Tag' : 'Tage'}`;
const GOAL_HINT: Record<LogCategory, string> = {
  gym: 'Trainingseinheiten', hip: 'Tage mit Hüftmobility', neck: 'Tage mit Schulter- und Nackenmobility', sugar: 'Süßigkeitenfreie Tage',
};

export function LogPage({ category }: { category: LogCategory }) {
  const today = useToday();
  const meta = LOG_META[category];
  const logs = useList('logs'), goals = useList('goals');
  const byId = useStore((s) => s.data.logs);
  const types = useStore((s) => s.data.workoutTypes), routines = useStore((s) => s.data.routines);
  const { gymRestWeekdays: rest, autoFrom } = useSettings();
  const [week, setWeek] = useState(today);
  const [month, setMonth] = useState(monthOf(today));
  const [edit, setEdit] = useState<ISODate | null>(null);
  const [limit, setLimit] = useState(10);
  const done = useMemo(() => doneDates(byId, category, today, autoFrom), [byId, category, today, autoFrom]);
  const history = useMemo(() => logs.filter((l) => l.category === category).sort((a, b) => b.date.localeCompare(a.date)), [logs, category]);
  const goal = goalFor(goals, category, today);
  const sugar = category === 'sugar', gym = category === 'gym';
  const todayLog = byId[logId(category, today)];
  const streak = streaks(done, today, todayLog?.status === 'missed');
  const year = today.slice(0, 4);

  return (
    <>
      <div className="page-head">
        <h1>{meta.label}</h1>
        <button type="button" className="btn primary" onClick={() => setEdit(today)}><Plus size={18} />Eintragen</button>
      </div>
      <div className="columns two">
        <div>
          <WeekLog category={category} date={week} onWeek={(d) => setWeek(d > today ? today : d)} />
          <Card title="Wochenziel" meta={<NumberStepper label="Wochenziel" value={goal} min={1} max={7} onChange={(n) => setGoal(category, n, goal)} />}>
            <p className="muted small">{GOAL_HINT[category]} pro Woche. Eine Änderung gilt ab dieser Woche, frühere Wochen behalten ihr Ziel.</p>
          </Card>
          <div className="tiles">
            <Tile label="Diese Woche" value={days(countInWeek(done, today))} />
            <Tile label="Dieser Monat" value={days(countWithPrefix(done, monthOf(today)))} />
            {sugar && <Tile label="Aktuelle Serie" value={days(streak.current)} tone={streak.current ? 'neon' : ''} />}
            {sugar && <Tile label="Längste Serie" value={days(streak.longest)} />}
            <Tile wide={sugar} label={`Jahr ${year}`} value={days(countWithPrefix(done, year))} />
            {!sugar && <Tile label="Insgesamt" value={days(done.size)} />}
          </div>
          <Stats category={category} done={done} />
        </div>
        <div>
          <Card title="Kalender">
            <MonthCalendar month={month} onMonth={setMonth} today={today} onSelect={setEdit}
              mark={(d) => dayStatus(byId, category, d, today, autoFrom)}
              isRest={gym ? (d) => rest.includes(weekday(d)) : undefined}
              describe={(m) => (m === 'done' ? meta.doneLabel : m ? meta.missedLabel : 'nicht erfasst')} />
            <div className="legend">
              <span><i className="done" />{meta.doneLabel}</span>
              {!gym && <span><i className="missed" />{meta.missedLabel}</span>}
              {gym && <span><i className="rest" />Restday</span>}
            </div>
          </Card>
          {gym && <WorkoutTypes history={history} />}
          {gym && <RestDays />}
          {(category === 'hip' || category === 'neck') && <ExerciseLibrary area={category} />}
          <Card title={sugar ? 'Verlauf' : 'Trainingshistorie'}>
            {history.length === 0 && <p className="empty">{sugar ? 'Noch keine eigenen Einträge. Tage ohne X zählen am Tagesende von selbst als süßigkeitenfrei.' : 'Noch keine Einträge. Hake in der Wochenübersicht einen Tag ab.'}</p>}
            <ul className="list">
              {history.slice(0, limit).map((l) => {
                const head = l.status === 'missed' ? meta.missedLabel
                  : areaNames(l, types) || (l.routineId && routines[l.routineId]?.name) || meta.doneLabel;
                return (
                  <li key={l.id}>
                    <button type="button" className="list-main" onClick={() => setEdit(l.date)}>
                      <span className="title">{formatWeekdayDate(l.date)}</span>
                      <small className="clip">{head}{l.note && `, ${l.note}`}</small>
                    </button>
                    <ChevronRight size={18} className="muted" aria-hidden="true" />
                  </li>
                );
              })}
            </ul>
            {history.length > limit && <button type="button" className="btn block small" onClick={() => setLimit(limit + 30)}>Weitere Einträge anzeigen</button>}
          </Card>
        </div>
      </div>
      {edit && <DaySheet category={category} date={edit} onClose={() => setEdit(null)} preset={edit === today && !todayLog ? (sugar ? 'missed' : 'done') : undefined} />}
    </>
  );
}
