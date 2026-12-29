import { isoWeekday } from './dates.js';

export const SCHEDULE_TYPES = Object.freeze(['daily', 'weekdays', 'times_per_week']);

export const WEEKDAY_NAMES = Object.freeze({
  1: 'Mon',
  2: 'Tue',
  3: 'Wed',
  4: 'Thu',
  5: 'Fri',
  6: 'Sat',
  7: 'Sun',
});

/**
 * Validate and normalize a schedule.
 *   { type: 'daily' }
 *   { type: 'weekdays', days: [1..7] }        (ISO weekdays, Monday = 1)
 *   { type: 'times_per_week', count: 1..7 }
 * Returns { value, error } where exactly one is set.
 */
export function validateSchedule(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { error: 'Choose how often you want to do this habit.' };
  }
  switch (input.type) {
    case 'daily':
      return { value: { type: 'daily' } };
    case 'weekdays': {
      if (!Array.isArray(input.days) || input.days.length === 0) {
        return { error: 'Pick at least one day of the week.' };
      }
      const days = [...new Set(input.days)];
      if (!days.every((d) => Number.isInteger(d) && d >= 1 && d <= 7)) {
        return { error: 'Days must be weekdays from Monday (1) to Sunday (7).' };
      }
      return { value: { type: 'weekdays', days: days.sort((a, b) => a - b) } };
    }
    case 'times_per_week': {
      const count = input.count;
      if (!Number.isInteger(count) || count < 1 || count > 7) {
        return { error: 'Times per week must be a whole number from 1 to 7.' };
      }
      return { value: { type: 'times_per_week', count } };
    }
    default:
      return { error: 'Schedule type must be daily, specific weekdays, or times per week.' };
  }
}

/**
 * Whether the schedule expects the habit on a given date. Times-per-week
 * habits can be done on any day of the week.
 */
export function isScheduledOn(schedule, date) {
  if (schedule.type === 'weekdays') {
    return schedule.days.includes(isoWeekday(date));
  }
  return true;
}

export function describeSchedule(schedule) {
  switch (schedule?.type) {
    case 'daily':
      return 'Every day';
    case 'weekdays':
      if (schedule.days.length === 7) return 'Every day';
      return schedule.days.map((d) => WEEKDAY_NAMES[d]).join(', ');
    case 'times_per_week':
      return schedule.count === 1 ? 'Once a week' : `${schedule.count} times a week`;
    case 'once':
      return 'One time';
    default:
      return 'Unknown schedule';
  }
}
