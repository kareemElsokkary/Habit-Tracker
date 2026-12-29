import { BAD_HABIT_EMOJIS } from './emoji.js';
import { validateProgram } from './giveup.js';
import { daysBetween, isValidDateString } from './dates.js';
import {
  GIVEUP_EMOTIONS,
  GIVEUP_SITUATIONS,
  GIVEUP_WHEN,
  KIND_KEYS,
  PLAN_CATEGORY_KEYS,
} from './kinds.js';
import { MISS_REASON_KEYS } from './missCoach.js';
import { REDUCE_EVERY_OPTIONS, round1 } from './reduce.js';
import { isScheduledOn, validateSchedule } from './schedule.js';

export const LIMITS = Object.freeze({
  habitName: 100,
  habitDescription: 500,
  reflectionText: 1000,
  email: 254,
  passwordMin: 8,
  passwordMax: 128,
  dashboardRangeDays: 366,
  targetDaysMax: 1000,
  stepTitle: 100,
  stepsMax: 10,
  planItemTitle: 120,
  planItemsMax: 50,
});

export const ENTRY_STATUSES = Object.freeze(['completed', 'missed']);

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function result(value, errors) {
  return Object.keys(errors).length > 0 ? { errors } : { value };
}

function optionalText(raw, max, label, errors, key) {
  if (raw === undefined) return undefined;
  if (raw === null) return null;
  if (typeof raw !== 'string') {
    errors[key] = `${label} must be text.`;
    return undefined;
  }
  const trimmed = raw.trim();
  if (trimmed.length > max) {
    errors[key] = `${label} must be ${max} characters or fewer.`;
    return undefined;
  }
  return trimmed === '' ? null : trimmed;
}

/** Registration: normalized email and a password within length limits. */
export function validateRegistration(input = {}) {
  const errors = {};
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  if (!email) errors.email = 'Enter your email address.';
  else if (email.length > LIMITS.email || !EMAIL_PATTERN.test(email)) {
    errors.email = 'Enter a valid email address.';
  }
  const password = typeof input.password === 'string' ? input.password : '';
  if (!password) errors.password = 'Enter a password.';
  else if (password.length < LIMITS.passwordMin) {
    errors.password = `Use at least ${LIMITS.passwordMin} characters.`;
  } else if (password.length > LIMITS.passwordMax) {
    errors.password = `Use ${LIMITS.passwordMax} characters or fewer.`;
  }
  return result({ email, password }, errors);
}

/** Login: only presence checks, so the server never hints at password rules. */
export function validateLogin(input = {}) {
  const errors = {};
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const password = typeof input.password === 'string' ? input.password : '';
  if (!email) errors.email = 'Enter your email address.';
  if (!password) errors.password = 'Enter your password.';
  else if (password.length > LIMITS.passwordMax) errors.password = 'Password is too long.';
  return result({ email, password }, errors);
}

/**
 * Habit create (all required fields) or update (`partial: true`, only the
 * provided fields are validated and returned).
 */
