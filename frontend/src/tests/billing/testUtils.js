import { fireEvent, screen } from '@testing-library/react';
import { vi } from 'vitest';

export const patientSession = {
  role: 'patient',
  user: { id: 3, firstName: 'John', lastName: 'Doe', email: 'john.doe@email.com', phone: '+1-555-1001', role: 'patient' },
};

// Rs. formatting used by the app: "Rs. 3,000.00".
export const rs = (n) => `Rs. ${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// A payment made through the old online checkout (GET /payments/my shape, method 'ONLINE_CARD').
export const makePayment = (overrides = {}) => ({
  id: 1,
  appointmentId: 575,
  doctorName: 'Dr. Kaveesha Ekanayake',
  specialisation: 'Radiology',
  date: '2026-04-16T00:00:00.000Z',
  time: '10:00 AM',
  amount: 2500,
  serviceFee: 500,
  total: 3000,
  method: 'ONLINE_CARD',
  cardLast4: '3456',
  cardName: 'John Smith',
  status: 'SUCCESS',
  paidAt: '2026-04-18T07:05:27.565Z',
  refundedAt: null,
  ...overrides,
});

// A payment taken at the clinic when the doctor completed the visit: no card details, no service fee.
export const makeClinicPayment = (overrides = {}) =>
  makePayment({ amount: 2500, serviceFee: 0, total: 2500, method: 'CASH', cardLast4: null, cardName: null, ...overrides });

// Opens an Ant Design Select by its aria-label and picks the option with the given label.
export async function pickOption(label, optionLabel) {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: label }));
  const option = await screen.findByTitle(optionLabel);
  fireEvent.click(option);
}

// Makes Grid.useBreakpoint() report a desktop screen (jsdom reports a phone by default).
export function mockDesktopScreen() {
  const original = window.matchMedia;
  window.matchMedia = vi.fn().mockImplementation((query) => ({
    matches: /min-width/.test(query),
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
  return () => {
    window.matchMedia = original;
  };
}

// jsdom never fires CSS animation events, so Ant Design modals stay in their "leaving" state;
// finish the animation so closed modals are removed.
export function finishModalAnimations() {
  document.querySelectorAll('.ant-modal').forEach((el) => {
    fireEvent.animationEnd(el);
    fireEvent.transitionEnd(el);
  });
}
