import { climbFromEntries, validateHabitInput } from '@move/shared';
import { withTransaction } from '../db/pool.js';
import { HttpError, notFound, validationError } from '../lib/httpError.js';
import * as entries from '../repositories/entries.js';
import * as habits from '../repositories/habits.js';
import * as planItems from '../repositories/planItems.js';
import * as steps from '../repositories/steps.js';

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A plan's tasks, and the day its last task was done (null while tasks are open). */
function withCompletion(items) {
  const complete = items.length > 0 && items.every((i) => i.doneOn);
  return {
    items,
    completedOn: complete
      ? items
          .map((i) => i.doneOn)
          .sort()
          .at(-1)
      : null,
  };
}

export function createHabitService({ db }) {
  /**
   * Adds `steps: [{ id, title }]` to each habit, and `items` (tasks) to plans.
   * One query per kind of child row, for all habits at once.
   */
  async function withSteps(list) {
    const plans = list.filter((h) => h.kind === 'plan').map((h) => h.id);
    const [byHabit, itemsByPlan] = await Promise.all([
      steps.listStepsForHabits(
        db,
        list.map((h) => h.id),
      ),
      planItems.listItemsForHabits(db, plans),
    ]);
    return list.map((h) => ({
      ...h,
      steps: byHabit.get(h.id) ?? [],
      ...(h.kind === 'plan' && withCompletion(itemsByPlan.get(h.id) ?? [])),
    }));
  }

  const withStepsOne = async (habit) => (await withSteps([habit]))[0];

  /** Loads a habit owned by `userId` or throws 404 (also for malformed ids). */
  async function getOwnedHabit(userId, habitId) {
    if (!UUID_PATTERN.test(habitId)) throw notFound('Habit');
    const habit = await habits.findHabit(db, userId, habitId);
    if (!habit) throw notFound('Habit');
    return withStepsOne(habit);
  }

  /** Names are unique among a user's active habits, achieved ones included. */
  async function assertNameFree(client, userId, name, exceptId) {
    await habits.lockHabitNames(client, userId);
    const taken = await habits.findActiveByName(client, userId, name, exceptId);
    if (!taken) return;
    const message = taken.achieved
      ? `You already achieved “${taken.name}”. Take another round from ${taken.solution_for ? 'the Solutions tab' : 'Achievements'}, or choose a different name.`
      : `You already have “${taken.name}”. Choose a different name.`;
    throw new HttpError(409, 'NAME_TAKEN', message, { name: message });
  }

  /**
   * Keep the saved rounds in step after the habit's entries or target changed:
   * reaching the target makes the habit achieved, and undoing the day that
   * reached it opens that round again.
   */
  async function syncRounds(client, userId, habitId) {
    const habit = await habits.findHabit(client, userId, habitId);
    if (!habit || habit.kind === 'plan') return;
    const list = await entries.listEntriesAsMarked(client, userId, habitId);
    const saved = { completions: [...habit.completions], achieved: habit.achieved };
    if (saved.achieved) {
      const top = list.find((e) => e.date === saved.completions.at(-1));
      if (top?.status !== 'completed' || top.round !== habit.round) {
        saved.completions.pop();
        saved.achieved = false;
      }
    }
    const { completions, achieved } = climbFromEntries(list, habit.targetDays, saved);
    if (achieved !== habit.achieved || completions.join() !== habit.completions.join()) {
      await habits.saveRounds(client, habitId, { completions, achieved });
    }
  }

  return {
    getOwnedHabit,
    syncRounds,
    withSteps,

    async list(userId, { includeArchived }) {
      return withSteps(await habits.listHabits(db, userId, { includeArchived }));
    },

    async create(userId, input) {
      const { value, errors } = validateHabitInput(input);
      if (errors) throw validationError(errors);
      const { steps: stepList, items, ...fields } = value;
      if (fields.solutionFor) await getOwnedHabit(userId, fields.solutionFor); // own habits only
      const habit = await withTransaction(db, async (client) => {
        await assertNameFree(client, userId, fields.name);
        const created = await habits.insertHabit(client, userId, fields);
        await steps.replaceSteps(client, created.id, stepList);
        if (items) await planItems.replaceItems(client, created.id, items);
        return created;
      });
      return withStepsOne(habit);
    },

    async update(userId, habitId, input) {
      const existing = await getOwnedHabit(userId, habitId);
      const { value, errors } = validateHabitInput(input, { partial: true, kind: existing.kind });
      if (errors) throw validationError(errors);
      const { steps: stepList, items, ...fields } = value;
      const updated = await withTransaction(db, async (client) => {
        if (fields.name !== undefined && fields.name !== existing.name) {
          await assertNameFree(client, userId, fields.name, habitId);
        }
        await habits.lockHabit(client, habitId);
        const changesTarget =
          fields.targetDays !== undefined && fields.targetDays !== existing.targetDays;
        if (existing.achieved && changesTarget && !(fields.targetDays > existing.targetDays)) {
          throw validationError({
            targetDays: `You already reached ${existing.targetDays} days. Choose a bigger target.`,
          });
        }
        const row = await habits.updateHabit(client, userId, habitId, fields);
        // A reduce goal's target days follow from its plan.
        const before = existing.targetDays;
        const planChanged = existing.kind === 'reduce' && row && row.targetDays !== before;
        if (planChanged && existing.achieved && row.targetDays < before) return row;
        if (row && (changesTarget || planChanged)) {
          // A bigger target goes on with the same round: the days done so far count.
          if (row.achieved) {
            await habits.saveRounds(client, habitId, {
              completions: row.completions.slice(0, -1),
              achieved: false,
            });
          }
          await syncRounds(client, userId, habitId);
        }
        if (row && stepList !== undefined) await steps.replaceSteps(client, habitId, stepList);
        if (row && items !== undefined) await planItems.replaceItems(client, habitId, items);
        return row;
      });
      if (!updated) throw notFound('Habit');
      return getOwnedHabit(userId, habitId);
    },

    /** Take an achieved habit on again: a new round from the foot of the mountain. */
    async startRound(userId, habitId) {
      await getOwnedHabit(userId, habitId);
      await withTransaction(db, async (client) => {
        await habits.lockHabit(client, habitId);
        await syncRounds(client, userId, habitId);
        const habit = await habits.findHabit(client, userId, habitId);
        if (habit.isArchived) {
          throw new HttpError(409, 'ARCHIVED', 'Archived habits cannot be changed.');
        }
        if (!habit.achieved) {
          throw new HttpError(409, 'NOT_ACHIEVED', 'This habit’s current round is still going.');
        }
        await habits.saveRounds(client, habitId, {
          completions: habit.completions,
          achieved: false,
        });
        await syncRounds(client, userId, habitId);
      });
      return getOwnedHabit(userId, habitId);
    },

    async archive(userId, habitId) {
      await getOwnedHabit(userId, habitId);
      const archived = await habits.archiveHabit(db, userId, habitId);
      if (!archived) throw notFound('Habit');
      return withStepsOne(archived);
    },

    /** Gone for good, unlike archiving. Its solutions stay, as habits of their own. */
    async remove(userId, habitId) {
      if (!UUID_PATTERN.test(habitId)) throw notFound('Habit');
      if (!(await habits.deleteHabit(db, userId, habitId))) throw notFound('Habit');
    },
  };
}
