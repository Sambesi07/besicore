import { describe, expect, it } from 'vitest';
import * as f from '../src/lib/finance';
import { parseEuro, centsToInput, formatEuro } from '../src/lib/money';
import { addDays, budgetWeek, daysInMonth, formatBudgetWeek, monthDays, weekDays } from '../src/lib/dates';
import { balance, budget, expense, fin, item, pay } from './helpers';

describe('Beträge', () => {
  it('liest deutsche Eingaben', () => {
    const cases: [string, number | null][] = [
      ['12', 1200], ['12,5', 1250], ['12,50', 1250], ['1.234,56', 123456], ['1.234', 123400], ['12.50', 1250], [',99', 99],
      ['-5,00', -500], ['12,50 €', 1250], ['', null], [',', null], ['abc', null], ['1,234', null], ['1.23,4', null], ['0,1', 10],
    ];
    for (const [input, out] of cases) expect(parseEuro(input), input).toBe(out);
  });
  it('gibt Beträge ohne Rundungsfehler aus', () => {
    expect(centsToInput(-5)).toBe('-0,05');
    expect(centsToInput(123402)).toBe('1234,02');
    expect(formatEuro(-123456).replace(/\s/g, ' ')).toBe('-1.234,56 €');
  });
});

describe('Tages- und Wochenbudgets', () => {
  it('verteilt jedes Monatsbudget centgenau auf 28, 29, 30 und 31 Tage', () => {
    for (const month of ['2027-02', '2028-02', '2027-04', '2027-01']) {
      for (const amount of [0, 1, 27, 12000, 31000, 17000, 9999, 100001]) {
        const b = [budget('food', month, amount)];
        const shares = monthDays(month).map((d) => f.dayBudget(b, 'food', d));
        expect(shares.reduce((a, c) => a + c, 0)).toBe(amount);
        expect(Math.max(...shares) - Math.min(...shares)).toBeLessThanOrEqual(1);
        expect(shares).toHaveLength(daysInMonth(month));
      }
    }
  });
  it('teilt die Woche am Monatswechsel', () => {
    // 28.–31.12. mit 31,00 € (1 €/Tag), 1.–3.1. mit 62,00 € (2 €/Tag)
    const b = [budget('fuel', '2026-12', 3100), budget('fuel', '2027-01', 6200)];
    expect(f.weekBudget(b, 'fuel', '2026-12-30')).toBe(4 * 100);
    expect(f.weekBudget(b, 'fuel', '2027-01-02')).toBe(3 * 200);
    const d = { budgets: b, expenses: [expense('2026-12-31', 900), expense('2027-01-01', 50)] };
    expect(f.weekUsage(d, 'fuel', '2026-12-28')).toEqual({ budget: 400, spent: 900, remaining: -500 });
    expect(f.weekUsage(d, 'fuel', '2027-01-03')).toEqual({ budget: 600, spent: 50, remaining: 550 });
    expect(['2026-12-30', '2027-01-01', '2027-01-04', '2027-05-01'].map(formatBudgetWeek)).toEqual(['28.12. – 31.12.2026', '01.01. – 03.01.2027', '04.01. – 10.01.2027', '01.05. – 02.05.2027']);
    expect(formatBudgetWeek('2027-08-01')).toBe('01.08.2027');
  });
  it('ergibt über alle Abschnitte eines Monats genau das Monatsbudget', () => {
    const b = [budget('fuel', '2026-01', 12345)];
    for (const month of ['2026-12', '2027-01', '2027-02', '2027-08', '2028-02']) {
      const starts = new Set(monthDays(month).map((d) => budgetWeek(d)[0]));
      expect([...starts].reduce((s, d) => s + f.weekBudget(b, 'fuel', d), 0), month).toBe(12345);
    }
  });
  it('summiert alle Wochen eines Jahres lückenlos auf zwölf Monatsbudgets', () => {
    const b = [budget('fuel', '2025-01', 12000)];
    let total = 0;
    for (let d = '2026-12-28'; d <= '2028-01-02'; d = addDays(d, 7)) {
      total += weekDays(d).filter((x) => x.startsWith('2027')).reduce((s, x) => s + f.dayBudget(b, 'fuel', x), 0);
    }
    expect(total).toBe(12 * 12000);
  });
  it('lässt vergangene Monate bei Budgetänderungen unverändert', () => {
    const b = [budget('fuel', '2026-11', 12000), budget('fuel', '2027-02', 20000)];
    expect(['2026-10', '2026-11', '2027-01', '2027-02', '2027-09'].map((m) => f.monthBudget(b, 'fuel', m))).toEqual([0, 12000, 12000, 20000, 20000]);
  });
  it('zeigt Überschreitungen als negativen Rest und überträgt keinen Wochenrest', () => {
    const d = { budgets: [budget('fuel', '2027-02', 2800)], expenses: [expense('2027-02-03', 900), expense('2027-02-08', 50, 'food')] };
    expect(f.weekUsage(d, 'fuel', '2027-02-03')).toEqual({ budget: 700, spent: 900, remaining: -200 });
    expect(f.weekUsage(d, 'fuel', '2027-02-10')).toEqual({ budget: 700, spent: 0, remaining: 700 });
    expect(f.monthUsage(d, 'fuel', '2027-02')).toEqual({ budget: 2800, spent: 900, remaining: 1900 });
  });
});

