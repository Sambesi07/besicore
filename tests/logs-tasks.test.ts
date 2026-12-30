import { describe, expect, it } from 'vitest';
import type { Goal, Log, LogCategory, Task, TaskRule } from '../src/data/schema';
import { autoDates, countInWeek, countWithPrefix, dayStatus, doneDates, goalFor, streaks } from '../src/lib/logs';
import { occurrenceTask, overdueTasks, ruleOccursOn, tasksOn, transferable } from '../src/lib/tasks';

const T = '2027-01-01T00:00:00.000Z';
const goal = (weekStart: string, target: number): Goal => ({ id: weekStart, updatedAt: T, category: 'gym', weekStart, target });
const rule = (o: Partial<TaskRule>): TaskRule => ({
  id: 'r', updatedAt: T, title: 'Müll', time: null, priority: 'normal', note: '', freq: 'daily', weekdays: [], dayOfMonth: 1,
  startDate: '2027-01-01', endDate: null, createdAt: T, ...o,
});

describe('Wochen-Logs', () => {
  const done = new Set(['2026-12-28', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-04']);
  it('zählt Wochen, Monate und Jahre', () => {
    expect(countInWeek(done, '2027-01-01')).toBe(4);
    expect(countInWeek(done, '2027-01-04')).toBe(1);
    expect(countWithPrefix(done, '2027-01')).toBe(3);
    expect(countWithPrefix(done, '2026')).toBe(2);
  });
  it('berechnet Serien', () => {
    expect(streaks(done, '2027-01-02')).toEqual({ current: 3, longest: 3 });
    expect(streaks(done, '2027-01-03')).toEqual({ current: 3, longest: 3 });
    expect(streaks(done, '2027-01-03', true).current).toBe(0);
    expect(streaks(done, '2027-01-06').current).toBe(0);
    expect(streaks(new Set(), '2027-01-06')).toEqual({ current: 0, longest: 0 });
  });
  it('behält das damalige Ziel vergangener Wochen', () => {
    const goals = [goal('2027-01-04', 5), goal('2026-12-28', 3)];
    expect(goalFor(goals, 'gym', '2027-01-03')).toBe(3);
    expect(goalFor(goals, 'gym', '2027-01-12')).toBe(5);
    expect(goalFor(goals, 'gym', '2026-01-12')).toBe(3);
    expect(goalFor([], 'gym', '2026-01-12')).toBe(4);
  });
});

describe('Automatische Tageswertung', () => {
  const log = (category: LogCategory, date: string, status: Log['status']): Record<string, Log> =>
    ({ [`${category}:${date}`]: { id: `${category}:${date}`, updatedAt: T, category, date, status, workoutTypeIds: [], routineId: null, note: '' } });
  const from = '2026-12-30', now = '2027-01-02';
  it('wertet vergangene Tage ohne Eintrag je Bereich', () => {
    const at = (c: LogCategory) => dayStatus({}, c, '2027-01-01', now, from);
    expect([at('hip'), at('neck'), at('gym'), at('sugar')]).toEqual(['missed', 'missed', 'rest', 'done']);
  });
  it('lässt heute, die Zukunft und Tage vor der ersten Nutzung offen', () => {
    for (const d of ['2026-12-29', now, '2027-01-03']) expect(dayStatus({}, 'sugar', d, now, from)).toBeUndefined();
    expect(dayStatus({}, 'sugar', '2027-01-01', now, undefined)).toBeUndefined();
  });
  it('gibt eigenen Einträgen Vorrang', () => {
    expect(dayStatus(log('sugar', '2027-01-01', 'missed'), 'sugar', '2027-01-01', now, from)).toBe('missed');
    expect(dayStatus(log('hip', '2027-01-01', 'done'), 'hip', '2027-01-01', now, from)).toBe('done');
    expect(dayStatus(log('sugar', now, 'missed'), 'sugar', now, now, from)).toBe('missed');
  });
  it('zählt automatische Haken nur beim Zucker', () => {
    const logs = { ...log('sugar', '2026-12-31', 'missed'), ...log('hip', '2026-12-31', 'done') };
    expect([...doneDates(logs, 'sugar', now, from)]).toEqual(['2026-12-30', '2027-01-01']);
    expect([...doneDates(logs, 'hip', now, from)]).toEqual(['2026-12-31']);
    expect(autoDates(logs, 'hip', now, from)).toEqual(['2026-12-30', '2027-01-01']);
    expect(streaks(doneDates(logs, 'sugar', now, from), now)).toEqual({ current: 1, longest: 1 });
  });
});

describe('Aufgaben', () => {
  it('erkennt Wiederholungen', () => {
    expect(ruleOccursOn(rule({ freq: 'weekly', weekdays: [0, 3] }), '2027-01-04')).toBe(true);
    expect(ruleOccursOn(rule({ freq: 'weekly', weekdays: [0, 3] }), '2027-01-05')).toBe(false);
    expect(ruleOccursOn(rule({ freq: 'monthly', dayOfMonth: 31 }), '2027-02-28')).toBe(true);
    expect(ruleOccursOn(rule({ freq: 'monthly', dayOfMonth: 31 }), '2027-01-30')).toBe(false);
    expect(ruleOccursOn(rule({ endDate: '2027-01-05' }), '2027-01-06')).toBe(false);
    expect(ruleOccursOn(rule({}), '2026-12-31')).toBe(false);
  });
  it('zeigt gelöschte und verschobene Termine nicht doppelt', () => {
    const r = rule({});
    const skipped: Task = { ...occurrenceTask(r, '2027-01-02'), skipped: true };
    const moved: Task = { ...occurrenceTask(r, '2027-01-03'), date: '2027-01-04' };
    const tasks = { [skipped.id]: skipped, [moved.id]: moved };
    expect(tasksOn(tasks, [r], '2027-01-02')).toHaveLength(0);
    expect(tasksOn(tasks, [r], '2027-01-03')).toHaveLength(0);
    expect(tasksOn(tasks, [r], '2027-01-04')).toHaveLength(2);
  });
  it('überträgt tägliche Wiederholungen nicht doppelt', () => {
    const daily = rule({});
    const weekly = rule({ id: 'w', freq: 'weekly', weekdays: [0] });
    const list = tasksOn({}, [daily, weekly], '2027-01-04');
    expect(transferable(list, [daily, weekly], '2027-01-05').map((t) => t.ruleId)).toEqual(['w']);
  });
  it('listet überfällige Aufgaben', () => {
    const t: Task = { ...occurrenceTask(rule({}), '2027-01-02'), id: 'x', ruleId: null, occurrence: null };
    expect(overdueTasks({ x: t }, [], '2027-01-03')).toHaveLength(1);
    expect(overdueTasks({ x: { ...t, done: true } }, [], '2027-01-03')).toHaveLength(0);
    expect(overdueTasks({ x: t }, [], '2027-01-02')).toHaveLength(0);
  });
});
