# Security and privacy review: MVP (T-014)

Reviewed: 18 Dec 2026, against AGENTS.md §5 and ARCHITECTURE.md §7.

## Controls in place, with the tests that verify them

| Area                | Control                                                                                                                                                                                                                    | Verified by                                                   |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Passwords           | Hashed with Node's built-in `scrypt` (N=16384, r=8, p=1, random 16-byte salt). Compared with `timingSafeEqual`. Never returned or logged.                                                                                  | `auth.test.js`: stores a hash, never the password             |
| Account enumeration | Wrong password and unknown email return the same `401`. A dummy hash comparison equalizes response timing.                                                                                                                 | `auth.test.js`                                                |
| Sessions            | 256-bit random token in an `HttpOnly`, `SameSite=Lax` cookie (`Secure` in production). Only the token's SHA-256 is stored. Sessions expire after 14 days (configurable). Logout deletes the session server-side.           | `auth.test.js`: logout, expired, forged                       |
| Brute force         | `express-rate-limit`: 20 register/login attempts per IP per 15 minutes (configurable)                                                                                                                                      | `auth.test.js`                                                |
| CSRF                | SameSite cookie, plus a JSON content type required on all writes. No CORS is enabled.                                                                                                                                      | `auth.test.js` (415)                                          |
| Authorization       | Every habit and entry query is scoped by `user_id` in SQL. Foreign resources return the same `404` as missing ones.                                                                                                        | `habits.test.js`, `entries.test.js`, `dashboard.test.js`, e2e |
| Injection           | Only parameterized queries. Dynamic `UPDATE` column names come from a fixed allow-list.                                                                                                                                    | Code review                                                   |
| Input validation    | Shared validators run on the server for every write, and in the UI for usability. Database `CHECK` and `UNIQUE` constraints back them up. 16 KB body limit.                                                                | Shared unit tests and API tests                               |
| Duplicate entries   | `UNIQUE (habit_id, entry_date)` plus `INSERT … ON CONFLICT DO UPDATE`                                                                                                                                                      | `entries.test.js` (concurrent submissions)                    |
| Headers             | `helmet`: CSP `default-src 'self'`, nosniff, frame-ancestors, HSTS, no-referrer. API responses are `Cache-Control: no-store`.                                                                                              | `auth.test.js`                                                |
| Logging             | Only the method, path and stack trace of unexpected errors. No request bodies, passwords, tokens or reflection text.                                                                                                       | Code review                                                   |
| Secrets             | All configuration comes from environment variables. `.env` is git-ignored, and `.env.example` holds placeholders only.                                                                                                     | Code review                                                   |
| Third parties       | No analytics. One AI provider since Dec 2026 (Anthropic, optional): called by the server only when the user presses "AI suggestion", which says what is sent; texts and the key are never logged. The font is self-hosted. | Code review                                                   |
| Dependencies        | `npm audit --omit=dev`: 0 known vulnerabilities at review time                                                                                                                                                             | `npm audit`                                                   |

## Known limitations and follow-ups (not blocking the MVP)

1. **No password reset or email verification.** These need an email provider. Until then, accounts can't be recovered.
2. **Rate limiting is in-memory and per process.** Use a shared store (for example Redis) if you run more than one instance, and set `TRUST_PROXY=true` behind a proxy so limits apply per client IP.
3. **No account deletion or data export** yet. Consider both before a public launch (GDPR).
4. **Sessions are not rotated or revoked when a password changes.** There is no password change feature yet.
5. **Expired sessions are purged only when someone logs in.** A scheduled cleanup would keep the table small.
6. **HTTPS is the deployer's responsibility.** Set `NODE_ENV=production` (or `COOKIE_SECURE=true`) when serving over TLS.
7. **Error logs include PostgreSQL error messages.** These can contain constraint details for unexpected database errors. The known paths, such as duplicate emails, are handled before they reach the log.
