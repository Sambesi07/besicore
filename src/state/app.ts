import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { today, type ISODate } from '../lib/dates';

/** Heutiger Tag (Berlin) und auf dem Dashboard gewählter Tag. */
export const useDay = create<{ today: ISODate; selected: ISODate }>(() => ({ today: today(), selected: today() }));
export const useToday = () => useDay((s) => s.today);
export const selectDay = (selected: ISODate) => useDay.setState({ selected });

/** Tages- und damit Wochenwechsel ohne Neustart. Stand die Auswahl auf „heute“, wandert sie mit. */
export function refreshToday() {
  const now = today();
  const s = useDay.getState();
  if (now !== s.today) useDay.setState({ today: now, selected: s.selected === s.today ? now : s.selected });
}

export const ROUTES = ['dashboard', 'gym', 'huefte', 'nacken', 'zucker', 'todo', 'finanzen', 'einstellungen'] as const;
export type Route = (typeof ROUTES)[number];
export const FINANCE_TABS = ['uebersicht', 'ausgaben', 'einnahmen', 'variabel', 'historie', 'kontostand', 'prognose'] as const;
export type FinanceTab = (typeof FINANCE_TABS)[number];

const subscribe = (cb: () => void) => {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
};
const useHash = () => useSyncExternalStore(subscribe, () => window.location.hash);

export function useRoute(): { route: Route; sub: string } {
  const [, a = '', b = ''] = useHash().split('/');
  return { route: (ROUTES as readonly string[]).includes(a) ? (a as Route) : 'dashboard', sub: b };
}
export const href = (route: Route, sub = '') => `#/${route}${sub ? `/${sub}` : ''}`;
