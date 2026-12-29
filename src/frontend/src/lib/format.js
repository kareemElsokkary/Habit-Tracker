import { parseDate } from '@move/shared';

// Dates are calendar dates, so format them in UTC to avoid shifting a day.
const long = new Intl.DateTimeFormat(undefined, {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const weekdayShort = new Intl.DateTimeFormat(undefined, { weekday: 'short', timeZone: 'UTC' });
const dayMonth = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});
const weekdayLong = new Intl.DateTimeFormat(undefined, { weekday: 'long', timeZone: 'UTC' });

export const formatLongDate = (date) => long.format(parseDate(date));
export const formatWeekdayShort = (date) => weekdayShort.format(parseDate(date));
export const formatWeekdayLong = (date) => weekdayLong.format(parseDate(date));
export const formatDayMonth = (date) => dayMonth.format(parseDate(date));
export const dayOfMonth = (date) => parseDate(date).getUTCDate();
