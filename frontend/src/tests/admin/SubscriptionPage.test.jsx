import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import SubscriptionPage from '../../pages/admin/SubscriptionPage';
import ClinicAccessGate from '../../components/subscription/ClinicAccessGate';
import { renderWithProviders } from '../renderWithProviders';
import { subscriptionsApi } from '../../services/subscriptions';
import { TEST_PLANS } from '../subscriptionsFixture';
import { clinicAdmin, setViewportWidth, superAdmin } from './adminTestUtils';
import i18n from '../../i18n/config';

const inDays = (n) => new Date(Date.now() + n * 86400000).toISOString();
const [STARTER, PROFESSIONAL] = TEST_PLANS;

const subscriptionData = ({ plan = STARTER, stage = 'TRIAL', used = 0, request = null, status = 'TRIALING' } = {}) => ({
  success: true,
  clinic: { id: 9, name: 'Al Noor Clinic', nameAr: 'عيادة النور', slug: 'al-noor-clinic', city: 'Irbid', status: 'PENDING', joinPath: '/doctor/register?clinic=al-noor-clinic' },
  subscription: { id: 4, status, billingCycle: 'MONTHLY', plan, doctorLimit: null, trialEndsAt: inDays(5), currentPeriodStart: null, currentPeriodEnd: null, request },
  access: { stage, access: 'FULL', listed: false, reason: stage, clinicStatus: 'PENDING', endsAt: inDays(5), daysLeft: 5 },
  seats: { used, limit: plan.maxDoctors, available: plan.maxDoctors == null ? null : Math.max(0, plan.maxDoctors - used) },
  plans: TEST_PLANS,
  events: [{ id: 1, type: 'TRIAL_STARTED', details: '14-day free trial started on the Starter plan', amountFils: null, paymentMethod: null, createdAt: inDays(-9) }],
  trialDays: 14,
});

const renderPage = (session = clinicAdmin) => renderWithProviders(<SubscriptionPage />, { route: '/admin/subscription', session });
const cardOf = (planName) => screen.getAllByText(planName, { selector: 'h5' })[0].closest('.plan-card');

describe('SubscriptionPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setViewportWidth(1440);
    subscriptionsApi.mine.mockResolvedValue(subscriptionData());
  });

  it("shows the clinic's trial, doctor seats, join link and history", async () => {
    renderPage();
    expect(await screen.findByText('0 of 2')).toBeInTheDocument();
    expect(screen.getByText('Free trial', { selector: '.ant-tag' })).toBeInTheDocument();
    expect(screen.getByText('Awaiting approval', { selector: '.ant-tag' })).toBeInTheDocument();
    expect(screen.getByText(/Free trial ends on .* \(5 days left\)\./)).toBeInTheDocument();
    expect(screen.getByText(`${window.location.origin}/doctor/register?clinic=al-noor-clinic`)).toBeInTheDocument();
    expect(screen.getByText('Free trial started')).toBeInTheDocument();
    expect(within(cardOf('Starter')).getByText('Current plan')).toBeInTheDocument();
  });

  it('switches plan during the trial', async () => {
    subscriptionsApi.changeTrialPlan.mockResolvedValue(subscriptionData({ plan: PROFESSIONAL }));
    renderPage();
    await screen.findByText('0 of 2');
    fireEvent.click(within(cardOf('Professional')).getByRole('button', { name: 'Switch trial to this plan' }));
    await waitFor(() => expect(subscriptionsApi.changeTrialPlan).toHaveBeenCalledWith('professional'));
    expect(await screen.findByText('0 of 5')).toBeInTheDocument();
  });

  it('sends an activation request with the chosen plan and billing', async () => {
    subscriptionsApi.request.mockResolvedValue(subscriptionData({ request: { plan: STARTER, billingCycle: 'YEARLY', requestedAt: inDays(0), note: 'Invoice to accounts' } }));
    renderPage();
    await screen.findByText('0 of 2');
    fireEvent.click(screen.getByRole('button', { name: 'Activate subscription' }));
    const dialog = (await screen.findByText('Activate or renew')).closest('[role="dialog"]');
    fireEvent.click(within(dialog).getByText('Yearly'));
    expect(await within(dialog).findByText('250 JOD per year')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('Note (optional)'), { target: { value: ' Invoice to accounts ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send request' }));
    await waitFor(() =>
      expect(subscriptionsApi.request).toHaveBeenCalledWith({ planCode: 'starter', billingCycle: 'YEARLY', note: 'Invoice to accounts' })
    );
    expect(await screen.findByText('Request sent: Starter, billed Yearly')).toBeInTheDocument();
  });

  it('withdraws a pending request', async () => {
    subscriptionsApi.mine.mockResolvedValue(subscriptionData({ request: { plan: PROFESSIONAL, billingCycle: 'MONTHLY', requestedAt: inDays(-1), note: null } }));
    subscriptionsApi.withdrawRequest.mockResolvedValue(subscriptionData());
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Withdraw' }));
    await waitFor(() => expect(subscriptionsApi.withdrawRequest).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole('button', { name: 'Activate subscription' })).toBeInTheDocument();
  });

  it('blocks plans that are too small for the active doctors', async () => {
    subscriptionsApi.mine.mockResolvedValue(subscriptionData({ plan: PROFESSIONAL, used: 3 }));
    renderPage();
    await screen.findByText('3 of 5');
    expect(within(cardOf('Starter')).getByRole('button', { name: 'Too small for your 3 active doctors' })).toBeDisabled();
  });

  it('points platform admins to Clinics without loading a subscription', async () => {
    renderPage(superAdmin);
    expect(await screen.findByText('Platform admins have no subscription')).toBeInTheDocument();
    expect(subscriptionsApi.mine).not.toHaveBeenCalled();
  });

  it('works in Arabic', async () => {
    await i18n.changeLanguage('ar');
    try {
      renderPage();
      expect(await screen.findByText('0 من 2')).toBeInTheDocument();
      expect(screen.getByText('تجربة مجانية', { selector: '.ant-tag' })).toBeInTheDocument();
      expect(screen.getAllByText('الأساسية').length).toBeGreaterThan(0);
    } finally {
      await i18n.changeLanguage('en');
    }
  });
});

