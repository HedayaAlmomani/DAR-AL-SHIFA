import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configure, fireEvent, screen, waitFor, within } from '@testing-library/react';
import DeleteAccountPage from '../../pages/account/DeleteAccountPage';
import { renderWithProviders } from '../renderWithProviders';
import { accountApi } from '../../services/account';

// Shared CI machines can be slow: give async queries more room than the 1s default.
configure({ asyncUtilTimeout: 5000 });

vi.mock('../../services/account', async (importOriginal) => ({
  ...(await importOriginal()),
  accountApi: { deletePatientAccount: vi.fn() },
}));

const navigateSpy = vi.fn();
vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useNavigate: () => {
      const navigate = actual.useNavigate();
      return (...args) => {
        navigateSpy(...args);
        return navigate(...args);
      };
    },
  };
});

const session = { role: 'patient', user: { id: 1, firstName: 'John', email: 'john@test.com' } };
const renderPage = () => renderWithProviders(<DeleteAccountPage />, { route: '/patient/acc-delete', session });
const openConfirm = async () => {
  fireEvent.click(screen.getByRole('button', { name: /Request Account Deletion/ }));
  return screen.findByRole('dialog');
};

describe('DeleteAccountPage', () => {
  beforeEach(() => vi.clearAllMocks());

  it('explains what deletion does', () => {
    renderPage();
    expect(screen.getByText('Are you sure you want to delete your account?')).toBeInTheDocument();
    expect(screen.getByText('All your data will be permanently erased.')).toBeInTheDocument();
    expect(screen.getByText('You will be logged out and unable to log in again.')).toBeInTheDocument();
    expect(screen.getByText(/upcoming appointments will be cancelled/)).toBeInTheDocument();
    expect(screen.getByText('Once deleted, you will be logged out and cannot regain access.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Back to profile/ }));
    expect(navigateSpy).toHaveBeenCalledWith('/patient/profile');
  });

  it('asks for confirmation and does nothing on cancel', async () => {
    renderPage();
    const dialog = await openConfirm();
    expect(within(dialog).getAllByText('Confirm Account Deletion').length).toBeGreaterThan(0);
    expect(within(dialog).getByText('This action is irreversible.')).toBeInTheDocument();
    expect(within(dialog).getByText('All your data will be deleted.')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    // The close animation never finishes in jsdom, so check the outcome rather than the DOM.
    await new Promise((r) => setTimeout(r, 300));
    expect(accountApi.deletePatientAccount).not.toHaveBeenCalled();
    expect(localStorage.getItem('token')).toBe('test-token');
  });

  it('deletes the account, signs out and goes to the home page', async () => {
    accountApi.deletePatientAccount.mockResolvedValueOnce({ success: true, message: 'Account deleted successfully.' });
    renderPage();
    const dialog = await openConfirm();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(accountApi.deletePatientAccount).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(navigateSpy).toHaveBeenCalledWith('/', { replace: true }));
    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('role')).toBeNull();
    expect(await screen.findByText('Your account has been deleted.')).toBeInTheDocument();
  });

  it('keeps the session and shows the error when deletion fails', async () => {
    accountApi.deletePatientAccount.mockRejectedValueOnce(
      Object.assign(new Error('x'), { response: { status: 500, data: { message: 'Something went wrong. Please try again.' } } })
    );
    renderPage();
    const dialog = await openConfirm();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Something went wrong. Please try again.')).toBeInTheDocument();
    expect(localStorage.getItem('token')).toBe('test-token');
    expect(navigateSpy).not.toHaveBeenCalled();
  });
});
