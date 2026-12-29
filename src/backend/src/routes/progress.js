import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';

/** Daily tracking view, dashboard summary and calendar month overview. */
export function progressRoutes({ entryService, dashboardService }) {
  const router = Router();

  // requireAuth is applied per route because this router is mounted at the
  // API root; a router-wide guard would turn unknown routes into 401s.
  router.get('/tracking/:date', requireAuth, async (req, res) => {
    res.json(await entryService.trackingDay(req.user.id, req.params.date));
  });

  router.get('/dashboard/summary', requireAuth, async (req, res) => {
    const { from, to } = req.query;
    res.json(await dashboardService.summary(req.user.id, { from, to }));
  });

  router.get('/missed', requireAuth, async (req, res) => {
    res.json({ missed: await dashboardService.missed(req.user.id) });
  });

  router.get('/record', requireAuth, async (req, res) => {
    const { status, offset } = req.query;
    res.json(await dashboardService.record(req.user.id, { status, offset }));
  });

  // Empties the calendar without touching what was recorded; DELETE undoes it.
  router.post('/calendar/reset', requireAuth, async (req, res) => {
    await dashboardService.resetCalendar(req.user.id);
    res.status(204).end();
  });
  router.delete('/calendar/reset', requireAuth, async (req, res) => {
    await dashboardService.undoCalendarReset(req.user.id);
    res.status(204).end();
  });

  router.get('/calendar/:month', requireAuth, async (req, res) => {
    res.json(await dashboardService.calendarMonth(req.user.id, req.params.month));
  });

  return router;
}
