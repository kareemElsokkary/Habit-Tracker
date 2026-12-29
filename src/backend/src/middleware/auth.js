import { unauthenticated } from '../lib/httpError.js';

export const SESSION_COOKIE = 'move_session';

export function readSessionToken(req) {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    if (part.slice(0, index).trim() === SESSION_COOKIE) {
      const value = part.slice(index + 1).trim();
      return value || null;
    }
  }
  return null;
}

/** Attaches req.user when a valid session cookie is present. */
export function loadUser(authService) {
  return async (req, _res, next) => {
    req.sessionToken = readSessionToken(req);
    req.user = await authService.userForToken(req.sessionToken);
    next();
  };
}

export function requireAuth(req, _res, next) {
  if (!req.user) return next(unauthenticated());
  next();
}
