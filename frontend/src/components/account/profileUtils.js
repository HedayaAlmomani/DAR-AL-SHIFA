import dayjs from 'dayjs';

// Dates of birth are stored at UTC midnight: read the calendar day only, so no time zone shifts it.
export function dobToDay(value) {
  if (!value) return null;
  const day = dayjs(String(value).slice(0, 10));
  return day.isValid() ? day : null;
}

export function ageFrom(value) {
  const day = dobToDay(value);
  if (!day) return null;
  const years = dayjs().diff(day, 'year');
  return years >= 0 ? years : null;
}

// Loose check that still accepts stored formats such as "+1-555-1001" or "0771234567".
export const PHONE_PATTERN = /^\+?[\d\s()-]{6,20}$/;

// Form values -> PUT /patient/profile body (same fields the original edit form sent).
export function toProfilePayload(values) {
  return {
    firstName: values.firstName.trim(),
    lastName: values.lastName.trim(),
    phone: values.phone.trim(),
    address: values.address?.trim() || null,
    dateOfBirth: values.dateOfBirth ? values.dateOfBirth.format('YYYY-MM-DD') : undefined,
  };
}
