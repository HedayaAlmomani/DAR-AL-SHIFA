import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient } from '@tanstack/react-query';
import { AppProviders } from '../App';
import { setStoredSession } from '../contexts/session';

/**
 * Renders a page with every app provider (query client, auth, theme, i18n, antd App).
 *
 * options.route   - URL to start on, e.g. '/doctors/5'
 * options.path    - route pattern the page is mounted at, e.g. '/doctors/:id'
 * options.state   - location.state for the first entry
 * options.session - { token, role, user } to sign in before rendering
 */
export function renderWithProviders(ui, { route = '/', path, state, session } = {}) {
  if (session) setStoredSession({ token: 'test-token', ...session });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  const result = render(
    <AppProviders queryClient={queryClient}>
      <MemoryRouter initialEntries={[{ pathname: route.split('?')[0], search: route.includes('?') ? `?${route.split('?')[1]}` : '', state }]}>
        <Routes>
          <Route path={path || route.split('?')[0]} element={ui} />
          <Route path="*" element={<div data-testid="navigated-away" />} />
        </Routes>
      </MemoryRouter>
    </AppProviders>
  );
  return { ...result, queryClient };
}
