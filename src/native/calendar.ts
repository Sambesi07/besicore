/** Lesender Zugriff auf den iPhone-Kalender über das eigene EventKit-Plugin (plugins/besicore-calendar). */
import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { useCallback, useEffect, useState } from 'react';
import { addDays, berlinToInstant, type ISODate } from '../lib/dates';
import { isIOS } from './platform';

export type CalendarPermission = 'granted' | 'denied' | 'prompt' | 'unsupported';
export interface DeviceCalendar { id: string; title: string; source: string; color: string }
export interface CalendarEvent {
  id: string; title: string; start: string; end: string; allDay: boolean;
  calendarId: string; calendarTitle: string; color: string;
}

interface BesiCalendarPlugin {
  getPermission(): Promise<{ status: Exclude<CalendarPermission, 'unsupported'> }>;
  askPermission(): Promise<{ status: Exclude<CalendarPermission, 'unsupported'> }>;
  listCalendars(): Promise<{ calendars: DeviceCalendar[] }>;
  listEvents(o: { start: string; end: string; calendarIds?: string[] }): Promise<{ events: CalendarEvent[] }>;
  openSettings(): Promise<void>;
  addListener(event: 'calendarChanged', cb: () => void): Promise<PluginListenerHandle>;
}
const plugin = registerPlugin<BesiCalendarPlugin>('BesiCalendar');

export const openCalendarSettings = () => plugin.openSettings();

export const sortEvents = (events: CalendarEvent[]) =>
  [...events].sort((a, b) =>
    Number(b.allDay) - Number(a.allDay) || a.start.localeCompare(b.start) || a.end.localeCompare(b.end) || a.title.localeCompare(b.title, 'de'));

/** Berechtigung samt Auslösern für ein erneutes Laden (App im Vordergrund, Kalender geändert). */
export function useCalendarAccess() {
  const [permission, setPermission] = useState<CalendarPermission | 'loading'>(isIOS() ? 'loading' : 'unsupported');
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!isIOS()) return;
    let handle: PluginListenerHandle | undefined;
    let gone = false;
    const refresh = () => {
      if (document.visibilityState !== 'visible') return;
      void plugin.getPermission().then(({ status }) => { setPermission(status); setVersion((v) => v + 1); });
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    void plugin.addListener('calendarChanged', refresh).then((h) => (gone ? void h.remove() : (handle = h)));
    return () => { gone = true; document.removeEventListener('visibilitychange', refresh); void handle?.remove(); };
  }, []);
  const ask = useCallback(async () => {
    setPermission((await plugin.askPermission()).status);
    setVersion((v) => v + 1);
  }, []);
  return { permission, ask, version };
}

export function useEvents(date: ISODate, selectedIds: string[] | null, enabled: boolean, version: number) {
  const [state, setState] = useState<{ events: CalendarEvent[]; error: boolean; loaded: boolean }>({ events: [], error: false, loaded: false });
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    plugin
      .listEvents({ start: berlinToInstant(date), end: berlinToInstant(addDays(date, 1)), calendarIds: selectedIds ?? undefined })
      .then(({ events }) => active && setState({ events: sortEvents(events), error: false, loaded: true }))
      .catch(() => active && setState({ events: [], error: true, loaded: true }));
    return () => { active = false; };
  }, [date, selectedIds, enabled, version]);
  return state;
}

export function useCalendars(enabled: boolean, version: number) {
  const [calendars, setCalendars] = useState<DeviceCalendar[]>([]);
  useEffect(() => {
    if (enabled) void plugin.listCalendars().then((r) => setCalendars(r.calendars)).catch(() => setCalendars([]));
  }, [enabled, version]);
  return calendars;
}
