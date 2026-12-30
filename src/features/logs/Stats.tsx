import { useState } from 'react';
import { Bar, Card, Segmented } from '../../components/ui';
import type { LogCategory } from '../../data/schema';
import { addDays, addMonths, daysInMonth, formatMonth, formatWeekRange, isoWeek, monthOf, weekStart, type ISODate } from '../../lib/dates';
import { countInWeek, countWithPrefix, goalFor } from '../../lib/logs';
import { useToday } from '../../state/app';
import { useList } from '../../state/store';

export function Stats({ category, done }: { category: LogCategory; done: Set<ISODate> }) {
  const today = useToday();
  const goals = useList('goals');
  const [mode, setMode] = useState<'week' | 'month'>('week');
  const rows = mode === 'week'
    ? Array.from({ length: 8 }, (_, i) => {
        const d = addDays(weekStart(today), -7 * i);
        return { key: d, label: `KW ${isoWeek(d).week}`, sub: formatWeekRange(d), count: countInWeek(done, d), total: goalFor(goals, category, d) };
      })
    : Array.from({ length: 12 }, (_, i) => {
        const m = addMonths(monthOf(today), -i);
        return { key: m, label: formatMonth(m), sub: '', count: countWithPrefix(done, m), total: daysInMonth(m) };
      });
  return (
    <Card title="Statistik">
      <Segmented label="Zeitraum" value={mode} onChange={setMode} options={[{ value: 'week', label: 'Wochen' }, { value: 'month', label: 'Monate' }]} />
      <ul className="stack" style={{ marginTop: 14 }}>
        {rows.map((r) => (
          <li key={r.key} className="budget-row">
            <div className="row between">
              <span><b>{r.label}</b> <span className="muted small">{r.sub}</span></span>
              <span className={`num ${mode === 'week' && r.count >= r.total ? 'neon' : ''}`}>{r.count} / {r.total}{mode === 'month' ? ' Tage' : ''}</span>
            </div>
            <Bar label={r.label} used={Math.min(r.count, r.total)} total={r.total} />
          </li>
        ))}
      </ul>
    </Card>
  );
}
