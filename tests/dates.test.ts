import { holidaysNRW, nextBankDay } from '../src/lib/dates';
import { describe, expect, it } from 'vitest';
import * as d from '../src/lib/dates';

describe('Datumslogik', () => {
  it('beginnt Wochen montags, auch über Jahreswechsel', () => {
    expect(d.weekDays('2027-01-01')).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
    expect(d.weekStart('2026-12-28')).toBe('2026-12-28');
    expect(d.weekStart('2027-01-03')).toBe('2026-12-28');
    expect(d.weekStart('2027-01-04')).toBe('2027-01-04');
  });
  it('berechnet ISO-Kalenderwochen', () => {
    expect(d.isoWeek('2026-12-30')).toEqual({ year: 2026, week: 53 });
    expect(d.isoWeek('2027-01-03')).toEqual({ year: 2026, week: 53 });
    expect(d.isoWeek('2027-01-04')).toEqual({ year: 2027, week: 1 });
    expect(d.isoWeek('2024-12-30')).toEqual({ year: 2025, week: 1 });
  });
  it('kennt Monate mit 28, 29, 30 und 31 Tagen', () => {
    expect(['2027-02', '2028-02', '2027-04', '2027-01', '2100-02'].map(d.daysInMonth)).toEqual([28, 29, 30, 31, 28]);
  });
  it('verschiebt Buchungstage in kurzen Monaten auf den letzten Tag', () => {
    expect(d.clampedDay('2027-02', 31)).toBe('2027-02-28');
    expect(d.clampedDay('2028-02', 30)).toBe('2028-02-29');
    expect(d.clampedDay('2027-04', 31)).toBe('2027-04-30');
    expect(d.clampedDay('2027-01', 31)).toBe('2027-01-31');
  });
  it('rechnet Monate über Jahresgrenzen', () => {
    expect(d.addMonths('2026-12', 1)).toBe('2027-01');
    expect(d.addMonths('2027-01', -1)).toBe('2026-12');
    expect(d.addMonths('2026-12', 12)).toBe('2027-12');
  });
  it('bestimmt den Berliner Kalendertag unabhängig von UTC', () => {
    expect(d.today(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01');
    expect(d.today(new Date('2026-06-30T22:30:00Z'))).toBe('2026-07-01');
    expect(d.today(new Date('2026-12-31T22:30:00Z'))).toBe('2026-12-31');
  });
  it('übersteht Zeitumstellungen', () => {
    expect(d.addDays('2027-03-27', 1)).toBe('2027-03-28');
    expect(d.addDays('2027-03-28', 1)).toBe('2027-03-29');
    expect(d.addDays('2026-10-25', 1)).toBe('2026-10-26');
    expect(d.berlinToInstant('2027-01-01', '00:00')).toBe('2026-12-31T23:00:00.000Z');
    expect(d.berlinToInstant('2027-07-01', '12:30')).toBe('2027-07-01T10:30:00.000Z');
    for (const day of ['2027-03-27', '2027-03-28', '2027-03-29', '2026-10-24', '2026-10-25', '2026-10-26']) {
      expect(d.berlinParts(d.berlinToInstant(day, '14:05'))).toEqual({ date: day, time: '14:05' });
    }
  });
  it('formatiert deutsch', () => {
    expect(d.formatDate('2027-01-05')).toBe('05.01.2027');
    expect(d.formatWeekdayDate('2026-12-30')).toBe('Mi, 30.12.2026');
    expect(d.formatMonth('2027-03')).toBe('März 2027');
  });
  it('lehnt ungültige Daten ab', () => {
    expect(d.isISODate('2027-02-29')).toBe(false);
    expect(d.isISODate('2028-02-29')).toBe(true);
  });
});

describe('Bankarbeitstage in NRW', () => {
  it('kennt alle gesetzlichen Feiertage', () => {
    expect([...holidaysNRW(2027)].sort()).toEqual([
      '2027-01-01', '2027-03-26', '2027-03-29', '2027-05-01', '2027-05-06', '2027-05-17', '2027-05-27', '2027-10-03', '2027-11-01', '2027-12-25', '2027-12-26',
    ]);
    // Ostermontag in Jahren mit frühem und spätem Termin
    for (const d of ['2024-04-01', '2025-04-21', '2026-04-06', '2038-04-26', '2035-03-26']) expect(holidaysNRW(+d.slice(0, 4)).has(d), d).toBe(true);
  });
  it('verschiebt auf den nächsten Werktag', () => {
    const cases = [['2027-01-01', '2027-01-04'], ['2027-01-05', '2027-01-05'], ['2027-01-06', '2027-01-06'], ['2027-03-26', '2027-03-30'], ['2027-05-27', '2027-05-28'], ['2027-10-31', '2027-11-02'], ['2027-12-25', '2027-12-27'], ['2028-12-31', '2029-01-02']];
    for (const [day, booked] of cases) expect(nextBankDay(day), day).toBe(booked);
  });
});
