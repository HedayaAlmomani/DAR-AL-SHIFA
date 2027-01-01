import { describe, expect, it } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import UserMenu from '../../components/common/UserMenu';
import { renderWithProviders } from '../renderWithProviders';

const session = { role: 'doctor', user: { id: 10, firstName: 'Khaled', lastName: 'Mansour' } };

describe('UserMenu', () => {
  it('shows the dashboard header chip and its menu', async () => {
    renderWithProviders(<UserMenu chip />, { route: '/doctor/dashboard', session });
    const trigger = screen.getByRole('button', { name: 'Khaled Mansour' });
    expect(trigger).toHaveClass('user-menu--chip');
    expect(trigger.querySelector('.user-menu__caret')).not.toBeNull();
    expect(trigger.querySelector('.ant-avatar-square')).not.toBeNull();
    expect(screen.getByText('Doctor')).toBeInTheDocument();

    fireEvent.click(trigger);
    const menu = await screen.findByRole('menu');
    expect(menu.closest('.user-menu-dropdown')).not.toBeNull();
    expect(screen.getByRole('menuitem', { name: /Settings/ })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Log out/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('menuitem', { name: /Profile/ }));
    expect(await screen.findByTestId('navigated-away')).toBeInTheDocument();
  });

  it('keeps the plain style elsewhere (public site header)', () => {
    renderWithProviders(<UserMenu compact showDashboard />, { route: '/', session });
    const trigger = screen.getByRole('button', { name: 'Khaled Mansour' });
    expect(trigger).not.toHaveClass('user-menu--chip');
    expect(trigger.querySelector('.user-menu__caret')).toBeNull();
    expect(trigger.querySelector('.ant-avatar-circle')).not.toBeNull();
  });
});
