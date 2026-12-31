// URLs into the doctors list; the list reads ?search= and ?specialisation= from the address bar.
export function doctorsSearchLink(search) {
  const q = (search || '').trim();
  return q ? `/doctors?${new URLSearchParams({ search: q })}` : '/doctors';
}

export function specialtyLink(specialisation) {
  return `/doctors?${new URLSearchParams({ specialisation })}`;
}
