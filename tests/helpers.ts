import type { Balance, Budget, Expense, ExpenseCategory, FixedItem, Payment } from '../src/data/schema';
import { berlinToInstant } from '../src/lib/dates';
import type { FinanceData } from '../src/lib/finance';

const T = '2026-01-01T00:00:00.000Z';
let n = 0;
export const item = (o: Partial<FixedItem> & { amount?: number } = {}): FixedItem => {
  const { amount = 10000, ...rest } = o;
  return {
    id: `i${++n}`, updatedAt: T, kind: 'expense', name: 'Posten', day: 1, startDate: '2026-01-01', endDate: null,
    endConfirmed: true, amounts: [{ from: '2026-01', amount }], note: '', order: n, ...rest,
  };
};
export const budget = (category: ExpenseCategory, from: string, amount: number): Budget =>
  ({ id: `${category}:${from}`, updatedAt: T, category, from, amount });
export const expense = (date: string, amount: number, category: ExpenseCategory = 'fuel', o: Partial<Expense> = {}): Expense =>
  ({ id: `e${++n}`, updatedAt: T, amount, category, date, createdAt: berlinToInstant(date, '12:00'), note: '', balanceOverride: null, ...o });
export const balance = (date: string, time: string, amount: number, o: Partial<Balance> = {}): Balance => {
  const at = berlinToInstant(date, time);
  return { id: `b${++n}`, updatedAt: T, amount, at, createdAt: at, note: '', ...o };
};
export const pay = (i: FixedItem, month: string, date: string, time = '12:00', o: Partial<Payment> = {}): Payment => ({
  id: `${i.id}:${month}`, updatedAt: T, itemId: i.id, month, kind: i.kind, name: i.name, amount: i.amounts[0].amount,
  date, confirmedAt: berlinToInstant(date, time), balanceOverride: null, ...o,
});
export const fin = (o: Partial<FinanceData>): FinanceData =>
  ({ fixedItems: [], payments: [], budgets: [], expenses: [], balances: [], ...o });
