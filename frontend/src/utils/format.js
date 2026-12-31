import dayjs from 'dayjs';
import i18n from '../i18n/config';

const money = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// The app bills in Sri Lankan rupees, shown as "Rs. 1,500.00" like the original UI.
export function formatCurrency(amount) {
  const value = Number(amount);
  return `${i18n.t('common.currency')} ${money.format(Number.isFinite(value) ? value : 0)}`;
}

export function formatDate(value, format = 'DD MMM YYYY') {
  if (!value) return '—';
  const d = dayjs(value);
  return d.isValid() ? d.format(format) : '—';
}

export function formatDateTime(value) {
  return formatDate(value, 'DD MMM YYYY, hh:mm A');
}

// Appointment dates are stored at UTC midnight; format the calendar day without shifting it.
export function formatAppointmentDate(value, format = 'ddd, DD MMM YYYY') {
  if (!value) return '—';
  const iso = typeof value === 'string' ? value.slice(0, 10) : dayjs(value).toISOString().slice(0, 10);
  return formatDate(iso, format);
}

// Accepts "14:30", "2:30 PM" or "02:30 PM" and returns "02:30 PM".
export function formatTime(time) {
  if (!time) return '—';
  if (/am|pm/i.test(time)) return time.toUpperCase();
  const [h, m = '00'] = String(time).split(':');
  const hours = Number(h);
  if (!Number.isFinite(hours)) return time;
  const suffix = hours >= 12 ? 'PM' : 'AM';
  return `${String(hours % 12 || 12).padStart(2, '0')}:${m.padStart(2, '0')} ${suffix}`;
}

export function fullName(person) {
  if (!person) return '';
  return [person.firstName, person.lastName].filter(Boolean).join(' ');
}

export function doctorName(doctor) {
  const name = fullName(doctor);
  return name ? `${i18n.t('common.doctorPrefix')} ${name}` : '';
}

export function initials(person) {
  return `${person?.firstName?.[0] ?? ''}${person?.lastName?.[0] ?? ''}`.toUpperCase() || '?';
}
