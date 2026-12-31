import {
  FaAllergies, FaBaby, FaBone, FaBrain, FaCouch, FaEye, FaHeadSideCough, FaHeartbeat, FaRibbon,
  FaStethoscope, FaSyringe, FaTint, FaUserMd, FaVenus, FaXRay,
} from 'react-icons/fa';

// The list of specialities lives in the database (see hooks/useSpecialties). This table only
// gives the 15 default ones their icon, colour and a built-in translation, used until the list
// loads. A speciality added by an admin gets a stethoscope and a colour picked from its name.
const BUILT_IN = [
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

const BY_VALUE = new Map(BUILT_IN.map((s) => [s.value, s]));
const EXTRA_COLORS = ['#0f766e', '#7c3aed', '#be123c', '#1d4ed8', '#b45309', '#15803d', '#a21caf', '#0369a1'];

const colorFor = (value) => {
  let hash = 0;
  for (const ch of String(value)) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return EXTRA_COLORS[hash % EXTRA_COLORS.length];
};

// Icon and colour for a speciality name.
export function specialtyMeta(value) {
  return BY_VALUE.get(value) || { value, label: null, icon: FaStethoscope, color: value ? colorFor(value) : '#64748b' };
}

// Built-in translation of a default speciality; any other name is shown as it is.
// Pages should use useSpecialties().label, which prefers the names admins set.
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
