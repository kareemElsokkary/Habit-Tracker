import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp, resetData, setupDatabase } from './helpers.js';

let pool;
let app;

beforeAll(async () => {
  pool = await setupDatabase();
  app = buildApp(pool);
});
beforeEach(() => resetData(pool));
afterAll(() => pool.end());

const credentials = { email: 'Ana@Example.com', password: 'correct horse' };

describe('POST /auth/register', () => {
  it('creates an account, normalizes the email and starts a session', async () => {
    const agent = request.agent(app);
    const res = await agent.post('/api/v1/auth/register').send(credentials);
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ email: 'ana@example.com' });
    expect(res.body.user).not.toHaveProperty('passwordHash');

    const cookie = res.headers['set-cookie'][0];
    expect(cookie).toMatch(/^move_session=/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);

    const me = await agent.get('/api/v1/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('ana@example.com');
  });

  it('stores a password hash, never the password', async () => {
    await request(app).post('/api/v1/auth/register').send(credentials);
    const { rows } = await pool.query('SELECT password_hash FROM users');
    expect(rows[0].password_hash).toMatch(/^scrypt\$/);
    expect(rows[0].password_hash).not.toContain(credentials.password);
  });

  it('rejects invalid input with field errors', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: 'bad', password: 'short' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(Object.keys(res.body.error.fields).sort()).toEqual(['email', 'password']);
  });

  it('rejects a duplicate email regardless of case', async () => {
    await request(app).post('/api/v1/auth/register').send(credentials);
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ ...credentials, email: 'ANA@example.com' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });
});

describe('POST /auth/login and /auth/logout', () => {
  beforeEach(() => request(app).post('/api/v1/auth/register').send(credentials));

  it('logs in with correct credentials', async () => {
    const agent = request.agent(app);
    const res = await agent
      .post('/api/v1/auth/login')
      .send({ email: 'ana@example.com', password: 'correct horse' });
    expect(res.status).toBe(200);
    expect((await agent.get('/api/v1/auth/me')).status).toBe(200);
  });

  it('rejects a wrong password and an unknown email with the same message', async () => {
    const wrong = await request(app)
      .post('/api/v1/auth/login')
      .send({ ...credentials, password: 'nope nope' });
    const unknown = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'x@y.co', password: 'nope nope' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
    expect(wrong.headers['set-cookie']).toBeUndefined();
  });

  it('logout ends the session server-side', async () => {
    const agent = request.agent(app);
    await agent.post('/api/v1/auth/login').send(credentials);
    const cookie = (await pool.query('SELECT count(*)::int AS n FROM sessions')).rows[0].n;
    expect(cookie).toBe(2); // one from register, one from login

    const res = await agent.post('/api/v1/auth/logout').set('Content-Type', 'application/json');
    expect(res.status).toBe(204);
    expect((await agent.get('/api/v1/auth/me')).status).toBe(401);
  });

  it('rejects expired sessions', async () => {
    const agent = request.agent(app);
    await agent.post('/api/v1/auth/login').send(credentials);
    await pool.query(`UPDATE sessions SET expires_at = now() - interval '1 minute'`);
    expect((await agent.get('/api/v1/auth/me')).status).toBe(401);
  });

  it('rejects forged session cookies', async () => {
    const res = await request(app).get('/api/v1/auth/me').set('Cookie', 'move_session=forged');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });
});

describe('request hardening', () => {
  it('rate-limits repeated auth attempts', async () => {
    const limited = buildApp(pool, { authRateLimit: 2 });
    const attempt = () =>
      request(limited).post('/api/v1/auth/login').send({ email: 'a@b.co', password: 'x' });
    await attempt();
    await attempt();
    const res = await attempt();
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('TOO_MANY_REQUESTS');
  });

  it('rejects writes that are not JSON (CSRF defence)', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .type('form')
      .send('email=a@b.co&password=x');
    expect(res.status).toBe(415);
  });

  it('returns a clean error for malformed JSON', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  it('returns JSON 404 for unknown API routes and sets security headers', async () => {
    const res = await request(app).get('/api/v1/nope');
    expect(res.status).toBe(404);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['cache-control']).toBe('no-store');
  });
});
