import { describe, expect, it } from 'vitest';
import { describeSchedule, isScheduledOn, validateSchedule } from '../src/schedule.js';
import {
  checkTrackable,
  validateDateRange,
  validateEntryInput,
  validateHabitInput,
  validateLogin,
  validateRegistration,
} from '../src/validation.js';

describe('validateSchedule', () => {
  it('normalizes valid schedules', () => {
    expect(validateSchedule({ type: 'daily', extra: 1 })).toEqual({ value: { type: 'daily' } });
    expect(validateSchedule({ type: 'weekdays', days: [5, 1, 3, 1] })).toEqual({
      value: { type: 'weekdays', days: [1, 3, 5] },
    });
    expect(validateSchedule({ type: 'times_per_week', count: 3 })).toEqual({
      value: { type: 'times_per_week', count: 3 },
    });
  });

  it('rejects invalid schedules', () => {
    expect(validateSchedule(undefined).error).toBeTruthy();
    expect(validateSchedule({ type: 'monthly' }).error).toBeTruthy();
    expect(validateSchedule({ type: 'weekdays', days: [] }).error).toBeTruthy();
    expect(validateSchedule({ type: 'weekdays', days: [0, 8] }).error).toBeTruthy();
    expect(validateSchedule({ type: 'times_per_week', count: 0 }).error).toBeTruthy();
    expect(validateSchedule({ type: 'times_per_week', count: 2.5 }).error).toBeTruthy();
  });

  it('knows which days are scheduled and describes schedules', () => {
    const mwf = { type: 'weekdays', days: [1, 3, 5] };
    expect(isScheduledOn(mwf, '2026-12-14')).toBe(true); // Mon
    expect(isScheduledOn(mwf, '2026-12-15')).toBe(false); // Tue
    expect(isScheduledOn({ type: 'times_per_week', count: 2 }, '2026-12-15')).toBe(true);
    expect(describeSchedule(mwf)).toBe('Mon, Wed, Fri');
    expect(describeSchedule({ type: 'times_per_week', count: 1 })).toBe('Once a week');
  });
});

describe('credentials', () => {
  it('normalizes email and enforces password length on registration', () => {
    expect(
      validateRegistration({ email: '  Ana@Example.COM ', password: 'longenough' }).value,
    ).toEqual({
      email: 'ana@example.com',
      password: 'longenough',
    });
    const { errors } = validateRegistration({ email: 'nope', password: 'short' });
    expect(errors.email).toMatch(/valid email/);
    expect(errors.password).toMatch(/at least 8/);
  });

  it('login only checks presence', () => {
    expect(validateLogin({ email: 'a@b.co', password: 'x' }).value).toBeTruthy();
    expect(Object.keys(validateLogin({}).errors)).toEqual(['email', 'password']);
  });
});

describe('validateHabitInput', () => {
  it('requires name and schedule on create and fills defaults', () => {
    expect(validateHabitInput({ name: ' Walk ', schedule: { type: 'daily' } }).value).toEqual({
      name: 'Walk',
      description: null,
      schedule: { type: 'daily' },
      targetDays: null,
      steps: [],
      kind: 'habit',
      details: {},
    });
    const { errors } = validateHabitInput({ name: '   ' });
    expect(errors.name).toBeTruthy();
    expect(errors.schedule).toBeTruthy();
  });

  it('enforces length limits and date format', () => {
    const { errors } = validateHabitInput({
      name: 'x'.repeat(101),
      description: 'y'.repeat(501),
      schedule: { type: 'daily' },
      targetDays: 0,
    });
    expect(Object.keys(errors).sort()).toEqual(['description', 'name', 'targetDays']);
  });

  it('accepts an optional target number of days', () => {
    const base = { name: 'Walk', schedule: { type: 'daily' } };
    expect(validateHabitInput({ ...base, targetDays: 66 }).value.targetDays).toBe(66);
    expect(validateHabitInput({ ...base, targetDays: '' }).value.targetDays).toBeNull();
    for (const bad of [0, 1001, 2.5, '66', -3]) {
      expect(validateHabitInput({ ...base, targetDays: bad }).errors.targetDays).toBeTruthy();
    }
    expect(validateHabitInput({ targetDays: null }, { partial: true }).value).toEqual({
      targetDays: null,
    });
  });

  it('validates optional steps, ignoring blank rows', () => {
    const base = { name: 'Run', schedule: { type: 'daily' } };
    const id = '11111111-1111-4111-8111-111111111111';
    expect(
      validateHabitInput({
        ...base,
        steps: [
          { id, title: ' Warm up ' },
          { title: '' },
          'Run',
          { id: 'bogus', title: 'Stretch' },
        ],
      }).value.steps,
    ).toEqual([
      { id, title: 'Warm up' },
      { id: null, title: 'Run' },
      { id: null, title: 'Stretch' },
    ]);
    expect(validateHabitInput({ ...base, steps: 'nope' }).errors.steps).toBeTruthy();
    expect(validateHabitInput({ ...base, steps: ['x'.repeat(101)] }).errors.steps).toMatch(/100/);
    expect(
      validateHabitInput({ ...base, steps: Array.from({ length: 11 }, (_, i) => `Step ${i}`) })
        .errors.steps,
    ).toMatch(/up to 10/);
    expect(validateHabitInput({ name: 'X' }, { partial: true }).value).not.toHaveProperty('steps');
  });

  it('partial updates only return provided fields', () => {
    expect(validateHabitInput({ description: '' }, { partial: true }).value).toEqual({
      description: null,
    });
    expect(validateHabitInput({}, { partial: true }).errors.form).toBeTruthy();
    expect(validateHabitInput({ name: '' }, { partial: true }).errors.name).toBeTruthy();
  });
});