export function validateHabitInput(input, { partial = false, kind: existingKind } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { errors: { form: 'Habit details are missing.' } };
  }
  const errors = {};
  const value = {};

  // Category: chosen on create, fixed afterwards.
  let kind = existingKind ?? 'habit';
  if (!partial) {
    kind = input.kind ?? 'habit';
    if (!KIND_KEYS.includes(kind)) errors.kind = 'Choose a category.';
    else value.kind = kind;
  } else if (input.kind !== undefined && input.kind !== existingKind) {
    errors.kind = 'The category of a habit can’t be changed.';
  }

  if (!partial || input.name !== undefined) {
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    if (!name) errors.name = 'Give your habit a name.';
    else if (name.length > LIMITS.habitName) {
      errors.name = `Name must be ${LIMITS.habitName} characters or fewer.`;
    } else value.name = name;
  }

  const description = optionalText(
    input.description,
    LIMITS.habitDescription,
    'Description',
    errors,
    'description',
  );
  if (description !== undefined) value.description = description;
  else if (!partial && !errors.description) value.description = null;

  // Schedule: chosen for habits; fixed for the other categories.
  if (kind === 'habit') {
    if (!partial || input.schedule !== undefined) {
      const schedule = validateSchedule(input.schedule);
      if (schedule.error) errors.schedule = schedule.error;
      else value.schedule = schedule.value;
    }
  } else if (!partial) {
    value.schedule = FIXED_SCHEDULE[kind] ?? { type: 'daily' };
  }

  // Optional goal: number of completed days to reach. Empty means an ongoing habit.
  // Only habits and give-up habits have one.
  if (kind !== 'habit' && kind !== 'giveup') {
    if (!partial) value.targetDays = null;
  } else if (
    input.targetDays !== undefined &&
    input.targetDays !== null &&
    input.targetDays !== ''
  ) {
    const days = input.targetDays;
    if (!Number.isInteger(days) || days < 1 || days > LIMITS.targetDaysMax) {
      errors.targetDays = `Target must be a whole number of days from 1 to ${LIMITS.targetDaysMax}.`;
    } else value.targetDays = days;
  } else if (input.targetDays !== undefined || !partial) {
    value.targetDays = null;
  }

  // Optional steps: [{ id?, title }]. Blank rows are ignored; ids keep existing steps.
  if (kind !== 'habit') {
    if (!partial) value.steps = [];
  } else if (input.steps !== undefined || !partial) {
    const steps = validateSteps(input.steps ?? []);
    if (steps.error) errors.steps = steps.error;
    else value.steps = steps.value;
  }

  // Category details. Plain habits only have optional goals.
  if (!partial || input.details !== undefined) {
    const details = validateDetails(kind, input.details);
    if (details.errors) Object.assign(errors, details.errors);
    else value.details = details.value;
  }

  // Made in the mind coach: the habit this one is a solution for. Fixed afterwards.
  if (!partial && input.solutionFor !== undefined && input.solutionFor !== null) {
    if (typeof input.solutionFor !== 'string' || !UUID_PATTERN.test(input.solutionFor)) {
      errors.solutionFor = 'Choose one of your habits.';
    } else value.solutionFor = input.solutionFor;
  }

  // Plan tasks.
  if (kind === 'plan' && (!partial || input.items !== undefined)) {
    const items = validatePlanItems(input.items ?? []);
    if (items.error) errors.items = items.error;
    else value.items = items.value;
  }

  if (partial && Object.keys(value).length === 0 && Object.keys(errors).length === 0) {
    errors.form = 'There are no changes to save.';
  }
  return result(value, errors);
}

const FIXED_SCHEDULE = {
  giveup: { type: 'daily' },
  reduce: { type: 'daily' },
  new: { type: 'once' },
  plan: { type: 'once' },
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Steps inside a habit, in order. Returns { value } or { error }. */
export function validateSteps(input) {
  if (!Array.isArray(input)) return { error: 'Steps must be a list.' };
  const steps = [];
  for (const raw of input) {
    const step = typeof raw === 'string' ? { title: raw } : raw;
    if (
      !step ||
      typeof step !== 'object' ||
      (step.title !== undefined && typeof step.title !== 'string')
    ) {
      return { error: 'Each step needs a short description.' };
    }
    const title = (step.title ?? '').trim();
    if (!title) continue;
    if (title.length > LIMITS.stepTitle) {
      return { error: `Each step must be ${LIMITS.stepTitle} characters or fewer.` };
    }
    const id = typeof step.id === 'string' && UUID_PATTERN.test(step.id) ? step.id : null;
    steps.push({ id, title });
  }
  if (steps.length > LIMITS.stepsMax) {
    return { error: `A habit can have up to ${LIMITS.stepsMax} steps.` };
  }
  return { value: steps };
}

/**
 * Entry status and optional reflection (reason category, what got in the way,
 * plan for next time). Reflection fields only apply to missed entries, so they
 * are cleared when the status is completed.
 */
export function validateEntryInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { errors: { form: 'Entry details are missing.' } };
  }
  const errors = {};
  if (!ENTRY_STATUSES.includes(input.status)) {
    errors.status = 'Status must be completed or missed.';
  }
  const failureReason = optionalText(
    input.failureReason,
    LIMITS.reflectionText,
    'Reason',
    errors,
    'failureReason',
  );
  const recoveryStrategy = optionalText(
    input.recoveryStrategy,
    LIMITS.reflectionText,
    'Recovery strategy',
    errors,
    'recoveryStrategy',
  );
  let failureCategory = null;
  if (
    input.failureCategory !== undefined &&
    input.failureCategory !== null &&
    input.failureCategory !== ''
  ) {
    if (!MISS_REASON_KEYS.includes(input.failureCategory)) {
      errors.failureCategory = 'Pick one of the listed reasons.';
    } else failureCategory = input.failureCategory;
  }
  const missed = input.status === 'missed';
  return result(
    {
      status: input.status,
      failureCategory: missed ? failureCategory : null,
      failureReason: missed ? (failureReason ?? null) : null,
      recoveryStrategy: missed ? (recoveryStrategy ?? null) : null,
    },
    errors,
  );
}

