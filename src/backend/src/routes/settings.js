import { normalizeLayout, normalizeTheme, validateLayout, validateTheme } from '@move/shared';
import { Router } from 'express';
import { validationError } from '../lib/httpError.js';
import { requireAuth } from '../middleware/auth.js';

/** The signed-in user's own settings. Each query is scoped to req.user.id. */
export function settingsRoutes({ db }) {
  const router = Router();

  router.get('/theme', requireAuth, async (req, res) => {
    const { rows } = await db.query('SELECT theme FROM users WHERE id = $1', [req.user.id]);
    res.json({ theme: normalizeTheme(rows[0]?.theme) });
  });

  router.put('/theme', requireAuth, async (req, res) => {
    const { value, errors } = validateTheme(req.body);
    if (errors) throw validationError(errors);
    await db.query('UPDATE users SET theme = $2 WHERE id = $1', [
      req.user.id,
      JSON.stringify(value),
    ]);
    res.json({ theme: value });
  });

  // Which side lists show, and in what order.
  router.get('/layout', requireAuth, async (req, res) => {
    const { rows } = await db.query('SELECT layout FROM users WHERE id = $1', [req.user.id]);
    res.json({ layout: normalizeLayout(rows[0]?.layout) });
  });

  router.put('/layout', requireAuth, async (req, res) => {
    const { value, errors } = validateLayout(req.body);
    if (errors) throw validationError(errors);
    await db.query('UPDATE users SET layout = $2 WHERE id = $1', [
      req.user.id,
      JSON.stringify(value),
    ]);
    res.json({ layout: value });
  });

  return router;
}
