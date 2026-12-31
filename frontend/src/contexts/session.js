// The session lives in the same localStorage keys the original app used:
// "token", "role" and "user" (JSON).
export function getStoredSession() {
  const token = localStorage.getItem('token');
  const role = localStorage.getItem('role');
  let user = null;
  try {
    user = JSON.parse(localStorage.getItem('user')) || null;
  } catch {
    user = null;
  }
  return { token, role, user };
}

export function setStoredSession({ token, role, user }) {
  localStorage.setItem('token', token);
  localStorage.setItem('role', role);
  localStorage.setItem('user', JSON.stringify(user ?? {}));
}

export function clearStoredSession() {
  localStorage.removeItem('token');
  localStorage.removeItem('role');
  localStorage.removeItem('user');
}
