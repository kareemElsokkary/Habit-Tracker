import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { themeTokens } from '@move/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { mockApi, renderApp, signedIn } from './utils.jsx';

const cssVar = (name) => document.documentElement.style.getPropertyValue(name);

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute('style');
});

describe('appearance', () => {
  it('previews a theme straight away and saves it to the account', async () => {
    const calls = mockApi({
      ...signedIn,
      'PUT /settings/theme': (body) => ({ status: 200, body: { theme: body } }),
    });
    renderApp('/appearance');
    await screen.findByRole('heading', { name: 'Appearance' });
    const save = screen.getByRole('button', { name: 'Save appearance' });
    expect(save).toBeDisabled(); // nothing changed yet

    await userEvent.click(screen.getByRole('radio', { name: /Sunrise energy/ }));
    await userEvent.click(screen.getByRole('radio', { name: 'Dark' }));
    const dark = themeTokens({ preset: 'sunrise' }, 'dark');
    expect(cssVar('--page')).toBe(dark['--page']);
    expect(document.documentElement.dataset.mode).toBe('dark');

    await userEvent.click(save);
    expect(await screen.findByText('Appearance saved.')).toBeInTheDocument();
    const put = calls.find((c) => c.method === 'PUT');
    expect(put.body).toEqual({ preset: 'sunrise', mode: 'dark', colors: {} });
    expect(JSON.parse(window.localStorage.getItem('move:theme')).preset).toBe('sunrise');
  });

  it('lets you pick your own colours and go back to the theme colour', async () => {
    mockApi(signedIn);
    renderApp('/appearance');
    const done = await screen.findByLabelText('Done');
    fireEvent.input(done, { target: { value: '#ff00aa' } });
    expect(cssVar('--done')).toBe('#ff00aa');
    expect(screen.getByText(/your colour/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /Use theme colour/ }));
    expect(cssVar('--done')).toBe('#b5e550');
  });

  it('goes back to the saved theme when you leave without saving', async () => {
    mockApi({
      ...signedIn,
      'GET /tracking/:date': { status: 200, body: { date: '', habits: [] } },
    });
    renderApp('/appearance');
    await userEvent.click(await screen.findByRole('radio', { name: /Move classic/ }));
    expect(cssVar('--ink')).toBe('#172b4d');
    await userEvent.click(screen.getByRole('link', { name: 'Back to Today' }));
    await waitFor(() => expect(cssVar('--ink')).toBe('#0e3b3a'));
  });
});
