import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp, resetData, setupDatabase, signedInAgent } from './helpers.js';
import request from 'supertest';

let pool;
let app;

beforeAll(async () => {
  pool = await setupDatabase();
  app = buildApp(pool);
});
beforeEach(() => resetData(pool));
afterAll(() => pool.end());

describe('theme settings', () => {
  it('starts with the default theme', async () => {
    const { agent } = await signedInAgent(app);
    const res = await agent.get('/api/v1/settings/theme');
    expect(res.status).toBe(200);
    expect(res.body.theme).toEqual({ preset: 'fresh', mode: 'light', colors: {} });
  });

  it('saves a theme for the signed-in user only', async () => {
    const { agent } = await signedInAgent(app);
    const theme = { preset: 'sunrise', mode: 'dark', colors: { primary: '#123456' } };
    const saved = await agent.put('/api/v1/settings/theme').send(theme);
    expect(saved.status).toBe(200);
    expect(saved.body.theme).toEqual(theme);
    expect((await agent.get('/api/v1/settings/theme')).body.theme).toEqual(theme);

    const other = await signedInAgent(app, 'other@example.com');
    expect((await other.agent.get('/api/v1/settings/theme')).body.theme.preset).toBe('fresh');
  });

  it('rejects invalid themes and keeps the old one', async () => {
    const { agent } = await signedInAgent(app);
    await agent.put('/api/v1/settings/theme').send({ preset: 'classic', mode: 'light' });
    const bad = await agent
      .put('/api/v1/settings/theme')
      .send({ preset: 'classic', mode: 'light', colors: { primary: 'url(evil)' } });
    expect(bad.status).toBe(400);
    expect(bad.body.error.fields).toHaveProperty('colors.primary');
    expect((await agent.get('/api/v1/settings/theme')).body.theme.preset).toBe('classic');
  });

  it('needs a signed-in user', async () => {
    expect((await request(app).get('/api/v1/settings/theme')).status).toBe(401);
    const put = await request(app)
      .put('/api/v1/settings/theme')
      .set('Content-Type', 'application/json')
      .send({ preset: 'fresh' });
    expect(put.status).toBe(401);
  });
});

describe('layout settings', () => {
  it('starts standard, saves for the signed-in user only, and refuses unknown lists', async () => {
    const { agent } = await signedInAgent(app);
    const other = await signedInAgent(app, 'other@example.com');
    const url = '/api/v1/settings/layout';
    const standard = (await agent.get(url)).body.layout;
    expect(standard).toMatchObject({ left: ['challenges', 'climb', 'progress'], hidden: [] });

    const mine = { ...standard, left: ['progress', 'climb', 'challenges'], hidden: ['calendar'] };
    expect((await agent.put(url).send(mine)).status).toBe(200);
    expect((await agent.get(url)).body.layout).toEqual(mine);
    expect((await other.agent.get(url)).body.layout).toEqual(standard);

    expect((await agent.put(url).send({ left: ['nope'] })).status).toBe(400);
    expect((await agent.get(url)).body.layout).toEqual(mine);
    expect((await request(app).get(url)).status).toBe(401);
  });
});
