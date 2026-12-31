import { describe, expect, it } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import SettingsPage from '../../pages/shared/SettingsPage';
import { renderWithProviders } from '../renderWithProviders';
import { useThemeStore } from '../../stores/themeStore';

describe('SettingsPage', () => {
  it('switches to dark mode and Arabic', async () => {
    renderWithProviders(<SettingsPage />, { route: '/settings' });
    fireEvent.click(screen.getByRole('button', { name: /dark/i }));
    expect(useThemeStore.getState().isDark).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /العربية/ }));
    expect(await screen.findByText('الإعدادات', { selector: 'h3' })).toBeInTheDocument();
    expect(document.documentElement.dir).toBe('rtl');
  });
});
