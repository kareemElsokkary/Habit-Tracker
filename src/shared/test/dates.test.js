import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  datesInMonth,
  isValidMonthString,
  daysBetween,
  isoWeekday,
  isValidDateString,
  localDateString,
  startOfIsoWeek,
} from '../src/dates.js';

describe('isValidDateString', () => {
  it('accepts real calendar dates', () => {
    expect(isValidDateString('2026-12-18')).toBe(true);
    expect(isValidDateString('2024-02-29')).toBe(true);
  });

  it('rejects malformed or impossible dates', () => {
    for (const value of [
      '2026-2-1',
      '2026-02-30',
      '2025-02-29',
      '2026-13-01',
      '',
      null,
      20261218,
      '2026-12-18T00:00:00Z',
    ]) {
      expect(isValidDateString(value)).toBe(false);
    }
  });
});

describe('date arithmetic', () => {
  it('adds days across month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('counts days between dates regardless of DST', () => {
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
    expect(daysBetween('2026-12-18', '2026-12-11')).toBe(-7);
  });

  it('computes ISO weekdays and week start', () => {
    expect(isoWeekday('2026-12-14')).toBe(1); // Monday
    expect(isoWeekday('2026-12-20')).toBe(7); // Sunday
    expect(startOfIsoWeek('2026-12-20')).toBe('2026-12-14');
    expect(startOfIsoWeek('2026-12-14')).toBe('2026-12-14');
  });

  it('validates months and lists their dates', () => {
    expect(isValidMonthString('2026-12')).toBe(true);
    for (const bad of ['2026-13', '2026-1', '2026-00', '202612', null]) {
      expect(isValidMonthString(bad)).toBe(false);
    }
    expect(datesInMonth('2028-02')).toHaveLength(29);
    expect(datesInMonth('2026-11').at(-1)).toBe('2026-11-30');
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
  });

  it('formats a local date', () => {
    expect(localDateString(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
  });
});
