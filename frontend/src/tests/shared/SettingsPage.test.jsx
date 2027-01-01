import { describe, expect, it } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import SettingsPage from '../../pages/shared/SettingsPage';
import { renderWithProviders } from '../renderWithProviders';
import { DEFAULT_PRIMARY, DEFAULT_SECONDARY, useThemeStore } from '../../stores/themeStore';

describe('SettingsPage', () => {
  // Runs before the Arabic test below: the language choice stays in memory between tests.
  it('picks brand colours from the presets and restores the defaults', () => {
    renderWithProviders(<SettingsPage />, { route: '/settings' });
    const [primaryPurple, secondaryPurple] = screen.getAllByRole('button', { name: '#7c3aed' });
    fireEvent.click(primaryPurple);
    expect(useThemeStore.getState().primaryColor).toBe('#7c3aed');
    expect(primaryPurple).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(secondaryPurple);
    expect(useThemeStore.getState().secondaryColor).toBe('#7c3aed');

    fireEvent.click(screen.getByRole('button', { name: /Restore default colours/ }));
    expect(useThemeStore.getState().primaryColor).toBe(DEFAULT_PRIMARY);
    expect(useThemeStore.getState().secondaryColor).toBe(DEFAULT_SECONDARY);
  });

  it('switches to dark mode and Arabic', async () => {
    renderWithProviders(<SettingsPage />, { route: '/settings' });
    fireEvent.click(screen.getByRole('button', { name: /dark/i }));
    expect(useThemeStore.getState().isDark).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /العربية/ }));
    expect(await screen.findByText('الإعدادات', { selector: 'h3' })).toBeInTheDocument();
    expect(document.documentElement.dir).toBe('rtl');
  });
});
