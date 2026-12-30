import { LOG_CATEGORIES, type Data } from '../data/schema';
import { LOG_META } from '../features/labels';
import { addDays, berlinToInstant, today, weekday } from './dates';
import { logId } from './logs';
import { tasksOn } from './tasks';

export interface PlannedReminder { key: string; at: string; title: string; body: string }

/** iOS verwaltet höchstens 64 geplante Mitteilungen je App. */
const MAX = 60;
const HORIZON_DAYS = 14;

/** Alle Erinnerungen ab `now`. Bereits Erledigtes und geplante Ruhetage werden ausgelassen. */
export function planReminders(data: Data, now: Date): PlannedReminder[] {
  const { reminders, gymRestWeekdays } = data.settings.settings;
  const rules = Object.values(data.taskRules);
  const from = now.toISOString();
  const start = today(now);
  const out: PlannedReminder[] = [];
  const add = (r: PlannedReminder) => { if (r.at > from) out.push(r); };

  for (let i = 0; i < HORIZON_DAYS; i++) {
    const date = addDays(start, i);
    for (const c of LOG_CATEGORIES) {
      const r = reminders[c];
      if (!r.on || data.logs[logId(c, date)]) continue;
      if (c === 'gym' && gymRestWeekdays.includes(weekday(date))) continue;
      add({
        key: `${c}:${date}`, at: berlinToInstant(date, r.time), title: LOG_META[c].label,
        body: c === 'sugar' ? 'Süßigkeiten gegessen? Dann setze das X. Sonst zählt der Tag als süßigkeitenfrei.' : 'Heute noch nicht abgehakt.',
      });
    }
    const open = tasksOn(data.tasks, rules, date).filter((t) => !t.done);
    if (reminders.taskOverview.on && open.length) {
      add({
        key: `overview:${date}`, at: berlinToInstant(date, reminders.taskOverview.time), title: 'Aufgaben für heute',
        body: open.length === 1 ? open[0].title : `${open.length} offene Aufgaben`,
      });
    }
    if (reminders.tasks.on) {
      for (const t of open) {
        if (!t.time) continue;
        const at = new Date(Date.parse(berlinToInstant(date, t.time)) - reminders.tasks.minutesBefore * 60_000).toISOString();
        add({ key: `task:${t.id}:${at}`, at, title: t.title, body: `Fällig um ${t.time} Uhr` });
      }
    }
  }
  return out.sort((a, b) => a.at.localeCompare(b.at)).slice(0, MAX);
}
