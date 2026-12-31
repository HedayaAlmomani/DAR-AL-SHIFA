// Single source of truth for the platform service fee (in Rs).
// Totals are calculated and stored on the backend so the client can never
// change what is charged or recorded.
export const SERVICE_FEE = 500;

export const computeTotal = (consultationFee = 0) =>
  (Number(consultationFee) || 0) + SERVICE_FEE;
