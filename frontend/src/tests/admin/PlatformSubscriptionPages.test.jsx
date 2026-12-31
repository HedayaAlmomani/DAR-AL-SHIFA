import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import PlanManagementPage from '../../pages/admin/PlanManagementPage';
import ClinicManagementPage from '../../pages/admin/ClinicManagementPage';
import { renderWithProviders } from '../renderWithProviders';
import { platformApi } from '../../services/subscriptions';
import { TEST_PLANS } from '../subscriptionsFixture';
import { clinicAdmin, setViewportWidth, superAdmin } from './adminTestUtils';
import i18n from '../../i18n/config';

const inDays = (n) => new Date(Date.now() + n * 86400000).toISOString();
const [STARTER, PROFESSIONAL, ENTERPRISE] = TEST_PLANS;
const PLAN_ROWS = TEST_PLANS.map((p, i) => ({ ...p, clinicCount: [0, 2, 1][i], requestCount: 0 }));

// Closed dialogs linger mid-animation in jsdom: match the newest one by its title.
const dialogTitled = async (title) => {
  const titles = await screen.findAllByText(title);
  return titles[titles.length - 1].closest('[role="dialog"]');
};

describe('PlanManagementPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setViewportWidth(1440);
    platformApi.plans.mockResolvedValue({ success: true, plans: PLAN_ROWS });
  });

  it('lists the plans with limits, prices and how many clinics use them', async () => {
    renderWithProviders(<PlanManagementPage />, { route: '/admin/plans', session: superAdmin });
    const row = (await screen.findByText('Professional')).closest('tr');
    expect(within(row).getByText('Up to 5 doctors')).toBeInTheDocument();
    expect(within(row).getByText('49 JOD')).toBeInTheDocument();
    expect(within(row).getByText('490 JOD')).toBeInTheDocument();
    const enterprise = screen.getByText('Enterprise').closest('tr');
    expect(within(enterprise).getByText('Custom doctor limit')).toBeInTheDocument();
    expect(within(enterprise).getAllByText('Price on request')).toHaveLength(2);
    // A plan clinics use can't be deleted.
    expect(within(row).getByRole('button', { name: 'Delete Professional' })).toBeDisabled();
    expect(within(screen.getByText('Starter').closest('tr')).getByRole('button', { name: 'Delete Starter' })).toBeEnabled();
  });

  it('adds a plan with prices in JOD', async () => {
    platformApi.createPlan.mockResolvedValue({ success: true, plan: { ...STARTER, id: 9, code: 'clinic-plus', name: 'Clinic Plus' } });
    renderWithProviders(<PlanManagementPage />, { route: '/admin/plans', session: superAdmin });
    await screen.findByText('Professional');
    fireEvent.click(screen.getByRole('button', { name: /Add plan/ }));
    const dialog = await dialogTitled('Add plan');
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Clinic Plus' } });
    fireEvent.change(within(dialog).getByLabelText(/^Code/), { target: { value: 'clinic-plus' } });
    fireEvent.change(within(dialog).getByLabelText(/^Doctor limit/), { target: { value: '3' } });
    fireEvent.change(within(dialog).getByLabelText(/^Monthly price/), { target: { value: '35.5' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(platformApi.createPlan).toHaveBeenCalledTimes(1));
    expect(platformApi.createPlan.mock.calls[0][0]).toEqual({
      code: 'clinic-plus', name: 'Clinic Plus', nameAr: null, description: null, descriptionAr: null,
      maxDoctors: 3, monthlyPrice: 35.5, yearlyPrice: null, isActive: true, sortOrder: 0,
    });
  });

  it('is for platform admins only', async () => {
    renderWithProviders(<PlanManagementPage />, { route: '/admin/plans', session: clinicAdmin });
    expect(await screen.findByText('Only platform admins can manage plans and clinics.')).toBeInTheDocument();
    expect(platformApi.plans).not.toHaveBeenCalled();
  });
});

const clinicRow = (over = {}) => {
  const base = {
    id: 9, name: 'Al Noor Clinic', nameAr: 'عيادة النور', slug: 'al-noor', city: 'Irbid', status: 'PENDING', phone: '+962795550100', email: null,
    createdAt: inDays(-3), admins: [{ id: 40, firstName: 'Rania', lastName: 'Haddad', email: 'owner@noor.test' }],
    subscription: {
      id: 4, status: 'TRIALING', billingCycle: 'MONTHLY', plan: STARTER, doctorLimit: null, trialEndsAt: inDays(11), currentPeriodStart: null, currentPeriodEnd: null,
      request: { plan: PROFESSIONAL, billingCycle: 'MONTHLY', requestedAt: inDays(-1), note: 'Please send the invoice' },
    },
    access: { stage: 'TRIAL', access: 'FULL', listed: false, reason: 'TRIAL', clinicStatus: 'PENDING', endsAt: inDays(11), daysLeft: 11 },
    seats: { used: 1, limit: 2, available: 1 },
    events: [{ id: 3, type: 'REQUESTED', details: 'Requested the Professional plan', createdAt: inDays(-1), actorName: 'owner@noor.test' }],
  };
  return { ...base, ...over };
};
const ACTIVE_CLINIC = clinicRow({
  id: 2, name: 'Irbid Specialty Clinics', nameAr: null, slug: 'irbid', status: 'ACTIVE',
  subscription: { id: 2, status: 'ACTIVE', billingCycle: 'YEARLY', plan: ENTERPRISE, doctorLimit: 8, trialEndsAt: null, currentPeriodStart: inDays(-60), currentPeriodEnd: inDays(305), request: null },
  access: { stage: 'ACTIVE', access: 'FULL', listed: true, reason: 'ACTIVE', clinicStatus: 'ACTIVE', endsAt: inDays(305), daysLeft: 305 },
  seats: { used: 3, limit: 8, available: 5 },
});

