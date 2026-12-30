import { formatDateLong, monthDays, monthOf, WEEKDAYS_SHORT, weekday, type ISODate, type MonthKey } from '../lib/dates';
import type { DayStatus } from '../lib/logs';
import { MonthStepper } from './ui';

export type DayMark = DayStatus | undefined;

export function MonthCalendar({ month, onMonth, today, mark, isRest, onSelect, describe }: {
  month: MonthKey; onMonth: (m: MonthKey) => void; today: ISODate;
  mark: (d: ISODate) => DayMark; isRest?: (d: ISODate) => boolean; onSelect: (d: ISODate) => void; describe: (m: DayMark) => string;
}) {
  const days = monthDays(month);
  return (
    <>
      <MonthStepper value={month} onChange={onMonth} max={monthOf(today)} />
      <div className="month" style={{ marginTop: 8 }}>
        {WEEKDAYS_SHORT.map((d) => <span key={d} className="dow" aria-hidden="true">{d}</span>)}
        {days.map((d, i) => {
          const m = mark(d);
          return (
            <button key={d} type="button" disabled={d > today} style={i === 0 ? { gridColumnStart: weekday(d) + 1 } : undefined}
              className={`cell ${m ?? ''} ${d === today ? 'today' : ''} ${isRest?.(d) ? 'rest' : ''}`}
              aria-label={`${formatDateLong(d)}, ${describe(m)}`} onClick={() => onSelect(d)}>
              {+d.slice(8)}
            </button>
          );
        })}
      </div>
    </>
  );
}
