import { Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import ProtectedRoute from '../components/common/ProtectedRoute';
import PageLoader from '../components/common/PageLoader';
import ScrollToTop from '../components/common/ScrollToTop';
import DashboardLayout from '../components/layouts/DashboardLayout';
import PublicLayout from '../components/layouts/PublicLayout';
import { useAuth } from '../contexts/authContext';
import { Pages } from './pages';
import { ROUTES } from './routeTable';

const render = ({ path, page }) => {
  const Page = Pages[page];
  return <Route key={path} path={path} element={<Page />} />;
};

// Settings works for everyone: inside the role dashboard when signed in, on the public site otherwise.
function SettingsLayout() {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <DashboardLayout /> : <PublicLayout contained />;
}

export default function AppRoutes() {
  return (
    <Suspense fallback={<PageLoader fullScreen />}>
      <ScrollToTop />
      <Routes>
        <Route element={<PublicLayout />}>
          {ROUTES.public.map(render)}
          <Route path="*" element={<Pages.NotFound />} />
        </Route>

        {ROUTES.auth.map(render)}

        {['patient', 'doctor', 'admin'].map((role) => (
          <Route
            key={role}
            element={
              <ProtectedRoute allowedRole={role}>
                <DashboardLayout role={role} />
              </ProtectedRoute>
            }
          >
            {ROUTES[role].map(render)}
          </Route>
        ))}

        <Route element={<SettingsLayout />}>
          <Route path="/settings" element={<Pages.Settings />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
