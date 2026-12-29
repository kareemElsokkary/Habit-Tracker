import { describe, expect, it } from 'vitest';
import { KINDS, kindInfo } from '../src/kinds.js';
import { nextMilestone } from '../src/kinds.js';
import {
  daysToTarget,
  limitOn,
  limitPreview,
  nextChange,
  reachDate,
  reduceDayStatus,
  reduceTargetDays,
  suggestReducePlan,
} from '../src/reduce.js';
import { planFromTemplate, PLAN_TEMPLATES } from '../src/templates.js';
import { checkTrackable, validateHabitInput } from '../src/validation.js';

const plan = { start: 20, target: 0, step: 2, every: 3, from: '2026-12-01' };

describe('reduce maths', () => {
  it('lowers the limit step by step and never below the target', () => {
    expect(limitOn(plan, '2026-11-30')).toBe(20);
    expect(limitOn(plan, '2026-12-01')).toBe(20);
    expect(limitOn(plan, '2026-12-03')).toBe(20);
    expect(limitOn(plan, '2026-12-04')).toBe(18);
    expect(limitOn(plan, '2027-06-01')).toBe(0);
    expect(limitOn({ ...plan, step: 0.5 }, '2026-12-07')).toBe(19);
  });

  it('works out when the goal is reached and the next change', () => {
    expect(daysToTarget(plan)).toBe(30);
    expect(reduceTargetDays(plan)).toBe(31); // and one day at the goal
    expect(reduceTargetDays({})).toBeNull();
    expect(reachDate(plan)).toBe('2026-12-31');
    expect(nextChange(plan, '2026-12-02')).toEqual({ date: '2026-12-04', limit: 18 });
    expect(nextChange(plan, '2026-12-31')).toBeNull();
    expect(limitPreview(plan, '2026-12-01', 3)).toEqual([
      { date: '2026-12-01', limit: 20 },
      { date: '2026-12-04', limit: 18 },
      { date: '2026-12-07', limit: 16 },
    ]);
  });

  it('suggests a step and pace, and judges a day', () => {
    expect(suggestReducePlan(20, 0, 'fast')).toEqual({ step: 1, every: 1 });
    expect(suggestReducePlan(240, 90, 'gentle')).toEqual({ step: 15, every: 7 });
    expect(suggestReducePlan(5, 1, 'steady')).toEqual({ step: 1, every: 3 });
    expect(reduceDayStatus(3, 3)).toBe('completed');
    expect(reduceDayStatus(4, 3)).toBe('missed');
  });
});

describe('give-up milestones', () => {
  it('finds the next milestone', () => {
    expect(nextMilestone(0)).toBe(1);
    expect(nextMilestone(7)).toBe(14);
    expect(nextMilestone(90)).toBeNull();
  });
});

describe('plan templates', () => {
  it('turn into dated tasks from the start date', () => {
    const exam = planFromTemplate(PLAN_TEMPLATES[0], '2026-12-01');
    expect(exam.details).toEqual({
      category: 'study',
      startDate: '2026-12-01',
      endDate: '2026-12-15',
    });
    expect(exam.items[2]).toEqual({
      id: null,
      title: 'Summarise the first half of the topics',
      dueDate: '2026-12-05',
    });
  });
});