/**
 * Whether an entry may be recorded for `date`.
 * `latestAllowedDate` is the last date considered "not in the future".
 * Returns { ok: true } or { ok: false, reason, message }.
 */
export function checkTrackable(habit, date, latestAllowedDate) {
  if (!isValidDateString(date)) {
    return { ok: false, reason: 'invalid_date', message: 'Use a valid date (YYYY-MM-DD).' };
  }
  if (habit.isArchived) {
    return { ok: false, reason: 'archived', message: 'Archived habits cannot be tracked.' };
  }
  if (daysBetween(latestAllowedDate, date) > 0) {
    return { ok: false, reason: 'future', message: 'You cannot track a date in the future.' };
  }
  // Only the day that reached the goal can still be corrected or undone.
  if (habit.achieved && date !== habit.completions?.at(-1)) {
    return {
      ok: false,
      reason: 'achieved',
      message: `Goal reached. Take another round from ${habit.solutionFor ? 'the Solutions tab' : 'Achievements'} to record it again.`,
    };
  }
  if (habit.kind === 'plan') {
    return { ok: false, reason: 'plan', message: 'Plans are tracked by ticking off their tasks.' };
  }
  if (
    habit.kind === 'new' &&
    habit.details?.tryDate &&
    daysBetween(habit.details.tryDate, date) < 0
  ) {
    return { ok: false, reason: 'not_scheduled', message: `Planned for ${habit.details.tryDate}.` };
  }
  if (!isScheduledOn(habit.schedule, date)) {
    return {
      ok: false,
      reason: 'not_scheduled',
      message: 'This habit is not scheduled on that day.',
    };
  }
  return { ok: true };
}

/** Dashboard range: valid dates, from <= to, at most LIMITS.dashboardRangeDays. */
export function validateDateRange(from, to) {
  const errors = {};
  if (!isValidDateString(from)) errors.from = 'Start date must be a valid date.';
  if (!isValidDateString(to)) errors.to = 'End date must be a valid date.';
  if (!errors.from && !errors.to) {
    const span = daysBetween(from, to);
    if (span < 0) errors.to = 'End date must be on or after the start date.';
    else if (span + 1 > LIMITS.dashboardRangeDays) {
      errors.to = `Choose a range of ${LIMITS.dashboardRangeDays} days or fewer.`;
    }
  }
  return result({ from, to }, errors);
}

// ---------------------------------------------------------------------------
// Category-specific details (habits.details JSON) and plan tasks.

const textField = (raw, max, label, errors, key, { required = false } = {}) => {
  if (raw === undefined || raw === null || raw === '') {
    if (required) errors[key] = `${label} is required.`;
    return required ? undefined : '';
  }
  if (typeof raw !== 'string') {
    errors[key] = `${label} must be text.`;
    return undefined;
  }
  const value = raw.trim();
  if (required && !value) errors[key] = `${label} is required.`;
  else if (value.length > max) errors[key] = `${label} must be ${max} characters or fewer.`;
  return value;
};

const isNumber = (n) => typeof n === 'number' && Number.isFinite(n);

/** The reasons behind a habit: up to 6 short texts; blank ones are dropped. */
function goalsField(input, errors) {
  if (!Array.isArray(input ?? [])) errors.goals = 'Goals must be a list.';
  const goals = (Array.isArray(input) ? input : [])
    .filter((g) => typeof g === 'string' && g.trim())
    .map((g) => g.trim());
  if (goals.length > 6) errors.goals = 'Add up to 6 goals.';
  else if (goals.some((g) => g.length > 120))
    errors.goals = 'Each goal must be 120 characters or fewer.';
  return goals;
}

/**
 * Validate the details for a category. Returns { value } or { errors } where
 * error keys are prefixed with "details." for the form.
 */
