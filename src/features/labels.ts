import type { ExpenseCategory, LogCategory } from '../data/schema';

export const LOG_META: Record<LogCategory, { label: string; unit: string; doneLabel: string; missedLabel: string }> = {
  gym: { label: 'Gym Workout', unit: 'Einheiten', doneLabel: 'Trainiert', missedLabel: 'Restday' },
  hip: { label: 'Hüftmobility', unit: 'Tage', doneLabel: 'Erledigt', missedLabel: 'Nicht gemacht' },
  neck: { label: 'Schulter & Nacken Mobility', unit: 'Tage', doneLabel: 'Erledigt', missedLabel: 'Nicht gemacht' },
  sugar: { label: 'Zucker Log', unit: 'Tage', doneLabel: 'Süßigkeitenfrei', missedLabel: 'Süßigkeiten gegessen' },
};

export const CATEGORY_LABEL: Record<ExpenseCategory, string> = {
  fuel: 'Sprit',
  food: 'Essen & Trinken',
  lifestyle: 'Lifestyle & Sonstiges',
};
