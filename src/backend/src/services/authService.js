import { validateLogin, validateRegistration } from '@move/shared';
import {
  generateSessionToken,
  getDummyHash,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from '../lib/crypto.js';
import { HttpError, validationError } from '../lib/httpError.js';
import * as sessions from '../repositories/sessions.js';
import * as users from '../repositories/users.js';

export function createAuthService({ db, sessionTtlDays }) {
  async function startSession(userId) {
    const token = generateSessionToken();
    const expiresAt = new Date(Date.now() + sessionTtlDays * 24 * 60 * 60 * 1000);
    await sessions.createSession(db, { tokenHash: hashSessionToken(token), userId, expiresAt });
    return { token, expiresAt };
  }

  return {
    async register(input) {
      const { value, errors } = validateRegistration(input);
      if (errors) throw validationError(errors);
      const user = await users.createUser(db, {
        email: value.email,
        passwordHash: await hashPassword(value.password),
      });
      if (!user) {
        throw new HttpError(409, 'EMAIL_TAKEN', 'An account with this email already exists.', {
          email: 'An account with this email already exists.',
        });
      }
      return { user, session: await startSession(user.id) };
    },

    async login(input) {
      const { value, errors } = validateLogin(input);
      if (errors) throw validationError(errors);
      const record = await users.findUserCredentialsByEmail(db, value.email);
      // Always run a hash comparison so response time doesn't reveal whether the email exists.
      const ok = await verifyPassword(
        value.password,
        record?.passwordHash ?? (await getDummyHash()),
      );
      if (!record || !ok) {
        throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
      }
      await sessions.deleteExpiredSessions(db);
      const { passwordHash: _omit, ...user } = record;
      return { user, session: await startSession(user.id) };
    },

    async logout(token) {
      if (token) await sessions.deleteSession(db, hashSessionToken(token));
    },

    async userForToken(token) {
      if (!token) return null;
      return sessions.findSessionUser(db, hashSessionToken(token));
    },
  };
}
