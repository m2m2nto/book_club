import type { PropsWithChildren } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';

import { useAuth } from '../hooks/use-auth';
import { t } from '../lib/i18n';

export const ProtectedRoute = ({ children }: PropsWithChildren) => {
  const authQuery = useAuth();
  const location = useLocation();

  if (authQuery.isLoading) {
    return (
      <div className="page-shell flex min-h-screen items-center justify-center">
        <p role="status">{t('Loading…')}</p>
      </div>
    );
  }

  if (!authQuery.data) {
    const redirectTo = encodeURIComponent(
      `${location.pathname}${location.search}`,
    );
    return <Navigate to={`/login?next=${redirectTo}`} replace />;
  }

  return <>{children}</>;
};

// For pages only an organizer can use. The server checks this again.
export const AdminRoute = () =>
  useAuth().data?.role === 'admin' ? <Outlet /> : <Navigate replace to="/" />;