describe('Fixe Posten', () => {
  it('berücksichtigt Start, Ende und kurze Monate', () => {
    const i = item({ day: 31, startDate: '2027-01-31', endDate: '2027-02-28' });
    expect(['2026-12', '2027-01', '2027-02', '2027-03'].map((m) => f.isActive(i, m))).toEqual([false, true, true, false]);
    expect(f.dueDate(i, '2027-02')).toBe('2027-02-28');
    expect(f.isActive(item({ day: 20, endDate: '2027-02-15' }), '2027-02')).toBe(false);
    expect(f.isActive(item({ day: null, endDate: '2027-02-15' }), '2027-02')).toBe(true);
  });
  it('wendet Betragsänderungen erst ab ihrem Monat an', () => {
    const i = item({ amount: 1000 });
    i.amounts = f.withAmountFrom(i.amounts, '2027-03', 1500);
    expect(['2026-01', '2027-02', '2027-03', '2027-12'].map((m) => f.itemAmount(i, m))).toEqual([1000, 1000, 1500, 1500]);
  });
});

describe('Kontostand ohne Doppelbuchungen', () => {
  const b = balance('2027-01-10', '12:00', 100000);
  it('zählt nur Buchungen nach dem bestätigten Stand', () => {
    const rent = item({ amount: 50000 });
    const pre = pay(rent, '2027-01', '2027-01-05', '18:00', { confirmedAt: '2027-01-11T08:00:00.000Z' });
    const d = fin({
      balances: [b], fixedItems: [rent], payments: [pre],
      expenses: [
        expense('2027-01-09', 1000), // vorher
        expense('2027-01-10', 2000, 'fuel', { createdAt: '2027-01-10T09:00:00.000Z' }), // selber Tag, vorher erfasst
        expense('2027-01-10', 300, 'fuel', { createdAt: '2027-01-10T15:00:00.000Z' }), // selber Tag, danach
        expense('2027-01-12', 40),
      ],
    });
    expect(f.balanceState(d)).toMatchObject({ current: 100000 - 340, delta: -340, notIncluded: 2 });
  });
  it('achtet ausdrückliche Angaben nur für den zugehörigen Kontostand', () => {
    const e = expense('2027-01-12', 500, 'fuel', { balanceOverride: { balanceId: b.id, included: true } });
    expect(f.balanceState(fin({ balances: [b], expenses: [e] }))!.current).toBe(100000);
    const older = expense('2027-01-02', 500, 'fuel', { balanceOverride: { balanceId: b.id, included: false } });
    expect(f.balanceState(fin({ balances: [b], expenses: [older] }))!.current).toBe(99500);
    const next = balance('2027-01-20', '12:00', 70000);
    expect(f.balanceState(fin({ balances: [b, next], expenses: [older] }))!.current).toBe(70000);
  });
  it('nutzt nach einer Korrektur den neuen Wert als Grundlage', () => {
    const next = balance('2027-01-15', '09:00', 80000);
    const d = fin({ balances: [b, next], expenses: [expense('2027-01-12', 500), expense('2027-01-16', 700)] });
    expect(f.balanceState(d)!.current).toBe(79300);
    expect(d.expenses).toHaveLength(2);
  });
  it('liefert ohne bestätigten Stand kein Ergebnis', () => {
    expect(f.balanceState(fin({}))).toBeNull();
    expect(f.forecast(fin({}), '2027-01-01')).toBeNull();
  });
});

