import { CalendarDays, CalendarX2, Smartphone } from 'lucide-react';
import { Card } from '../../components/ui';
import { berlinParts, formatDateShort, type ISODate } from '../../lib/dates';
import { openCalendarSettings, useCalendarAccess, useEvents, type CalendarEvent } from '../../native/calendar';
import { useToday } from '../../state/app';
import { useSettings } from '../../state/store';

/** Uhrzeit, bei mehrtägigen Terminen mit Datum. */
const clock = (at: string, day: ISODate) => {
  const p = berlinParts(at);
  return p.date === day ? p.time : `${formatDateShort(p.date)} ${p.time}`;
};

export function CalendarCard({ date }: { date: ISODate }) {
  const today = useToday();
  const { calendar } = useSettings();
  const { permission, ask, version } = useCalendarAccess();
  const { events, error, loaded } = useEvents(date, calendar.selectedIds, permission === 'granted', version);
  return (
    <Card icon={CalendarDays} title={date === today ? 'Heutige Kalendertermine' : 'Kalendertermine'}
      meta={permission === 'granted' && events.length > 0 ? <span className="card-meta"><b>{events.length}</b> {events.length === 1 ? 'Termin' : 'Termine'}</span> : undefined}>
      {permission === 'unsupported' && (
        <div className="notice"><Smartphone size={18} aria-hidden="true" />
          <span><b>Im Browser nicht verfügbar.</b> Deine iPhone-Termine erscheinen hier in der iPhone-App von BesiCore.</span>
        </div>
      )}
      {permission === 'prompt' && (
        <div className="stack">
          <p className="muted">Erlaube den Zugriff, um deine Termine hier zu sehen. BesiCore liest sie nur und ändert nichts.</p>
          <button type="button" className="btn primary" onClick={() => void ask()}>Kalenderzugriff erlauben</button>
        </div>
      )}
      {permission === 'denied' && (
        <div className="stack">
          <div className="notice"><CalendarX2 size={18} aria-hidden="true" />
            <span><b>Kein Kalenderzugriff.</b> Aktiviere in den iPhone-Einstellungen unter BesiCore, Kalender den vollen Zugriff.</span>
          </div>
          <button type="button" className="btn" onClick={() => void openCalendarSettings()}>iPhone-Einstellungen öffnen</button>
        </div>
      )}
      {permission === 'granted' && error && <div className="notice warn"><CalendarX2 size={18} /><span>Die Termine konnten nicht geladen werden. Öffne die App erneut, um es noch einmal zu versuchen.</span></div>}
      {permission === 'granted' && !error && loaded && !events.length && (
        <p className="empty">{date === today ? 'Keine Termine für heute' : 'Keine Termine an diesem Tag'}</p>
      )}
      {permission === 'granted' && events.map((e: CalendarEvent) => (
        <div className="event" key={`${e.id}${e.start}`}>
          <time>{e.allDay ? 'Ganztägig' : <>{clock(e.start, date)}<small>{clock(e.end, date)}</small></>}</time>
          <i style={{ background: e.color }} />
          <div><p className="break">{e.title}</p>{calendar.showCalendarName && <span className="muted small">{e.calendarTitle}</span>}</div>
        </div>
      ))}
    </Card>
  );
}
