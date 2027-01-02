import { vi } from 'vitest';

// jsdom has no layout, so antd's Grid.useBreakpoint() sees no breakpoint and the
// pages switch to their phone layout. This fakes a viewport width for media queries.
export function setViewportWidth(width) {
  window.matchMedia = vi.fn().mockImplementation((query) => {
    const min = /min-width:\s*(\d+)/.exec(query);
    const max = /max-width:\s*(\d+(?:\.\d+)?)/.exec(query);
    const matches = (!min || width >= Number(min[1])) && (!max || width <= Number(max[1]));
    return {
      matches,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    };
  });
}

// Every function of adminApi as a mock (used with vi.mock('../../services/admin')).
export function mockAdminApi() {
  return {
    doctorCounts: vi.fn(),
    doctorsByStatus: vi.fn(),
    allDoctors: vi.fn(),
    updateDoctorStatus: vi.fn(),
    toggleDoctorSuspension: vi.fn(),
    deleteDoctor: vi.fn(),
    profiles: vi.fn(),
    updateProfileStatus: vi.fn(),
    patients: vi.fn(),
    togglePatientSuspension: vi.fn(),
    deletePatient: vi.fn(),
    activityLogs: vi.fn(),
    auditLogs: vi.fn(),
    noShows: vi.fn(),
    appointments: vi.fn(),
    searchClinicPatients: vi.fn(),
    walkInSlots: vi.fn(),
    bookWalkIn: vi.fn(),
  };
}

// GET /admin/no-shows response for tests (Sarah is a repeat no-show, Robert missed once).
export const noShowReport = {
  success: true,
  threshold: 2,
  clinicId: 1,
  summary: { totalNoShows: 4, patients: 2, repeatNoShows: 1 },
  patients: [
    { patientId: 4, name: 'Sarah Williams', email: 'sarah@email.com', phone: '+1-555-1002', status: 'SUSPENDED', noShowCount: 3, lastNoShowAt: '2026-11-20T00:00:00.000Z', repeatNoShow: true },
    { patientId: 5, name: 'Robert Brown', email: 'robert@email.com', phone: '+1-555-1003', status: 'ACTIVE', noShowCount: 1, lastNoShowAt: '2026-10-05T00:00:00.000Z', repeatNoShow: false },
  ],
  records: [
    { appointmentId: 41, date: '2026-11-20T00:00:00.000Z', time: '09:00 AM', reason: 'Follow-up visit', markedAt: '2026-11-20T10:00:00.000Z', patientId: 4, patientName: 'Sarah Williams', patientEmail: 'sarah@email.com', patientPhone: '+1-555-1002', doctorId: 2, doctorName: 'Dr. John Smith', specialisation: 'Cardiology' },
    { appointmentId: 38, date: '2026-11-02T00:00:00.000Z', time: '02:30 PM', reason: 'Chest pain', markedAt: '2026-11-02T16:00:00.000Z', patientId: 4, patientName: 'Sarah Williams', patientEmail: 'sarah@email.com', patientPhone: '+1-555-1002', doctorId: 2, doctorName: 'Dr. John Smith', specialisation: 'Cardiology' },
    { appointmentId: 30, date: '2026-10-05T00:00:00.000Z', time: '11:00 AM', reason: 'Skin rash', markedAt: '2026-10-05T13:00:00.000Z', patientId: 5, patientName: 'Robert Brown', patientEmail: 'robert@email.com', patientPhone: '+1-555-1003', doctorId: 6, doctorName: 'Dr. Emily Chen', specialisation: 'Dermatology' },
    { appointmentId: 22, date: '2026-09-14T00:00:00.000Z', time: '10:00 AM', reason: '', markedAt: '2026-09-14T12:00:00.000Z', patientId: 4, patientName: 'Sarah Williams', patientEmail: 'sarah@email.com', patientPhone: '+1-555-1002', doctorId: 6, doctorName: 'Dr. Emily Chen', specialisation: 'Dermatology' },
  ],
};

export const superAdmin = { role: 'admin', user: { id: 1, firstName: 'Platform', lastName: 'Owner', isSuperAdmin: true, clinicId: null } };
export const clinicAdmin = { role: 'admin', user: { id: 3, firstName: 'Clinic', lastName: 'Admin', isSuperAdmin: false, clinicId: 1 } };
