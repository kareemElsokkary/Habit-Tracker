// Thin wrapper around fetch for the move API. All requests are same-origin
// so the httpOnly session cookie is sent automatically.

export class ApiError extends Error {
  constructor(status, body) {
    super(body?.error?.message || `Request failed (${status}).`);
    this.status = status;
    this.code = body?.error?.code;
    this.fields = body?.error?.fields || {};
  }
}

let onUnauthenticated = () => {};
/** Lets the auth layer react when the session expires mid-use. */
export function setUnauthenticatedHandler(handler) {
  onUnauthenticated = handler;
}

async function request(method, path, body) {
  let response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        ...(method !== 'GET' && { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, {
      error: {
        code: 'NETWORK',
        message: 'Could not reach move. Check your connection and try again.',
      },
    });
  }
  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new ApiError(response.status, data);
    if (response.status === 401 && !path.startsWith('/auth/')) onUnauthenticated();
    throw error;
  }
  return data;
}

const query = (params) => {
  const search = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null),
  );
  const text = search.toString();
  return text ? `?${text}` : '';
};

export const api = {
  me: () => request('GET', '/auth/me'),
  register: (credentials) => request('POST', '/auth/register', credentials),
  login: (credentials) => request('POST', '/auth/login', credentials),
  logout: () => request('POST', '/auth/logout'),

  listHabits: ({ includeArchived } = {}) =>
    request('GET', `/habits${query({ includeArchived: includeArchived ? 'true' : undefined })}`),
  getHabit: (id) => request('GET', `/habits/${encodeURIComponent(id)}`),
  createHabit: (habit) => request('POST', '/habits', habit),
  updateHabit: (id, changes) => request('PATCH', `/habits/${encodeURIComponent(id)}`, changes),
  startRound: (id) => request('POST', `/habits/${encodeURIComponent(id)}/rounds`),
  deleteHabit: (id) => request('DELETE', `/habits/${encodeURIComponent(id)}`),
  archiveHabit: (id) => request('POST', `/habits/${encodeURIComponent(id)}/archive`),

  listEntries: (habitId, range = {}) =>
    request('GET', `/habits/${encodeURIComponent(habitId)}/entries${query(range)}`),
  saveEntry: (habitId, date, entry) =>
    request('PUT', `/habits/${encodeURIComponent(habitId)}/entries/${date}`, entry),
  clearEntry: (habitId, date) =>
    request('DELETE', `/habits/${encodeURIComponent(habitId)}/entries/${date}`),

  checkStep: (habitId, stepId, date) =>
    request(
      'PUT',
      `/habits/${encodeURIComponent(habitId)}/steps/${encodeURIComponent(stepId)}/checks/${date}`,
    ),
  uncheckStep: (habitId, stepId, date) =>
    request(
      'DELETE',
      `/habits/${encodeURIComponent(habitId)}/steps/${encodeURIComponent(stepId)}/checks/${date}`,
    ),

  climb: (date) => request('GET', `/climb${query({ date })}`),
  suggestIdeas: (habitId, answers) =>
    request('POST', `/habits/${encodeURIComponent(habitId)}/ideas`, answers),
  logCraving: (habitId, date, craving) =>
    request('POST', `/habits/${encodeURIComponent(habitId)}/cravings/${date}`, craving),
  getTheme: () => request('GET', '/settings/theme'),
  getLayout: () => request('GET', '/settings/layout'),
  saveLayout: (layout) => request('PUT', '/settings/layout', layout),
  saveTheme: (theme) => request('PUT', '/settings/theme', theme),
  setAmount: (habitId, date, amount) =>
    request('PUT', `/habits/${encodeURIComponent(habitId)}/amounts/${date}`, { amount }),
  setPlanItem: (habitId, itemId, body) =>
    request(
      'PUT',
      `/habits/${encodeURIComponent(habitId)}/items/${encodeURIComponent(itemId)}`,
      body,
    ),

  trackingDay: (date) => request('GET', `/tracking/${date}`),
  dashboardSummary: (range) => request('GET', `/dashboard/summary${query(range)}`),
  record: ({ status, offset } = {}) => request('GET', `/record${query({ status, offset })}`),
  listMissed: () => request('GET', '/missed'),
  resetCalendar: () => request('POST', '/calendar/reset'),
  undoCalendarReset: () => request('DELETE', '/calendar/reset'),
  calendarMonth: (month) => request('GET', `/calendar/${month}`),
};
