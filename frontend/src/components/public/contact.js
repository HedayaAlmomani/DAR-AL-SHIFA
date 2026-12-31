// Clinic contact details, shared by the footer, contact and about pages.
export const CONTACT_PHONE = '+11 23456789';
export const CONTACT_EMAIL = 'daralshifa@example.com';

export function buildMailto(to, subject, body) {
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

// The backend has no contact endpoint, so the message is handed to the visitor's email app.
export function openMailClient(url) {
  window.location.href = url;
}
