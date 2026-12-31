import { useEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

// Opening a new page starts at the top, like a normal page load. Back/Forward
// (POP) keep the browser's own scroll restoration, and changing only the query
// string (filters, search) doesn't jump.
export default function ScrollToTop() {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();

  useEffect(() => {
    if (navigationType !== 'POP') window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname, navigationType]);

  return null;
}