describe('ClinicManagementPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setViewportWidth(1440);
    platformApi.plans.mockResolvedValue({ success: true, plans: PLAN_ROWS });
    platformApi.clinics.mockResolvedValue({ success: true, clinics: [clinicRow(), ACTIVE_CLINIC] });
    platformApi.clinic.mockImplementation(async (id) => ({ success: true, clinic: id === 9 ? clinicRow() : ACTIVE_CLINIC }));
  });

  const renderPage = () => renderWithProviders(<ClinicManagementPage />, { route: '/admin/clinics', session: superAdmin });
  // Text queries scoped to a row or the panel: role queries over the whole page are slow in jsdom.
  const openPanel = async (name) => {
    fireEvent.click(within((await screen.findByText(name)).closest('tr')).getByText('Manage'));
  };
  const panelWith = async (text) => (await screen.findByText(text)).closest('.ant-drawer');
  const tableNames = () => [...document.querySelectorAll('.ant-table-tbody tr.ant-table-row')].map((r) => r.cells[0].querySelector('a')?.textContent);

  it('lists every clinic with its plan, stage and doctors, and filters them', async () => {
    renderPage();
    const row = (await screen.findByText('Al Noor Clinic')).closest('tr');
    expect(within(row).getByText('Awaiting approval')).toBeInTheDocument();
    expect(within(row).getByText('Free trial')).toBeInTheDocument();
    expect(within(row).getByText('Request')).toBeInTheDocument();
    expect(within(row).getByText('1 / 2')).toBeInTheDocument();
    expect(within(screen.getByText('Irbid Specialty Clinics').closest('tr')).getByText('3 / 8')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Awaiting approval', { selector: '.ant-segmented-item-label *' }));
    await waitFor(() => expect(tableNames()).toEqual(['Al Noor Clinic']));
    fireEvent.change(screen.getByPlaceholderText('Search by name or city'), { target: { value: 'zarqa' } });
    expect(await screen.findByText('No clinics match')).toBeInTheDocument();
  });

  it('approves a pending clinic from its panel', async () => {
    platformApi.setClinicStatus.mockResolvedValue({ success: true, clinic: clinicRow({ status: 'ACTIVE' }) });
    renderPage();
    await openPanel('Al Noor Clinic');
    const panel = await panelWith('Asked for Professional, billed Monthly');
    fireEvent.click(within(panel).getByText('Approve clinic'));
    await waitFor(() => expect(platformApi.setClinicStatus).toHaveBeenCalledWith(9, 'ACTIVE'));
  });

  it('activates the requested plan and records the payment', async () => {
    platformApi.activate.mockResolvedValue({ success: true, clinic: { ...ACTIVE_CLINIC, id: 9 }, overLimit: false });
    renderPage();
    await openPanel('Al Noor Clinic');
    const panel = await panelWith('Asked for Professional, billed Monthly');
    fireEvent.click(within(panel).getByText('Activate'));
    const dialog = await dialogTitled('Activate Al Noor Clinic');
    // It is still in its free trial, so the paid period starts when that ends.
    expect(within(dialog).getByText(/The clinic keeps its free trial: the paid period starts when the trial ends/)).toBeInTheDocument();
    // The amount starts at the requested plan's price.
    expect(within(dialog).getByLabelText(/Amount received/)).toHaveValue('49.000');
    fireEvent.change(within(dialog).getByLabelText(/Payment reference/), { target: { value: ' CLQ-778 ' } });
    fireEvent.click(within(dialog).getByText('Activate'));
    await waitFor(() => expect(platformApi.activate).toHaveBeenCalledTimes(1));
    expect(platformApi.activate).toHaveBeenCalledWith(9, {
      planCode: 'professional', billingCycle: 'MONTHLY', amount: 49, paymentMethod: 'BANK_TRANSFER', paymentRef: 'CLQ-778',
    });
  });

  it('works in Arabic', async () => {
    await i18n.changeLanguage('ar');
    try {
      renderPage();
      expect(await screen.findByText('عيادة النور')).toBeInTheDocument();
      expect(screen.getAllByText('بانتظار الموافقة').length).toBeGreaterThan(0);
      expect(screen.getByText('العيادات', { selector: 'h3' })).toBeInTheDocument();
    } finally {
      await i18n.changeLanguage('en');
    }
  });
});
