import dayjs from 'dayjs';

export const WEEK_DAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];

// "YYYY-MM-DD" in local time, the format booked-slots and booking requests expect.
// Built by hand so a display locale can never change the digits sent to the API.
export function toLocalDateStr(date) {
  const d = dayjs(date).toDate();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}

export function dayNameOf(date) {
  return WEEK_DAYS[dayjs(date).day()];
}

// Slots are labelled "09:00 AM" exactly like the original app; the backend stores and
// compares this text, so do not change the format.
export function generateTimeSlots(startTime, endTime, duration = 30) {
  const slots = [];
  const [startH, startM] = startTime.split(':').map(Number);
  const [endH, endM] = endTime.split(':').map(Number);
  let current = startH * 60 + startM;
  const end = endH * 60 + endM;
  while (current + duration <= end) {
    const h = Math.floor(current / 60);
    const m = current % 60;
    const ampm = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 || 12;
    slots.push(`${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${ampm}`);
    current += duration;
  }
  return slots;
}

export function slotsForDate(availability, date, duration = 30) {
  if (!date) return [];
  const day = dayNameOf(date);
  return (availability || [])
    .filter((a) => a.day === day)
    .flatMap((a) => generateTimeSlots(a.startTime, a.endTime, duration));
}

// A slot is in the past if it is today and its start time has already gone by.
export function isPastSlot(date, slot) {
  if (!dayjs(date).isSame(dayjs(), 'day')) return false;
  const [time, ampm] = slot.split(' ');
  let [h, m] = time.split(':').map(Number);
  if (ampm === 'PM' && h !== 12) h += 12;
  if (ampm === 'AM' && h === 12) h = 0;
  return dayjs().hour(h).minute(m).isBefore(dayjs());
}
