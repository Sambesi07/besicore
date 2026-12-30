import type { ExpenseCategory, LogCategory } from '../data/schema';

export const LOG_META: Record<LogCategory, { label: string; unit: string; doneLabel: string }> = {
  gym: { label: 'Gym Workout', unit: 'Einheiten', doneLabel: 'Trainiert' },
  hip: { label: 'Hüftmobility', unit: 'Tage', doneLabel: 'Erledigt' },
  neck: { label: 'Schulter & Nacken Mobility', unit: 'Tage', doneLabel: 'Erledigt' },
  sugar: { label: 'Zucker Log', unit: 'Tage', doneLabel: 'Süßigkeitenfrei' },
};

export const CATEGORY_LABEL: Record<ExpenseCategory, string> = {
  fuel: 'Sprit',
  food: 'Essen & Trinken',
  lifestyle: 'Lifestyle & Sonstiges',
};
