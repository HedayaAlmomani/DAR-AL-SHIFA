import {
  AppstoreOutlined, AuditOutlined, BankOutlined, BarChartOutlined, CalendarOutlined, ClockCircleOutlined, CreditCardOutlined,
  CrownOutlined, DashboardOutlined, DollarOutlined, FieldTimeOutlined, HistoryOutlined, MedicineBoxOutlined,
  ScheduleOutlined, SearchOutlined, SettingOutlined, TagsOutlined, TeamOutlined, UserOutlined, WalletOutlined,
} from '@ant-design/icons';

// Sidebar entries per role. Every path is a real route in routes/AppRoutes.jsx.
// `audience` limits an admin entry to platform admins or to clinic admins.
export const ROLE_MENUS = {
  patient: [
    { path: '/patient/dashboard', icon: <DashboardOutlined />, label: 'common.nav.dashboard' },
    { path: '/doctors', icon: <SearchOutlined />, label: 'common.nav.findDoctor' },
    { path: '/my-appointments', icon: <CalendarOutlined />, label: 'common.nav.myAppointments' },
    { path: '/patient/appointment-history', icon: <HistoryOutlined />, label: 'common.nav.appointmentHistory' },
    { path: '/patient/billing', icon: <CreditCardOutlined />, label: 'common.nav.billing' },
    { path: '/payment-history', icon: <WalletOutlined />, label: 'common.nav.paymentHistory' },
    { path: '/patient/profile', icon: <UserOutlined />, label: 'common.nav.profile' },
    { path: '/settings', icon: <SettingOutlined />, label: 'common.nav.settings' },
  ],
  doctor: [
    { path: '/doctor/dashboard', icon: <DashboardOutlined />, label: 'common.nav.dashboard' },
    { path: '/doctor/appointments', icon: <CalendarOutlined />, label: 'common.nav.doctorAppointments' },
    { path: '/doctor/schedule', icon: <ScheduleOutlined />, label: 'common.nav.schedule' },
    { path: '/doctor/availability', icon: <ClockCircleOutlined />, label: 'common.nav.availability' },
    { path: '/doctor/earnings', icon: <DollarOutlined />, label: 'common.nav.earnings' },
    { path: '/doctor/profile', icon: <UserOutlined />, label: 'common.nav.profile' },
    { path: '/settings', icon: <SettingOutlined />, label: 'common.nav.settings' },
  ],
  admin: [
    { path: '/admin/dashboard', icon: <DashboardOutlined />, label: 'common.nav.dashboard' },
    // The clinic's front desk: the day's appointments and walk-in bookings.
    { path: '/admin/appointments', icon: <FieldTimeOutlined />, label: 'common.nav.adminAppointments', audience: 'clinic' },
    { path: '/admin/doctors', icon: <MedicineBoxOutlined />, label: 'common.nav.adminDoctors' },
    { path: '/admin/patients', icon: <TeamOutlined />, label: 'common.nav.adminPatients' },
    { path: '/admin/specialties', icon: <TagsOutlined />, label: 'common.nav.adminSpecialties' },
    { path: '/admin/clinics', icon: <BankOutlined />, label: 'common.nav.adminClinics', audience: 'platform' },
    { path: '/admin/plans', icon: <AppstoreOutlined />, label: 'common.nav.adminPlans', audience: 'platform' },
    { path: '/admin/subscription', icon: <CrownOutlined />, label: 'common.nav.adminSubscription', audience: 'clinic' },
    { path: '/admin/audit-logs', icon: <AuditOutlined />, label: 'common.nav.auditLogs' },
    { path: '/settings', icon: <SettingOutlined />, label: 'common.nav.settings' },
    // Shown disabled with a "Soon" badge, as in the original admin sidebar.
    { key: 'soon-reports', icon: <BarChartOutlined />, label: 'common.nav.reports', soon: true },
  ],
};

// Pages reached from a menu entry but living under another path (e.g. an invoice under Billing).
export const MENU_ALIASES = {
  '/patient/billing/invoice': '/patient/billing',
  '/patient/payment': '/my-appointments',
  '/appointments': '/doctors',
};

export const PUBLIC_LINKS = [
  { to: '/', label: 'common.nav.home', end: true },
  { to: '/clinics', label: 'common.nav.clinics' },
  { to: '/doctors', label: 'common.nav.doctors' },
  { to: '/symptom-checker', label: 'common.nav.symptomChecker' },
  { to: '/about', label: 'common.nav.about' },
  { to: '/contact', label: 'common.nav.contact' },
];
