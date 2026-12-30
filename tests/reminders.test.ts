import { describe, expect, it } from 'vitest';
import { initialData } from '../src/data/seed';
import { planReminders } from '../src/lib/reminders';
import { sortEvents } from '../src/native/calendar';

const now = new Date('2027-01-04T09:00:00Z'); // Montag, 10:00 Uhr
const T = now.toISOString();
const base = () => initialData('2027-01-04', null);

describe('Erinnerungen', () => {
  it('sind ohne Aktivierung leer', () => expect(planReminders(base(), now)).toEqual([]));
  it('lassen erledigte Tage, Ruhetage und vergangene Zeiten aus', () => {
    const d = base();
    const s = d.settings.settings;
    s.reminders.gym = { on: true, time: '18:00' };
    s.gymRestWeekdays = [1];
    d.logs['gym:2027-01-04'] = { id: 'gym:2027-01-04', updatedAt: T, category: 'gym', date: '2027-01-04', status: 'done', workoutTypeId: null, routineId: null, note: '' };
    const list = planReminders(d, now);
    expect(list[0]).toMatchObject({ key: 'gym:2027-01-06', at: '2027-01-06T17:00:00.000Z' });
    expect(list.some((r) => r.key === 'gym:2027-01-12')).toBe(false);
    s.reminders.gym.time = '09:00';
    d.logs = {};
    expect(planReminders(d, now)[0].key).toBe('gym:2027-01-06');
  });
  it('planen Aufgaben mit Vorlauf und bleiben unter dem iOS-Limit', () => {
    const d = base();
    d.settings.settings.reminders.tasks = { on: true, minutesBefore: 15 };
    for (const c of ['gym', 'hip', 'neck', 'sugar', 'taskOverview'] as const) d.settings.settings.reminders[c] = { on: true, time: '20:00' };
    d.taskRules.r = { id: 'r', updatedAt: T, title: 'Tabletten', time: '12:00', priority: 'normal', note: '', freq: 'daily', weekdays: [], dayOfMonth: 1, startDate: '2027-01-01', endDate: null, createdAt: T };
    const list = planReminders(d, now);
    expect(list[0]).toMatchObject({ at: '2027-01-04T10:45:00.000Z', title: 'Tabletten', body: 'Fällig um 12:00 Uhr' });
    expect(list).toHaveLength(60);
  });
});

describe('Kalendertermine', () => {
  it('stehen ganztägig zuerst, dann nach Uhrzeit', () => {
    const e = (id: string, start: string, allDay = false) => ({ id, title: id, start, end: start, allDay, calendarId: '', calendarTitle: '', color: '' });
    expect(sortEvents([e('b', '2027-01-04T12:00'), e('a', '2027-01-04T08:00'), e('c', '2027-01-04T00:00', true)]).map((x) => x.id)).toEqual(['c', 'a', 'b']);
  });
});