describe('validateEntryInput', () => {
  it('keeps reflection only for missed entries', () => {
    expect(
      validateEntryInput({ status: 'missed', failureReason: ' Tired ', recoveryStrategy: '' })
        .value,
    ).toEqual({
      status: 'missed',
      failureCategory: null,
      failureReason: 'Tired',
      recoveryStrategy: null,
    });
    expect(
      validateEntryInput({
        status: 'completed',
        failureReason: 'ignored',
        failureCategory: 'tired',
      }).value,
    ).toEqual({
      status: 'completed',
      failureCategory: null,
      failureReason: null,
      recoveryStrategy: null,
    });
  });

  it('accepts a known reason category and rejects unknown ones', () => {
    expect(
      validateEntryInput({ status: 'missed', failureCategory: 'no_time' }).value.failureCategory,
    ).toBe('no_time');
    expect(
      validateEntryInput({ status: 'missed', failureCategory: 'lazy' }).errors.failureCategory,
    ).toBeTruthy();
  });

  it('rejects bad status and oversized reflections', () => {
    const { errors } = validateEntryInput({ status: 'done', recoveryStrategy: 'z'.repeat(1001) });
    expect(errors.status).toBeTruthy();
    expect(errors.recoveryStrategy).toBeTruthy();
  });
});

describe('checkTrackable', () => {
  const habit = {
    isArchived: false,
    schedule: { type: 'weekdays', days: [1] },
  };
  const today = '2026-12-18';

  it('allows scheduled past dates', () => {
    expect(checkTrackable(habit, '2026-12-14', today)).toEqual({ ok: true });
  });

  it('explains why a date cannot be tracked', () => {
    expect(checkTrackable(habit, 'nope', today).reason).toBe('invalid_date');
    expect(checkTrackable({ ...habit, isArchived: true }, '2026-12-14', today).reason).toBe(
      'archived',
    );
    expect(checkTrackable(habit, '2026-12-21', today).reason).toBe('future');
    expect(checkTrackable(habit, '2026-12-15', today).reason).toBe('not_scheduled');
  });
});

describe('validateDateRange', () => {
  it('accepts ordered ranges up to 366 days', () => {
    expect(validateDateRange('2026-01-01', '2026-12-31').value).toBeTruthy();
    expect(validateDateRange('2026-12-18', '2026-12-18').value).toBeTruthy();
  });

  it('rejects reversed, oversized, or invalid ranges', () => {
    expect(validateDateRange('2026-12-18', '2026-12-17').errors.to).toBeTruthy();
    expect(validateDateRange('2025-01-01', '2026-12-31').errors.to).toBeTruthy();
    expect(validateDateRange('x', '2026-12-31').errors.from).toBeTruthy();
  });
});

describe('goals of a habit', () => {
  const base = { name: 'Walk', schedule: { type: 'daily' } };
  it('are optional, trimmed and limited', () => {
    const goals = (list) => validateHabitInput({ ...base, details: { goals: list } });
    expect(goals([' Be healthier ', '']).value.details).toEqual({ goals: ['Be healthier'] });
    expect(goals([]).value.details).toEqual({});
    expect(goals(Array(7).fill('x')).errors).toHaveProperty(['details.goals']);
    expect(goals(['x'.repeat(121)]).errors).toHaveProperty(['details.goals']);
    expect(goals('x').errors).toHaveProperty(['details.goals']);
  });
  it('stay as they are when an update leaves them out', () => {
    const { value } = validateHabitInput({ name: 'Run' }, { partial: true, kind: 'habit' });
    expect(value).toEqual({ name: 'Run' });
  });
});