describe('ClinicAccessGate', () => {
  const doctor = { role: 'doctor', user: { id: 7, firstName: 'Lina' } };
  const access = (over) => ({
    success: true,
    clinic: { id: 9, name: 'Al Noor Clinic', slug: 'al-noor-clinic', status: 'ACTIVE' },
    access: { stage: 'ACTIVE', access: 'FULL', reason: 'ACTIVE', clinicStatus: 'ACTIVE', endsAt: null, daysLeft: null, graceEndsAt: null, lapsesAt: null, ...over },
  });
  const renderGate = (role, session) =>
    renderWithProviders(<ClinicAccessGate role={role}><p>Page content</p></ClinicAccessGate>, { route: '/admin/doctors', session });

  beforeEach(() => vi.clearAllMocks());

  it('tells a clinic admin how many trial days are left', async () => {
    subscriptionsApi.clinicAccess.mockResolvedValue(access({ stage: 'TRIAL', reason: 'TRIAL', endsAt: inDays(5), daysLeft: 5 }));
    renderGate('admin', clinicAdmin);
    expect(await screen.findByText('Free trial: 5 days left')).toBeInTheDocument();
    expect(screen.getByText('Page content')).toBeInTheDocument();
  });

  it('shows a read-only notice above the page once the subscription has ended', async () => {
    subscriptionsApi.clinicAccess.mockResolvedValue(access({ stage: 'EXPIRED', access: 'READ_ONLY', reason: 'EXPIRED', endsAt: inDays(-10), lapsesAt: inDays(20) }));
    renderGate('admin', clinicAdmin);
    expect(await screen.findByText('Read-only: changes are paused')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open Subscription' })).toBeInTheDocument();
    expect(screen.getByText('Page content')).toBeInTheDocument();
  });

  it('replaces the page for a doctor of a blocked clinic', async () => {
    subscriptionsApi.clinicAccess.mockResolvedValue(access({ stage: 'LAPSED', access: 'BLOCKED', reason: 'LAPSED', endsAt: inDays(-40) }));
    renderGate('doctor', doctor);
    expect(await screen.findByText('Clinic account blocked')).toBeInTheDocument();
    expect(screen.getByText(/ended more than a month ago/)).toBeInTheDocument();
    expect(screen.queryByText('Page content')).not.toBeInTheDocument();
  });

  it('shows nothing for platform admins', async () => {
    renderGate('admin', superAdmin);
    expect(screen.getByText('Page content')).toBeInTheDocument();
    expect(subscriptionsApi.clinicAccess).not.toHaveBeenCalled();
  });
});
