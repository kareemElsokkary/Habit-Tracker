// Calendar-date helpers. move stores tracking dates as plain calendar dates
// (YYYY-MM-DD) in the user's local calendar, so all arithmetic here is done
// in UTC on date-only values to avoid daylight-saving and offset drift.

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function isValidDateString(value) {
  if (typeof value !== 'string') return false;
  const match = DATE_PATTERN.exec(value);
  if (!match) return false;
  const [, y, m, d] = match.map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

export function parseDate(value) {
  if (!isValidDateString(value)) {
    throw new TypeError(`Invalid date string: ${value}`);
  }
  const [y, m, d] = value.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

export function addDays(value, days) {
  const date = parseDate(value);
  return formatDate(new Date(date.getTime() + days * MS_PER_DAY));
}

/** Whole days from `from` to `to` (positive when `to` is later). */
export function daysBetween(from, to) {
  return Math.round((parseDate(to).getTime() - parseDate(from).getTime()) / MS_PER_DAY);
}

/** ISO weekday: 1 = Monday … 7 = Sunday. */
export function isoWeekday(value) {
  const day = parseDate(value).getUTCDay();
  return day === 0 ? 7 : day;
}

/** Monday of the ISO week containing `value`. */
export function startOfIsoWeek(value) {
  return addDays(value, 1 - isoWeekday(value));
}

const MONTH_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** 'YYYY-MM' with a real month. */
export function isValidMonthString(value) {
  return typeof value === 'string' && MONTH_PATTERN.test(value);
}

/** Every date ('YYYY-MM-DD') in a 'YYYY-MM' month, in order. */
export function datesInMonth(month) {
  if (!isValidMonthString(month)) throw new TypeError(`Invalid month string: ${month}`);
  const [y, m] = month.split('-').map(Number);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
}

/** Month `months` away from a 'YYYY-MM' month (negative goes back). */
export function addMonths(month, months) {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + months, 1)).toISOString().slice(0, 7);
}

/** The calendar date of a JS Date in the runtime's local time zone. */
export function localDateString(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** The UTC calendar date of a JS Date (or ISO timestamp string). */
export function utcDateString(date = new Date()) {
  return formatDate(new Date(date));
}
