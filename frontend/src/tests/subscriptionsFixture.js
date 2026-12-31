// The three launch plans as GET /api/plans returns them.
export const TEST_PLANS = [
  {
    id: 1, code: 'starter', name: 'Starter', nameAr: 'الأساسية', description: 'For small practices taking bookings online.',
    descriptionAr: 'للعيادات الصغيرة التي تستقبل الحجوزات عبر الإنترنت.', maxDoctors: 2, monthlyPriceFils: 25000, yearlyPriceFils: 250000, isActive: true, sortOrder: 1,
  },
  {
    id: 2, code: 'professional', name: 'Professional', nameAr: 'الاحترافية', description: 'For growing clinics with several doctors.',
    descriptionAr: 'للعيادات المتنامية التي تضم عدة أطباء.', maxDoctors: 5, monthlyPriceFils: 49000, yearlyPriceFils: 490000, isActive: true, sortOrder: 2,
  },
  {
    id: 3, code: 'enterprise', name: 'Enterprise', nameAr: 'المؤسسات', description: 'For medical centres and groups.',
    descriptionAr: 'للمراكز والمجموعات الطبية.', maxDoctors: null, monthlyPriceFils: null, yearlyPriceFils: null, isActive: true, sortOrder: 3,
  },
];

// A clinic with full access: no banner.
export const FULL_ACCESS = {
  success: true,
  clinic: { id: 1, name: 'Test Clinic', nameAr: null, slug: 'test-clinic', status: 'ACTIVE' },
  plan: { code: 'enterprise', name: 'Enterprise', nameAr: 'المؤسسات' },
  status: 'ACTIVE',
  access: { stage: 'ACTIVE', access: 'FULL', listed: true, reason: 'ACTIVE', clinicStatus: 'ACTIVE', endsAt: null, daysLeft: null, graceEndsAt: null, lapsesAt: null },
};
