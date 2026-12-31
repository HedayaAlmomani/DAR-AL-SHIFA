import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configure, fireEvent, screen, waitFor, within } from '@testing-library/react';
import AuditLogsPage from '../../pages/admin/AuditLogsPage';
import { renderWithProviders } from '../renderWithProviders';
import { adminApi } from '../../services/admin';
import { setViewportWidth, superAdmin } from './adminTestUtils';

configure({ asyncUtilTimeout: 5000 });

vi.mock('../../services/admin', async (importOriginal) => {
  const actual = await importOriginal();
  const { mockAdminApi } = await import('./adminTestUtils');
  return { ...actual, adminApi: mockAdminApi() };
});

const logs = [
  { id: 1, actorType: 'ADMIN', actorName: 'admin@x.com', action: 'DOCTOR_APPROVED', targetType: 'Doctor', targetId: 5, details: 'Dr. A approved', createdAt: '2026-06-01T10:00:00.000Z' },
  { id: 2, actorType: 'PATIENT', actorName: null, action: 'PAYMENT_REFUNDED', targetType: 'Payment', targetId: 9, details: 'refunded', createdAt: '2026-06-02T10:00:00.000Z' },
  { id: 3, actorType: 'SYSTEM', actorName: null, action: 'SOMETHING_NEW', targetType: null, targetId: null, details: null, createdAt: '2026-06-03T10:00:00.000Z' },
];

const renderPage = () => renderWithProviders(<AuditLogsPage />, { route: '/admin/audit-logs', session: superAdmin });
const lastCall = () => adminApi.auditLogs.mock.calls.at(-1)[0];
// Scoped queries: whole-document role queries are slow on antd's large DOM.
const button = (text) => screen.getByText(text).closest('button');

describe('AuditLogsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setViewportWidth(1440);
    adminApi.auditLogs.mockResolvedValue({ success: true, logs });
  });

  it('loads and renders readable, colour-coded rows', async () => {
    renderPage();
    expect(await screen.findByText('DOCTOR_APPROVED')).toBeInTheDocument();
    expect(screen.getByText('Doctor approved')).toBeInTheDocument();
    expect(screen.getByText('PAYMENT_REFUNDED')).toBeInTheDocument();
    expect(screen.getByText('Payment refunded')).toBeInTheDocument();
    // Unknown codes fall back to a readable label.
    expect(screen.getByText('Something new')).toBeInTheDocument();
    expect(screen.getByText('Doctor #5')).toBeInTheDocument();
    expect(screen.getByText('Payment #9')).toBeInTheDocument();
    expect(screen.getByText('admin@x.com')).toBeInTheDocument();
    expect(screen.getByText('Dr. A approved')).toBeInTheDocument();
    expect(adminApi.auditLogs).toHaveBeenCalledWith({ actorType: '', action: '', take: 100 });
    // Colour per verb.
    expect(screen.getByText('Doctor approved').closest('.ant-tag')).toHaveClass('ant-tag-green');
    expect(screen.getByText('Payment refunded').closest('.ant-tag')).toHaveClass('ant-tag-purple');
  });

  it('filters by actor type immediately', async () => {
    renderPage();
    await screen.findByText('DOCTOR_APPROVED');
    fireEvent.mouseDown(screen.getByLabelText('Filter by actor'));
    fireEvent.click(await screen.findByTitle('Admin'));
    await waitFor(() => expect(lastCall()).toEqual({ actorType: 'ADMIN', action: '', take: 100 }));
  });

  it('filters by action text when Filter is pressed, and resets', async () => {
    renderPage();
    await screen.findByText('DOCTOR_APPROVED');
    fireEvent.change(screen.getByLabelText('Filter by action'), { target: { value: 'PAYMENT_REFUNDED' } });
    expect(lastCall().action).toBe('');
    fireEvent.click(button('Filter'));
    await waitFor(() => expect(lastCall()).toEqual({ actorType: '', action: 'PAYMENT_REFUNDED', take: 100 }));

    fireEvent.click(screen.getByLabelText('Reset'));
    await waitFor(() => expect(lastCall()).toEqual({ actorType: '', action: '', take: 100 }));
    expect(screen.getByLabelText('Filter by action')).toHaveValue('');
  });

  it('filters by clicking an action tag in the table', async () => {
    renderPage();
    const tag = await screen.findByText('Payment refunded');
    fireEvent.click(tag.closest('button'));
    await waitFor(() => expect(lastCall().action).toBe('PAYMENT_REFUNDED'));
    expect(screen.getByLabelText('Filter by action')).toHaveValue('PAYMENT_REFUNDED');
  });

  it('shows the empty state for filters without matches', async () => {
    adminApi.auditLogs.mockResolvedValue({ success: true, logs: [] });
    renderPage();
    expect(await screen.findByText('No audit logs recorded yet.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Filter by action'), { target: { value: 'NOPE' } });
    fireEvent.click(button('Filter'));
    expect(await screen.findByText('No audit logs match these filters.')).toBeInTheDocument();
  });

  it('shows an error with retry', async () => {
    adminApi.auditLogs.mockRejectedValueOnce({ response: { status: 500, data: { message: 'Server error' } } });
    renderPage();
    expect(await screen.findByText("Couldn't load the audit logs")).toBeInTheDocument();
    fireEvent.click(button('Try again'));
    expect(await screen.findByText('DOCTOR_APPROVED')).toBeInTheDocument();
  });

  it('shows stacked cards on phones', async () => {
    setViewportWidth(375);
    renderPage();
    const list = await screen.findByLabelText('Audit logs');
    expect(within(list).getByText('Doctor #5')).toBeInTheDocument();
    setViewportWidth(1440);
  });
});
