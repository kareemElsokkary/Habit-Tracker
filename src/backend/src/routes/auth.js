import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { HttpError } from '../lib/httpError.js';
import { requireAuth, SESSION_COOKIE } from '../middleware/auth.js';

export function authRoutes({ authService, config }) {
  const router = Router();

  const cookieOptions = {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.cookieSecure,
    path: '/',
  };

  const setSessionCookie = (res, session) =>
    res.cookie(SESSION_COOKIE, session.token, { ...cookieOptions, expires: session.expiresAt });

  // Slows down password guessing and mass sign-ups from one address.
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: config.authRateLimit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) =>
      next(
        new HttpError(
          429,
          'TOO_MANY_REQUESTS',
          'Too many attempts. Please wait a few minutes and try again.',
        ),
      ),
  });

  router.post('/register', authLimiter, async (req, res) => {
    const { user, session } = await authService.register(req.body);
    setSessionCookie(res, session);
    res.status(201).json({ user });
  });

  router.post('/login', authLimiter, async (req, res) => {
    const { user, session } = await authService.login(req.body);
    setSessionCookie(res, session);
    res.json({ user });
  });

  router.post('/logout', async (req, res) => {
    await authService.logout(req.sessionToken);
    res.clearCookie(SESSION_COOKIE, cookieOptions);
    res.status(204).end();
  });

  router.get('/me', requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  return router;
}
