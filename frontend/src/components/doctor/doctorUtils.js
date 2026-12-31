import dayjs from 'dayjs';
import { toLocalDateStr } from '../../utils/booking';

// Minutes since midnight for any time the backend sends: "09:00 AM", "9:00 AM", "14:30" (seed data),
// and "9:00 AM AM" (the dashboard endpoint re-formats times that already carry AM/PM). The first
// AM/PM marker is the real one.
export function timeToMinutes(time) {
  const match = /^\s*(\d{1,2}):(\d{2})\s*(AM|PM)?/i.exec(String(time ?? ''));
  if (!match) return null;
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const period = match[3]?.toUpperCase();
  if (period) {
    if (hours === 12) hours = 0;
    if (period === 'PM') hours += 12;
  }
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

// 540 -> "09:00 AM" (the label format used everywhere in the app).
export function minutesToLabel(total) {
  const hours = Math.floor(total / 60) % 24;
  const minutes = total % 60;
  const suffix = hours >= 12 ? 'PM' : 'AM';
  return `${String(hours % 12 || 12).padStart(2, '0')}:${String(minutes).padStart(2, '0')} ${suffix}`;
}

export function displayTime(time) {
  const minutes = timeToMinutes(time);
  return minutes === null ? time || '—' : minutesToLabel(minutes);
}

export const hourLabel = (hour) => minutesToLabel(hour * 60);

// "HH:mm" for an hour number, the format blocked slots use.
export const hourToHHmm = (hour) => `${String(hour).padStart(2, '0')}:00`;

// Appointment and blocked-slot dates are stored at UTC midnight: their calendar day is the ISO date part.
export function appointmentDay(value) {
  if (!value) return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const d = dayjs(value);
  return d.isValid() ? d.toDate().toISOString().slice(0, 10) : '';
}

export const todayStr = () => toLocalDateStr(new Date());

export const isTodayAppointment = (date) => appointmentDay(date) === todayStr();

// "Mark as completed" is only offered for today's or past appointments, as in the original page.
export const isPastOrToday = (date) => {
  const day = appointmentDay(date);
  return !!day && day <= todayStr();
};

// Sort helper: by calendar day, then by time of day.
export function compareAppointments(a, b) {
  const dayA = appointmentDay(a.date);
  const dayB = appointmentDay(b.date);
  if (dayA !== dayB) return dayA < dayB ? -1 : 1;
  return (timeToMinutes(a.time) ?? 0) - (timeToMinutes(b.time) ?? 0);
}

// Earnings dates arrive as "Dec 31, 2026" (en-US). Returns a dayjs value or null.
export function parseDisplayDate(value) {
  if (!value) return null;
  const d = dayjs(new Date(value));
  return d.isValid() ? d : null;
}

// Initials from a single "First Last" string.
export function nameInitials(name) {
  return String(name || '')
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || '?';
}

export const SPECIALISATIONS = [
  'General Surgery', 'Cardiology', 'Dermatology', 'Neurology', 'Orthopedics', 'Pediatrics', 'Psychiatry',
  'Ophthalmology', 'ENT', 'Gynecology', 'Urology', 'Oncology', 'Radiology', 'Anesthesiology', 'General Practice',
];

export const APPOINTMENT_DURATIONS = [15, 30, 60];

// Monday-first week, matching the original schedule and availability pages.
export const WEEK_ORDER = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];
