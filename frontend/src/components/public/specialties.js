import {
  FaAllergies, FaBaby, FaBone, FaBrain, FaCouch, FaEye, FaHeadSideCough, FaHeartbeat, FaRibbon,
  FaStethoscope, FaSyringe, FaTint, FaUserMd, FaVenus, FaXRay,
} from 'react-icons/fa';

// The 15 specialisations the backend accepts (same list and order as the original app).
// `value` is what the API stores and what goes in ?specialisation=; `label` is the translation key.
export const SPECIALTIES = [
  { value: 'General Surgery', label: 'public.specialties.generalSurgery', icon: FaUserMd, color: '#dc2626' },
  { value: 'Cardiology', label: 'public.specialties.cardiology', icon: FaHeartbeat, color: '#e11d48' },
  { value: 'Dermatology', label: 'public.specialties.dermatology', icon: FaAllergies, color: '#ea580c' },
  { value: 'Neurology', label: 'public.specialties.neurology', icon: FaBrain, color: '#7c3aed' },
  { value: 'Orthopedics', label: 'public.specialties.orthopedics', icon: FaBone, color: '#ca8a04' },
  { value: 'Pediatrics', label: 'public.specialties.pediatrics', icon: FaBaby, color: '#db2777' },
  { value: 'Psychiatry', label: 'public.specialties.psychiatry', icon: FaCouch, color: '#4f46e5' },
  { value: 'Ophthalmology', label: 'public.specialties.ophthalmology', icon: FaEye, color: '#0891b2' },
  { value: 'ENT', label: 'public.specialties.ent', icon: FaHeadSideCough, color: '#16a34a' },
  { value: 'Gynecology', label: 'public.specialties.gynecology', icon: FaVenus, color: '#c026d3' },
  { value: 'Urology', label: 'public.specialties.urology', icon: FaTint, color: '#0284c7' },
  { value: 'Oncology', label: 'public.specialties.oncology', icon: FaRibbon, color: '#9333ea' },
  { value: 'Radiology', label: 'public.specialties.radiology', icon: FaXRay, color: '#475569' },
  { value: 'Anesthesiology', label: 'public.specialties.anesthesiology', icon: FaSyringe, color: '#d97706' },
  { value: 'General Practice', label: 'public.specialties.generalPractice', icon: FaStethoscope, color: '#0d9488' },
];

export const SPECIALTY_VALUES = SPECIALTIES.map((s) => s.value);

const BY_VALUE = new Map(SPECIALTIES.map((s) => [s.value, s]));

export function specialtyMeta(value) {
  return BY_VALUE.get(value) || { value, label: null, icon: FaStethoscope, color: '#64748b' };
}

// Translated specialisation name; unknown values from the API are shown as they are.
export function specialtyLabel(t, value) {
  const meta = BY_VALUE.get(value);
  return meta ? t(meta.label) : value || '';
}

// "10 years" / "10+" / "Ten (10)" -> 10; null when the text holds no number.
export function experienceYears(experience) {
  if (experience === null || experience === undefined || experience === '') return null;
  const digits = String(experience).replace(/\D/g, '');
  return digits ? Number(digits) : 0;
}