describe('Prognose', () => {
  const rent = item({ amount: 50000, day: 3 });
  const wage = item({ kind: 'income', amount: 200000, day: 20 });
  const base = () => fin({
    fixedItems: [rent, wage], budgets: [budget('fuel', '2027-01', 10000), budget('food', '2027-01', 20000)],
    balances: [balance('2027-01-01', '00:00', 100000)],
  });
  it('rechnet Monatsende und zwölf Folgemonate aufeinander aufbauend', () => {
    const r = f.forecast(base(), '2027-01-15')!;
    expect(r.months).toHaveLength(13);
    expect(r.months[0]).toMatchObject({ month: '2027-01', openIncome: 200000, openFixed: 50000, openVariable: 30000, end: 220000 });
    expect(r.months.map((m) => m.end)).toEqual(Array.from({ length: 13 }, (_, i) => 100000 + 120000 * (i + 1)));
    expect(r.months[12].month).toBe('2028-01');
  });
  it('ändert sich durch bestätigte Zahlungen und Ausgaben im Budget nicht', () => {
    const d = base();
    d.payments = [pay(rent, '2027-01', '2027-01-03')];
    d.expenses = [expense('2027-01-05', 4000)];
    expect(f.balanceState(d)!.current).toBe(46000);
    expect(f.forecast(d, '2027-01-15')!.months[0].end).toBe(220000);
  });
  it('behandelt fällige Zahlungen ohne Bestätigung weiter als offen', () => {
    expect(f.openPayments(base(), '2027-01')).toHaveLength(2);
    expect(f.forecast(base(), '2027-01-31')!.months[0].openFixed).toBe(50000);
  });
  it('plant bei überschrittenem Budget 0 € Rest ein, die Überschreitung senkt den Kontostand', () => {
    const d = base();
    d.expenses = [expense('2027-01-05', 13000)];
    const r = f.forecast(d, '2027-01-15')!.months[0];
    expect(r.openVariable).toBe(20000);
    expect(r.end).toBe(220000 - 3000);
  });
  it('zählt bereits enthaltene Zahlungen nicht noch einmal', () => {
    const d = base();
    d.balances = [balance('2027-01-10', '12:00', 50000)];
    d.payments = [pay(rent, '2027-01', '2027-01-03')];
    expect(f.balanceState(d)!.current).toBe(50000);
    expect(f.forecast(d, '2027-01-15')!.months[0].end).toBe(50000 + 200000 - 30000);
  });
  it('nimmt offene Zahlungen aus Vormonaten mit', () => {
    const d = base();
    const late = item({ amount: 700, startDate: '2027-01-01' });
    d.fixedItems = [late];
    const r = f.forecast(d, '2027-02-10')!;
    expect(r.overdue).toHaveLength(1);
    expect(r.months[0].openFixed).toBe(1400);
    expect(r.months[1].openFixed).toBe(700);
  });
  it('ignoriert Monate vor dem ersten bestätigten Kontostand', () => {
    const d = base();
    d.fixedItems = [item({ amount: 700, startDate: '2020-01-01' })];
    expect(f.forecast(d, '2027-01-10')!.months[0].openFixed).toBe(700);
    expect(f.forecast(d, '2027-03-10')!.overdue.map((o) => o.month)).toEqual(['2027-01', '2027-02']);
  });
  it('zieht vorab bestätigte Folgemonatszahlungen nur einmal ab', () => {
    const d = base();
    d.payments = [pay(rent, '2027-02', '2027-01-14')];
    const r = f.forecast(d, '2027-01-15')!;
    expect(r.months[0].end).toBe(170000);
    expect(r.months[1].end).toBe(340000);
  });
  it('berücksichtigt auslaufende, neue und geänderte Posten sowie Budgets', () => {
    const d = base();
    const loan = item({ amount: 1000, endDate: '2027-02-28' });
    const fresh = item({ kind: 'income', amount: 500, startDate: '2027-04-01' });
    d.fixedItems = [{ ...rent, amounts: f.withAmountFrom(rent.amounts, '2027-03', 60000) }, wage, loan, fresh];
    d.budgets.push(budget('fuel', '2027-05', 0));
    const net = f.forecast(d, '2027-01-15')!.months.map((m) => m.end - m.start);
    expect(net.slice(0, 6)).toEqual([119000, 119000, 110000, 110500, 120500, 120500]);
  });
  it('lässt den Zeitraum bei Monatswechsel mitlaufen', () => {
    const months = f.forecast(base(), '2027-02-01')!.months;
    expect([months[0].month, months[12].month]).toEqual(['2027-02', '2028-02']);
  });
  it('rechnet mit einem Kontostand, dessen Stand im Folgemonat liegt', () => {
    const d = base();
    d.fixedItems = d.fixedItems.map((i) => ({ ...i, startDate: '2027-01-01' }));
    d.budgets = [budget('fuel', '2026-12', 10000)];
    d.expenses = [expense('2026-12-30', 2500)];
    const r = f.forecast(d, '2026-12-30')!;
    expect(r.baseMonth).toBe('2027-01');
    expect(r.months[0].end).toBe(100000);
    expect(r.months[1].end).toBe(100000 + 200000 - 50000 - 10000);
  });
});

