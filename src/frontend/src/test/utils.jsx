import { climbFromEntries } from '@move/shared';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { App } from '../App.jsx';

/**
 * Mocks fetch with a route table: { 'GET /auth/me': response | (body) => response }.
 * A response is { status, body }. Unmatched requests fail the test loudly.
 */
export function mockApi(routes) {
  const calls = [];
  const fetchMock = vi.fn(async (url, options = {}) => {
    const method = options.method || 'GET';
    const path = url.replace('/api/v1', '').split('?')[0];
    const body = options.body ? JSON.parse(options.body) : undefined;
    calls.push({ method, path, url, body });
    const key = Object.keys(routes).find((k) => {
      const [m, p] = k.split(' ');
      return m === method && new RegExp(`^${p.replace(/:[^/]+/g, '[^/]+')}$`).test(path);
    });
    if (!key) throw new Error(`Unmocked request: ${method} ${url}`);
    const route = routes[key];
    const res = typeof route === 'function' ? route(body, url) : route;
    return {
      ok: res.status < 400,
      status: res.status,
      json: async () => res.body,
    };
  });
  vi.stubGlobal('fetch', fetchMock);
  return calls;
}

export const emptyCalendar = (url) => {
  const month = url.split('/').pop();
  const [y, m] = month.split('-').map(Number);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    status: 200,
    body: {
      month,
      days: Array.from({ length: count }, (_, i) => ({
        date: `${month}-${String(i + 1).padStart(2, '0')}`,
        completed: 0,
        missed: 0,
      })),
      totals: { completed: 0, missed: 0, tracked: 0, completionRate: null },
    },
  };
};

export const signedIn = {
  'GET /auth/me': { status: 200, body: { user: { id: 'u1', email: 'ana@example.com' } } },
  'GET /calendar/:month': (_body, url) => emptyCalendar(url),
  'GET /missed': { status: 200, body: { missed: [] } },
  'GET /record': { status: 200, body: { total: 0, entries: [] } },
  'GET /climb': { status: 200, body: { climbs: [] } },
  'GET /settings/layout': { status: 200, body: { layout: null } },
  'GET /settings/theme': {
    status: 200,
    body: { theme: { preset: 'fresh', mode: 'light', colors: {} } },
  },
};
export const signedOut = {
  'GET /auth/me': {
    status: 401,
    body: { error: { code: 'UNAUTHENTICATED', message: 'Please sign in.' } },
  },
};

export function renderApp(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

/** A climb as the API sends it, from n done days (and optional misses). */
export const climbOf = (habitId, name, done, { missed = 0, targetDays = null, saved } = {}) => ({
  habitId,
  name,
  kind: 'habit',
  ...climbFromEntries(
    [
      ...Array.from({ length: done }, (_, i) => ({
        status: 'completed',
        date: `2026-11-${String(i + 1).padStart(2, '0')}`,
        round: 1 + (saved?.completions.filter((d) => Number(d.slice(-2)) <= i).length ?? 0),
      })),
      ...Array.from({ length: missed }, () => ({ status: 'missed', date: '2026-12-01' })),
    ],
    targetDays,
    saved,
  ),
});
