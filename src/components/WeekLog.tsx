import { Check, Minus } from 'lucide-react';
import type { LogCategory } from '../data/schema';
import { LOG_META } from '../features/labels';
import { formatDateLong, weekDays, WEEKDAYS_LONG, WEEKDAYS_SHORT, weekStart, type ISODate } from '../lib/dates';
import { countInWeek, doneDates, goalFor, logId } from '../lib/logs';
import { toggleLog } from '../state/actions';
import { href, useToday } from '../state/app';
import { useList, useStore } from '../state/store';
import { LOG_ICON, LOG_ROUTE } from './icons';
import { Card, WeekStepper } from './ui';

/** Die eine Wochen-Karte für alle vier Logs, auf dem Dashboard wie auf den Unterseiten. */
export function WeekLog({ category, date, onWeek, showMissed }: {
  category: LogCategory; date: ISODate;
  /** Nur Unterseite: Woche wechseln */
  onWeek?: (d: ISODate) => void;
  /** Nur Zucker-Seite: „gegessen“ kenntlich machen */
  showMissed?: boolean;
}) {
  const today = useToday();
  const logs = useList('logs'), goals = useList('goals');
  const byId = useStore((s) => s.data.logs);
  const meta = LOG_META[category];
  const count = countInWeek(doneDates(logs, category), date);
  const goal = goalFor(goals, category, date);
  return (
    <Card
      icon={LOG_ICON[category]} title={onWeek ? 'Wochenübersicht' : meta.label} href={onWeek ? undefined : href(LOG_ROUTE[category])}
      meta={<span className={`card-meta ${count >= goal ? 'reached' : ''}`} aria-live="polite"><b>{count} / {goal}</b> {meta.unit}</span>}
    >
      {onWeek && <div style={{ margin: '-6px 0 12px' }}><WeekStepper value={date} onChange={onWeek} max={weekStart(today)} /></div>}
      <div className="week">
        {weekDays(date).map((d, i) => {
          const status = byId[logId(category, d)]?.status;
          const missed = showMissed && status === 'missed';
          return (
            <button key={d} type="button" className={`day ${d === today ? 'today' : ''} ${missed ? 'missed' : ''}`} disabled={d > today}
              aria-pressed={status === 'done'} aria-label={`${meta.label}, ${WEEKDAYS_LONG[i]}, ${formatDateLong(d)}${missed ? ', Süßigkeiten gegessen' : ''}`}
              onClick={() => toggleLog(category, d)}>
              <span>{WEEKDAYS_SHORT[i]}</span>
              <span className="dot">{missed ? <Minus size={18} strokeWidth={3} /> : <Check size={20} strokeWidth={3} />}</span>
            </button>
          );
        })}
      </div>
    </Card>
  );
}