describe('Monatsvergleich', () => {
  // Plan: 2.000 € Einnahmen − 700 € fix − 500 € variabel = 800 € Überschuss
  const plan = {
    fixedItems: [item({ kind: 'income', amount: 200000, startDate: '2027-01-01' }), item({ amount: 70000, startDate: '2027-01-01' })],
    budgets: [budget('food', '2027-01', 50000)],
  };
  const dec = balance('2026-12-31', '20:00', 100000), jan = balance('2027-01-31', '20:00', 171500), feb = balance('2027-02-28', '21:00', 255000);
  const run = (balances: ReturnType<typeof balance>[], today: string) => f.monthComparisons(fin({ ...plan, balances }), today);

  it('vergleicht die Veränderung des Kontostands mit dem geplanten Überschuss', () => {
    const { done, next } = run([dec, jan, feb], '2027-02-28');
    expect(done.map((c) => [c.month, c.planned, c.actual, c.difference])).toEqual([['2027-02', 80000, 83500, 3500], ['2027-01', 80000, 71500, -8500]]);
    expect(next).toBeNull();
  });
  it('nennt vor dem Start und im laufenden Monat, was als Nächstes fehlt', () => {
    expect(run([], '2026-12-30')).toEqual({ done: [], next: { month: '2027-01', target: null, shifted: false } });
    expect(run([dec], '2026-12-31')).toEqual({ done: [], next: { month: '2027-01', target: 180000, shifted: false } });
    expect(run([dec, jan], '2027-02-10').next).toEqual({ month: '2027-02', target: 251500, shifted: false });
    expect(f.monthComparisons(fin({ balances: [dec] }), '2027-01-10')).toEqual({ done: [], next: null });
  });
  it('wertet 0:00 Uhr am 1. als Ende des Vormonats', () => {
    expect(run([balance('2027-01-01', '00:00', 100000), jan], '2027-01-31').done[0]).toMatchObject({ month: '2027-01', actual: 71500 });
  });
  it('ignoriert Kontostände mitten im Monat und nimmt die letzte Korrektur', () => {
    const mid = balance('2027-01-15', '12:00', 5), wrong = balance('2027-01-31', '10:00', 1);
    expect(run([dec, mid, wrong, jan], '2027-02-01').done[0].end).toBe(jan);
    expect(run([dec, mid], '2027-01-20').done).toEqual([]);
  });
  it('lässt wenige Tage Abstand zu, aber nicht solange der Monat noch läuft', () => {
    const early = balance('2027-01-29', '12:00', 160000), late = balance('2027-02-02', '12:00', 165000), tooLate = balance('2027-02-04', '12:00', 1);
    expect(run([dec, early], '2027-01-30').done).toEqual([]);
    expect(run([dec, early], '2027-02-01').done[0].actual).toBe(60000);
    expect(run([dec, late], '2027-02-02').done[0].actual).toBe(65000);
    expect(run([dec, tooLate], '2027-02-04').done).toEqual([]);
  });
  it('fordert den Kontostand am Monatsletzten an, bis er eingetragen ist', () => {
    const due = (balances: ReturnType<typeof balance>[], today: string) => f.balanceDue(fin({ ...plan, balances }), today);
    const newYear = balance('2027-01-01', '00:00', 100000); // bestätigter Vorschlag ersetzt den Eintrag am Monatsletzten nicht
    expect(due([], '2026-12-30')).toBeNull();
    expect(due([newYear], '2026-12-31')).toBe('2026-12');
    expect(due([dec], '2026-12-31')).toBeNull();
    expect(due([newYear], '2027-01-02')).toBeNull();
    expect(due([dec], '2027-02-03')).toBe('2027-01');
    expect(due([dec], '2027-02-04')).toBeNull();
    expect(due([dec], '2028-02-28')).toBeNull();
    expect(due([dec], '2028-02-29')).toBe('2028-02');
    expect(f.balanceDue(fin({}), '2026-12-31')).toBeNull();
  });
  it('erinnert bis zum 3. an den Vormonat und überspringt danach die Lücke', () => {
    expect(run([dec], '2027-02-03').next).toEqual({ month: '2027-01', target: 180000, shifted: false });
    expect(run([dec], '2027-02-04').next).toEqual({ month: '2027-02', target: null, shifted: false });
    expect(run([dec, feb], '2027-02-28').done).toEqual([]);
  });
});

