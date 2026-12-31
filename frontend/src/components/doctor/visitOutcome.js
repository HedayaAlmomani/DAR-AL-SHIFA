// Visit outcomes for confirmed appointments (PAID = paid through the old online checkout).
export const OUTCOME_STATUSES = ['CONFIRMED', 'PAID'];

export const nameOf = (appt) => appt?.patientName || appt?.name || '';
export const statusOf = (appt) => String(appt?.status || '').toUpperCase();

export function canRecordOutcome(appt) {
  return OUTCOME_STATUSES.includes(statusOf(appt));
}