export function validateDetails(kind, input) {
  const d = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const errors = {};
  let value = {};

  if (kind === 'habit') {
    const goals = goalsField(d.goals, errors);
    if (goals.length > 0) value.goals = goals;
  } else if (kind === 'new') {
    if (d.tryDate !== undefined && d.tryDate !== null && d.tryDate !== '') {
      if (!isValidDateString(d.tryDate)) errors.tryDate = 'Pick a valid day.';
      else value.tryDate = d.tryDate;
    } else value.tryDate = null;
  } else if (kind === 'giveup') {
    value.badHabit = textField(d.badHabit, 100, 'The bad habit', errors, 'badHabit', {
      required: true,
    });
    value.goals = goalsField(d.goals, errors);
    const t = d.triggers && typeof d.triggers === 'object' ? d.triggers : {};
    const when = t.when ?? null;
    if (when !== null && !GIVEUP_WHEN.some((w) => w.key === when))
      errors.when = 'Pick when it happens.';
    const why = textField(t.why, 300, 'Why it happens', errors, 'why');
    const pick = (list, allowed, key) => {
      const arr = Array.isArray(list) ? list : [];
      if (!arr.every((x) => allowed.includes(x))) errors[key] = 'Pick from the listed options.';
      return [...new Set(arr.filter((x) => allowed.includes(x)))];
    };
    value.triggers = {
      when,
      why,
      emotions: pick(t.emotions, GIVEUP_EMOTIONS, 'emotions'),
      situations: pick(t.situations, GIVEUP_SITUATIONS, 'situations'),
    };
    value.place = textField(d.place, 100, 'Place', errors, 'place');
    if (d.program !== undefined && d.program !== null) {
      const program = validateProgram(d.program);
      if (program.error) errors.program = program.error;
      else value.program = program.value;
    }
  } else if (kind === 'reduce') {
    value.unit = textField(d.unit, 20, 'The unit', errors, 'unit', { required: true });
    const { start, target, step, every } = d;
    if (!isNumber(start) || start <= 0 || start > 100000) {
      errors.start = 'Enter how much you have per day now (more than 0).';
    }
    if (!isNumber(target) || target < 0) errors.target = 'Enter your goal (0 or more).';
    else if (isNumber(start) && target >= start)
      errors.target = 'Your goal must be lower than what you have now.';
    if (!isNumber(step) || step <= 0) errors.step = 'The step must be more than 0.';
    else if (isNumber(start) && isNumber(target) && step > start - target) {
      errors.step = 'The step can’t be bigger than the whole reduction.';
    }
    if (!REDUCE_EVERY_OPTIONS.includes(every)) errors.every = 'Pick how often the limit drops.';
    if (!isValidDateString(d.from)) errors.from = 'Pick the start day.';
    value = {
      unit: value.unit,
      start: isNumber(start) ? round1(start) : start,
      target: isNumber(target) ? round1(target) : target,
      step: isNumber(step) ? round1(step) : step,
      every,
      from: d.from,
    };
  } else if (kind === 'plan') {
    if (!PLAN_CATEGORY_KEYS.includes(d.category)) errors.category = 'Choose a plan category.';
    if (!isValidDateString(d.startDate)) errors.startDate = 'Pick a start date.';
    let endDate = null;
    if (d.endDate !== undefined && d.endDate !== null && d.endDate !== '') {
      if (!isValidDateString(d.endDate)) errors.endDate = 'Pick a valid finish date.';
      else if (isValidDateString(d.startDate) && daysBetween(d.startDate, d.endDate) < 0) {
        errors.endDate = 'The finish date must be on or after the start date.';
      } else endDate = d.endDate;
    }
    value = { category: d.category, startDate: d.startDate, endDate };
  }

  if ((kind === 'giveup' || kind === 'reduce') && d.emoji !== undefined && d.emoji !== null) {
    if (BAD_HABIT_EMOJIS.some((e) => e.emoji === d.emoji)) value.emoji = d.emoji;
    else errors.emoji = 'Pick one of the emojis.';
  }

  if (Object.keys(errors).length > 0) {
    return {
      errors: Object.fromEntries(Object.entries(errors).map(([k, v]) => [`details.${k}`, v])),
    };
  }
  return { value };
}

/** Plan tasks: [{ id?, title, dueDate? }] in order; blank titles are ignored. */
export function validatePlanItems(input) {
  if (!Array.isArray(input)) return { error: 'Tasks must be a list.' };
  const items = [];
  for (const raw of input) {
    if (
      !raw ||
      typeof raw !== 'object' ||
      (raw.title !== undefined && typeof raw.title !== 'string')
    ) {
      return { error: 'Each task needs a short description.' };
    }
    const title = (raw.title ?? '').trim();
    if (!title) continue;
    if (title.length > LIMITS.planItemTitle) {
      return { error: `Each task must be ${LIMITS.planItemTitle} characters or fewer.` };
    }
    let dueDate = null;
    if (raw.dueDate) {
      if (!isValidDateString(raw.dueDate)) return { error: 'Task dates must be valid dates.' };
      dueDate = raw.dueDate;
    }
    const id = typeof raw.id === 'string' && UUID_PATTERN.test(raw.id) ? raw.id : null;
    items.push({ id, title, dueDate });
  }
  if (items.length > LIMITS.planItemsMax)
    return { error: `A plan can have up to ${LIMITS.planItemsMax} tasks.` };
  return { value: items };
}