describe('validateHabitInput by category', () => {
  it('fixes the schedule and drops steps that do not apply', () => {
    const res = validateHabitInput({
      kind: 'giveup',
      name: 'Read instead',
      schedule: { type: 'weekdays', days: [1] },
      steps: ['x'],
      details: { badHabit: 'Scrolling' },
    });
    expect(res.value).toMatchObject({ schedule: { type: 'daily' }, steps: [], targetDays: null });
  });

  it('no longer offers "Try something new"', () => {
    expect(KINDS.map((k) => k.key)).toEqual(['habit', 'giveup', 'reduce', 'plan']);
    const res = validateHabitInput({ kind: 'new', name: 'Try padel', details: {} });
    expect(res.errors).toHaveProperty('kind');
    expect(kindInfo('new').label).toBe('Try something new'); // for existing ones
  });

  it('validates give-up details', () => {
    const ok = validateHabitInput({
      kind: 'giveup',
      name: 'Read instead',
      targetDays: 30,
      details: {
        badHabit: ' Scrolling ',
        goals: ['Sleep better', ' '],
        triggers: { when: 'night', why: 'Bored', emotions: ['Bored'], situations: ['Before bed'] },
        place: 'Bed',
      },
    });
    expect(ok.value.schedule).toEqual({ type: 'daily' });
    expect(ok.value.details).toEqual({
      badHabit: 'Scrolling',
      goals: ['Sleep better'],
      triggers: { when: 'night', why: 'Bored', emotions: ['Bored'], situations: ['Before bed'] },
      place: 'Bed',
    });
    const bad = validateHabitInput({
      kind: 'giveup',
      name: 'X',
      details: { badHabit: '', triggers: { when: 'noon', emotions: ['Hungry'] } },
    });
    expect(Object.keys(bad.errors).sort()).toEqual([
      'details.badHabit',
      'details.emotions',
      'details.when',
    ]);
  });

  it('validates reduce details', () => {
    const base = { kind: 'reduce', name: 'Coffee' };
    const ok = validateHabitInput({
      ...base,
      details: { unit: 'cups', start: 5, target: 1, step: 1, every: 3, from: '2026-12-01' },
    });
    expect(ok.value.details).toEqual({
      unit: 'cups',
      start: 5,
      target: 1,
      step: 1,
      every: 3,
      from: '2026-12-01',
    });
    const bad = validateHabitInput({
      ...base,
      details: { unit: '', start: 5, target: 6, step: 0, every: 5, from: 'x' },
    });
    expect(Object.keys(bad.errors).sort()).toEqual([
      'details.every',
      'details.from',
      'details.step',
      'details.target',
      'details.unit',
    ]);
  });

  it('validates plan details and tasks', () => {
    const ok = validateHabitInput({
      kind: 'plan',
      name: 'Trip',
      details: { category: 'holiday', startDate: '2026-12-01', endDate: '2026-12-20' },
      items: [{ title: 'Book flights', dueDate: '2026-12-03' }, { title: ' ' }, { title: 'Pack' }],
    });
    expect(ok.value.items).toEqual([
      { id: null, title: 'Book flights', dueDate: '2026-12-03' },
      { id: null, title: 'Pack', dueDate: null },
    ]);
    const bad = validateHabitInput({
      kind: 'plan',
      name: 'Trip',
      details: { category: 'space', startDate: '2026-12-10', endDate: '2026-12-01' },
      items: [{ title: 'x'.repeat(121) }],
    });
    expect(Object.keys(bad.errors).sort()).toEqual([
      'details.category',
      'details.endDate',
      'items',
    ]);
  });

  it('rejects an unknown category and changing it later', () => {
    expect(validateHabitInput({ kind: 'dream', name: 'X' }).errors.kind).toBeTruthy();
    expect(
      validateHabitInput({ kind: 'plan' }, { partial: true, kind: 'habit' }).errors.kind,
    ).toBeTruthy();
    expect(
      validateHabitInput({ name: 'New name' }, { partial: true, kind: 'reduce' }).value,
    ).toEqual({
      name: 'New name',
    });
  });
});

describe('checkTrackable by category', () => {
  const today = '2026-12-18';
  it('plans are tracked by tasks, new things from their day on', () => {
    expect(checkTrackable({ kind: 'plan', schedule: { type: 'once' } }, today, today).reason).toBe(
      'plan',
    );
    const newThing = {
      kind: 'new',
      schedule: { type: 'once' },
      details: { tryDate: '2026-12-20' },
    };
    expect(checkTrackable(newThing, today, '2026-12-25').reason).toBe('not_scheduled');
    expect(checkTrackable(newThing, '2026-12-21', '2026-12-25').ok).toBe(true);
    expect(
      checkTrackable(
        { kind: 'new', schedule: { type: 'once' }, details: { tryDate: null } },
        today,
        today,
      ).ok,
    ).toBe(true);
  });
});
