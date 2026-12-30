import {
  CalendarDays, CandyOff, Dumbbell, Fuel, LayoutDashboard, ListTodo, Settings, ShoppingBag, Utensils, Wallet, type LucideProps,
} from 'lucide-react';
import type { ComponentType } from 'react';
import type { DashboardCard, ExpenseCategory, LogCategory } from '../data/schema';
import type { Route } from '../state/app';

type Icon = ComponentType<LucideProps>;

const line = (props: LucideProps) => {
  const { size = 24, ...rest } = props;
  return {
    width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true, ...rest,
  };
};

/** Becken mit beiden Hüftgelenken */
export const HipIcon: Icon = (props) => (
  <svg {...line(props)}>
    <path d="M8 3c0 3.5-3.5 5-3.5 9 0 3 1.7 4.5 1.7 9" />
    <path d="M16 3c0 3.5 3.5 5 3.5 9 0 3-1.7 4.5-1.7 9" />
    <path d="M12 16.5V21" />
    <circle cx="9" cy="12" r="1.5" />
    <circle cx="15" cy="12" r="1.5" />
  </svg>
);

/** Kopf, Nacken und Schulterlinie */
export const NeckIcon: Icon = (props) => (
  <svg {...line(props)}>
    <circle cx="12" cy="6" r="3.5" />
    <path d="M10 9.5v2.3c0 1.5-6.5 1.6-7.5 7.2" />
    <path d="M14 9.5v2.3c0 1.5 6.5 1.6 7.5 7.2" />
    <path d="M7.5 17v4M16.5 17v4" />
  </svg>
);

export const LOG_ICON: Record<LogCategory, Icon> = { gym: Dumbbell, hip: HipIcon, neck: NeckIcon, sugar: CandyOff };
export const EXPENSE_ICON: Record<ExpenseCategory, Icon> = { fuel: Fuel, food: Utensils, lifestyle: ShoppingBag };

export const NAV: { route: Route; label: string; short?: string; icon: Icon }[] = [
  { route: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { route: 'gym', label: 'Gym Workout', short: 'Gym', icon: Dumbbell },
  { route: 'huefte', label: 'Hüftmobility', icon: HipIcon },
  { route: 'nacken', label: 'Schulter & Nacken Mobility', icon: NeckIcon },
  { route: 'zucker', label: 'Zucker Log', icon: CandyOff },
  { route: 'todo', label: 'To-do-Liste', short: 'To-dos', icon: ListTodo },
  { route: 'finanzen', label: 'Finanzen', icon: Wallet },
  { route: 'einstellungen', label: 'Einstellungen', icon: Settings },
];

export const LOG_ROUTE: Record<LogCategory, Route> = { gym: 'gym', hip: 'huefte', neck: 'nacken', sugar: 'zucker' };
export const CARD_META: Record<DashboardCard, { label: string; icon: Icon }> = {
  gym: { label: 'Gym Workout', icon: Dumbbell },
  hip: { label: 'Hüftmobility', icon: HipIcon },
  neck: { label: 'Schulter & Nacken Mobility', icon: NeckIcon },
  sugar: { label: 'Zucker Log', icon: CandyOff },
  tasks: { label: 'To-do-Liste', icon: ListTodo },
  budget: { label: 'Wochenbudget', icon: Wallet },
  calendar: { label: 'Kalendertermine', icon: CalendarDays },
};

/** Sechseck mit stilisiertem B */
export const LogoMark = () => (
  <svg viewBox="0 0 56 60" fill="none" aria-hidden="true">
    <path d="M28 3 51 16.5v27L28 57 5 43.5v-27Z" stroke="#C6F432" strokeWidth="4.5" strokeLinejoin="round" />
    <path d="M21 18v24M21 18h9.5a5.7 5.7 0 0 1 0 11.5H21M27 29.5h5a6.2 6.2 0 0 1 0 12.5H21" stroke="#F5F5F5" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
export const Logo = () => (
  <span className="logo" role="img" aria-label="BesiCore">
    <LogoMark />
    <span aria-hidden="true">BESI<span>CORE</span></span>
  </span>
);
