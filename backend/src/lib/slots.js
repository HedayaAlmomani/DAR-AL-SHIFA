// Server-side appointment-slot helpers. The frontend renders slots as
// "hh:mm AM/PM" strings generated from a doctor's availability and
// appointment duration; the backend must generate and validate the same set
// so bookings cannot be forged past the UI.

const DAY_BY_INDEX = [
  "SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY",
];

// Weekday (as the Day enum) for a YYYY-MM-DD string, computed in UTC so it
// matches how appointment dates are stored (UTC midnight).
export const dayOfWeekUTC = (dateStr) => {
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) return null;
  return DAY_BY_INDEX[d.getUTCDay()];
};

// Generate the bookable slot labels between startTime and endTime ("HH:MM",
// 24h) stepping by durationMins. Mirrors the frontend's generateTimeSlots.
export const generateSlots = (startTime, endTime, durationMins) => {
  const [sh, sm] = String(startTime).split(":").map(Number);
  const [eh, em] = String(endTime).split(":").map(Number);
  if ([sh, sm, eh, em].some(Number.isNaN) || !durationMins) return [];

  const slots = [];
  let cur = sh * 60 + sm;
  const end = eh * 60 + em;
  while (cur + durationMins <= end) {
    const h = Math.floor(cur / 60);
    const m = cur % 60;
    const ampm = h >= 12 ? "PM" : "AM";
    const h12 = h % 12 || 12;
    slots.push(`${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${ampm}`);
    cur += durationMins;
  }
  return slots;
};

// Convert a "hh:mm AM/PM" slot label to minutes since midnight, or null if the
// string is not a well-formed 12-hour slot label.
export const slotToMinutes = (slot) => {
  const m = /^(\d{1,2}):(\d{2})\s?(AM|PM)$/i.exec(String(slot).trim());
  if (!m) return null;
  let hour = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (hour < 1 || hour > 12 || min > 59) return null;
  const pm = m[3].toUpperCase() === "PM";
  if (hour === 12) hour = 0;
  if (pm) hour += 12;
  return hour * 60 + min;
};

// Build the full set of valid slot labels for a weekday from availability rows.
export const validSlotsForDay = (availabilityRows, durationMins) =>
  availabilityRows.flatMap((a) => generateSlots(a.startTime, a.endTime, durationMins));

// Does a slot label fall inside any blocked range? Minute-granular so that a
// 09:30 slot inside a 09:00–10:00 block is correctly blocked.
export const isSlotBlocked = (slot, blocks) => {
  const mins = slotToMinutes(slot);
  if (mins === null) return false;
  return blocks.some((b) => {
    const [bsh, bsm] = String(b.startTime).split(":").map(Number);
    const [beh, bem] = String(b.endTime).split(":").map(Number);
    if ([bsh, bsm, beh, bem].some(Number.isNaN)) return false;
    return mins >= bsh * 60 + bsm && mins < beh * 60 + bem;
  });
};

// Expand a blocked range into the slot labels (at the doctor's duration) that
// it covers, so booked-slots lists grey them out consistently with validation.
export const blockedSlotLabels = (blocks, durationMins) => {
  const labels = new Set();
  blocks.forEach((b) => {
    generateSlots(b.startTime, b.endTime, durationMins).forEach((s) => labels.add(s));
  });
  return [...labels];
};
