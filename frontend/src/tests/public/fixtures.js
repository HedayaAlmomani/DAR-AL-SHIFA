import { vi } from 'vitest';
import { configure } from '@testing-library/react';

// These pages pull in many antd components; when the whole suite runs in parallel the first
// render of a file can take longer than Testing Library's default 1s wait.
configure({ asyncUtilTimeout: 8000 });

export const mockDoctors = [
  {
    id: 1, firstName: 'John', lastName: 'Smith', specialisation: 'Cardiology', profilePhoto: '',
    bio: 'Experienced cardiologist', experience: '10 years', consultationFee: 2500, averageRating: 0, reviewCount: 0,
  },
  {
    id: 2, firstName: 'Jane', lastName: 'Doe', specialisation: 'Neurology', profilePhoto: '',
    bio: 'Expert neurologist', experience: '8 years', consultationFee: 1500, averageRating: 4.5, reviewCount: 2,
  },
  {
    id: 3, firstName: 'Mark', lastName: 'Lee', specialisation: 'Cardiology', profilePhoto: '',
    bio: 'Heart specialist', experience: '12 years', consultationFee: 3000, averageRating: 5, reviewCount: 1,
  },
];

export const mockDoctor = {
  id: 1,
  firstName: 'John',
  lastName: 'Smith',
  specialisation: 'Cardiology',
  profilePhoto: '',
  bio: 'Experienced cardiologist with 10 years of practice.',
  qualifications: 'MBBS, MD Cardiology',
  experience: '10 years',
  consultationFee: 2500,
  averageRating: 4.5,
  reviewCount: 2,
};

export const summaryWithReviews = {
  success: true,
  averageRating: 4.5,
  reviewCount: 2,
  reviews: [
    { id: 1, rating: 5, comment: 'Excellent care', createdAt: '2026-06-01T00:00:00.000Z', patientName: 'Jane D.' },
    { id: 2, rating: 4, comment: '', createdAt: '2026-06-02T00:00:00.000Z', patientName: 'Omar K.' },
  ],
};

export const emptySummary = { success: true, averageRating: 0, reviewCount: 0, reviews: [] };

// Makes antd's Grid.useBreakpoint() report a desktop screen (every media query matches).
export function mockDesktopScreen() {
  const original = window.matchMedia;
  window.matchMedia = vi.fn().mockImplementation((query) => ({
    matches: true,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
  return () => { window.matchMedia = original; };
}

// A promise you resolve or reject later (to observe loading states).
export function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

// Public clinic directory (GET /clinics and GET /clinics/:slug).
export const mockClinics = [
  {
    id: 6, slug: 'amman-family-health', name: 'Amman Family Health Center', nameAr: 'مركز عمّان لصحة العائلة',
    description: 'A family practice for every age.', descriptionAr: 'عيادة عائلية لجميع الأعمار.',
    city: 'Amman', cityAr: 'عمّان', address: 'Main Street, Amman', addressAr: 'الشارع الرئيسي، عمّان',
    phone: '+962 79 000 1001', email: 'info@amman-family.test',
    doctorCount: 4, specialisations: ['Cardiology', 'Dermatology', 'General Practice', 'Pediatrics'],
    averageRating: 4.75, reviewCount: 4,
  },
  {
    id: 7, slug: 'irbid-specialty', name: 'Irbid Specialty Clinics', nameAr: 'عيادات إربد التخصصية',
    description: 'Specialist care near the university.', descriptionAr: null,
    city: 'Irbid', cityAr: 'إربد', address: null, addressAr: null, phone: null, email: null,
    doctorCount: 1, specialisations: ['Neurology'], averageRating: 0, reviewCount: 0,
  },
];

const ammanLabel = { id: 6, slug: 'amman-family-health', name: 'Amman Family Health Center', nameAr: 'مركز عمّان لصحة العائلة', city: 'Amman', cityAr: 'عمّان' };

export const mockClinicDoctors = [
  { ...mockDoctors[0], clinic: ammanLabel },
  { ...mockDoctors[2], clinic: ammanLabel },
  {
    id: 4, firstName: 'Dina', lastName: 'Haddad', specialisation: 'Pediatrics', profilePhoto: '',
    bio: 'Children', experience: '11 years', consultationFee: 25, averageRating: 5, reviewCount: 1, clinic: ammanLabel,
  },
];