describe('Automatische Buchung', () => {
  const rent = item({ amount: 70000, day: 1, startDate: '2027-01-01' });
  const start = balance('2026-12-31', '20:00', 100000);
  const on = (today: string, payments: ReturnType<typeof pay>[] = [], items = [rent]) => f.bookedPayments(items, payments, today);
  const current = (today: string, payments: ReturnType<typeof pay>[] = [], balances = [start]) => f.balanceState(fin({ fixedItems: [rent], payments: on(today, payments), balances }))!.current;

  it('bucht am Werktag, nach Feiertag und Wochenende erst am Montag', () => {
    // 1. Januar 2027: Feiertag am Freitag, danach Wochenende
    expect(on('2027-01-03')).toEqual([]);
    expect(current('2027-01-03')).toBe(100000);
    expect(on('2027-01-04')).toMatchObject([{ id: `${rent.id}:2027-01`, date: '2027-01-04', amount: 70000, auto: true }]);
    expect(current('2027-01-04')).toBe(30000);
    expect(on('2027-02-01').map((p) => p.date)).toEqual(['2027-01-04', '2027-02-01']);
  });
  it('holt nach, was bei geschlossener App fällig war, und zählt nichts doppelt', () => {
    expect(current('2027-04-10')).toBe(100000 - 4 * 70000);
    const evening = balance('2027-01-04', '20:00', 30000), before = balance('2027-01-03', '20:00', 100000);
    expect(current('2027-01-04', [], [start, evening])).toBe(30000);
    expect(current('2027-01-04', [], [start, before])).toBe(30000);
  });
  it('lässt Angaben von Hand Vorrang', () => {
    const own = pay(rent, '2027-01', '2027-01-05', '12:00', { amount: 65000, status: 'booked' });
    expect(on('2027-01-10', [own])).toEqual([own]);
    expect(on('2027-01-10', [{ ...own, status: 'open' }])).toEqual([]);
    const monthly = item({ day: null, startDate: '2027-01-01' });
    expect(on('2027-03-01', [], [monthly])).toEqual([]);
  });
  it('ersetzt frühere Bestätigungen auf buchungsfreie Tage durch den echten Buchungstag', () => {
    const early = pay(rent, '2027-01', '2027-01-01');
    expect(on('2027-01-02', [early])).toEqual([]);
    expect(on('2027-01-04', [early])).toMatchObject([{ date: '2027-01-04', auto: true }]);
    const other = { ...early, amount: 1 }, known = { ...early, balanceOverride: { balanceId: start.id, included: true } };
    expect(on('2027-01-02', [other])).toEqual([other]);
    expect(on('2027-01-02', [known])).toEqual([known]);
    expect(on('2027-01-02', [{ ...early, status: 'booked' }])).toHaveLength(1);
  });
  it('achtet auf Beginn, Ende und Betragsänderung', () => {
    const loan = item({ amount: 1000, day: 15, startDate: '2027-02-01', endDate: '2027-04-30' });
    loan.amounts = f.withAmountFrom(loan.amounts, '2027-03', 1500);
    expect(on('2027-12-31', [], [loan]).map((p) => [p.date, p.amount])).toEqual([['2027-02-15', 1000], ['2027-03-15', 1500], ['2027-04-15', 1500]]);
  });
  it('rechnet am Monatsende verschobene Zahlungen in Prognose und Vergleich zum Folgemonat', () => {
    // 31. Januar 2027 ist ein Sonntag, gebucht wird am 1. Februar
    const late = item({ amount: 10000, day: 31, startDate: '2027-01-01', endDate: '2027-01-31' });
    const d = (today: string, balances = [start]) => fin({ fixedItems: [late], payments: on(today, [], [late]), balances });
    const r = f.forecast(d('2027-01-15'), '2027-01-15')!;
    expect(r.months.slice(0, 3).map((m) => m.end)).toEqual([100000, 90000, 90000]);
    expect(f.forecast(d('2027-02-01'), '2027-02-01')).toMatchObject({ overdue: [], months: [{ start: 90000, openFixed: 0, end: 90000 }, ...Array(12).fill({ end: 90000 })] });
    const end = balance('2027-01-31', '20:00', 100000);
    expect(f.monthComparisons(d('2027-01-31', [start, end]), '2027-01-31').done[0]).toMatchObject({ planned: 0, difference: 0, shifted: true });
  });
});
