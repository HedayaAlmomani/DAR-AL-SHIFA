import '@testing-library/jest-dom/vitest';
import { afterEach, vi } from 'vitest';
import { cleanup, configure } from '@testing-library/react';
import '../i18n/config';

// The machine runs many test files in parallel; give async queries room.
configure({ asyncUtilTimeout: 5000 });

// Pages load the speciality list from the API; tests get the default list instead of
// reaching a real backend. A test can change what these return with vi.mocked(...).
vi.mock('../services/specialties', async (importOriginal) => {
  const actual = await importOriginal();
  const { TEST_SPECIALTIES } = await import('./specialtiesFixture');
  const list = async () => ({ success: true, specialties: TEST_SPECIALTIES });
  return {
    ...actual,
    specialtiesApi: {
      list: vi.fn(list),
      adminList: vi.fn(list),
      create: vi.fn(),
      update: vi.fn(),
      remove: vi.fn(),
    },
  };
});

// Plans, subscriptions and the clinic access check, likewise. By default a clinic
// has full access, so dashboard pages show no subscription notice.
vi.mock('../services/subscriptions', async (importOriginal) => {
  const actual = await importOriginal();
  const { FULL_ACCESS, TEST_PLANS } = await import('./subscriptionsFixture');
  return {
    ...actual,
    subscriptionsApi: {
      plans: vi.fn(async () => ({ success: true, trialDays: 14, plans: TEST_PLANS })),
      registerClinic: vi.fn(),
      joinableClinic: vi.fn(),
      clinicAccess: vi.fn(async () => FULL_ACCESS),
      mine: vi.fn(),
      changeTrialPlan: vi.fn(),
      request: vi.fn(),
      withdrawRequest: vi.fn(),
    },
    platformApi: {
      plans: vi.fn(),
      createPlan: vi.fn(),
      updatePlan: vi.fn(),
      deletePlan: vi.fn(),
      clinics: vi.fn(),
      clinic: vi.fn(),
      setClinicStatus: vi.fn(),
      updateSubscription: vi.fn(),
      activate: vi.fn(),
    },
  };
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

// jsdom lacks these browser APIs, which Ant Design relies on.
if (!window.matchMedia) {
  window.matchMedia = vi.fn().mockImplementation((query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}
if (!window.ResizeObserver) {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
if (!window.scrollTo || window.scrollTo.toString().includes('not implemented')) window.scrollTo = vi.fn();
const { getComputedStyle } = window;
window.getComputedStyle = (elt, pseudo) => getComputedStyle(elt, pseudo ? undefined : pseudo);

// Fail any test that triggers an Ant Design deprecation warning or a missing React key.
const consoleProblems = [];
const originalConsoleError = console.error;
console.error = (...args) => {
  const text = args.map((a) => (a instanceof Error ? a.message : String(a))).join(' ');
  if (/\[antd:|is deprecated|unique "key" prop/.test(text)) consoleProblems.push(text.split('\n')[0]);
  originalConsoleError(...args);
};
const originalConsoleWarn = console.warn;
console.warn = (...args) => {
  const text = args.map(String).join(' ');
  if (/\[antd:|is deprecated/.test(text)) consoleProblems.push(text.split('\n')[0]);
  originalConsoleWarn(...args);
};
afterEach(() => {
  const problems = consoleProblems.splice(0);
  if (problems.length) throw new Error(`Console warnings during test:\n${[...new Set(problems)].join('\n')}`);
});
