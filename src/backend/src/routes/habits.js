import { HttpError } from '../lib/httpError.js';
import { rateLimit } from 'express-rate-limit';
import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';

export function habitRoutes({ habitService, entryService, ideaService, config }) {
  const router = Router();
  router.use(requireAuth);

  router.get('/', async (req, res) => {
    const includeArchived = req.query.includeArchived === 'true';
    res.json({ habits: await habitService.list(req.user.id, { includeArchived }) });
  });

  router.post('/', async (req, res) => {
    res.status(201).json({ habit: await habitService.create(req.user.id, req.body) });
  });

  router.get('/:habitId', async (req, res) => {
    res.json({ habit: await habitService.getOwnedHabit(req.user.id, req.params.habitId) });
  });

  router.patch('/:habitId', async (req, res) => {
    res.json({ habit: await habitService.update(req.user.id, req.params.habitId, req.body) });
  });

  router.post('/:habitId/archive', async (req, res) => {
    res.json({ habit: await habitService.archive(req.user.id, req.params.habitId) });
  });

  router.delete('/:habitId', async (req, res) => {
    await habitService.remove(req.user.id, req.params.habitId);
    res.status(204).end();
  });

  // Take an achieved habit on again.
  router.post('/:habitId/rounds', async (req, res) => {
    res.json({ habit: await habitService.startRound(req.user.id, req.params.habitId) });
  });

  router.get('/:habitId/entries', async (req, res) => {
    const { from, to } = req.query;
    res.json({
      entries: await entryService.listForHabit(req.user.id, req.params.habitId, { from, to }),
    });
  });

  router.put('/:habitId/entries/:date', async (req, res) => {
    const { entry, created } = await entryService.upsert(
      req.user.id,
      req.params.habitId,
      req.params.date,
      req.body,
    );
    res.status(created ? 201 : 200).json({ entry });
  });

  router.delete('/:habitId/entries/:date', async (req, res) => {
    const deleted = await entryService.remove(req.user.id, req.params.habitId, req.params.date);
    res.status(deleted ? 204 : 404).end();
  });

  // Reduce goals: the amount for a day.
  router.put('/:habitId/amounts/:date', async (req, res) => {
    const { habitId, date } = req.params;
    res.json(await entryService.setReduceAmount(req.user.id, habitId, date, req.body));
  });

  // Mind coach: AI ideas after a miss. Limited per user because each call costs money.
  const ideasLimit = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: config.aiRateLimit ?? 20,
    keyGenerator: (req) => req.user.id,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, _res, next) =>
      next(new HttpError(429, 'RATE_LIMITED', 'That’s a lot of ideas. Try the AI again later.')),
  });
  router.post('/:habitId/ideas', ideasLimit, async (req, res) => {
    const facts = await entryService.missFacts(req.user.id, req.params.habitId, req.body);
    res.json(await ideaService.suggest(facts));
  });

  // Give-up habits: a craving resisted on a day.
  router.post('/:habitId/cravings/:date', async (req, res) => {
    const { habitId, date } = req.params;
    res.status(201).json({
      craving: await entryService.logCraving(req.user.id, habitId, date, req.body),
    });
  });

  // Plans: tick or untick a task.
  router.put('/:habitId/items/:itemId', async (req, res) => {
    const { habitId, itemId } = req.params;
    res.json({ item: await entryService.setPlanItem(req.user.id, habitId, itemId, req.body) });
  });

  router.put('/:habitId/steps/:stepId/checks/:date', async (req, res) => {
    const { habitId, stepId, date } = req.params;
    res.json(await entryService.setStepCheck(req.user.id, habitId, stepId, date, true));
  });

  router.delete('/:habitId/steps/:stepId/checks/:date', async (req, res) => {
    const { habitId, stepId, date } = req.params;
    res.json(await entryService.setStepCheck(req.user.id, habitId, stepId, date, false));
  });

  return router;
}
