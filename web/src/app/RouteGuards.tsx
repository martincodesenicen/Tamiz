import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import type { UserRole } from '../common/api/types';
import { EmptyState, ErrorBanner, SkeletonRows } from '../common/components';
import { getDefaultRouteForRole, useAuth } from './AuthProvider';

export function RequireAuth({ children }: { children: ReactNode }) {
  const { status, sessionError, retrySession } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return <SkeletonRows count={4} label="Verificando sesión" />;
  }

  if (sessionError) {
    return <ErrorBanner error={sessionError} onRetry={() => void retrySession()} />;
  }

  if (status !== 'authenticated') {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }

  return <>{children}</>;
}

export function RequireRole({
  roles,
  children,
}: {
  roles: UserRole[];
  children: ReactNode;
}) {
  const { user, status } = useAuth();

  if (status === 'loading') {
    return <SkeletonRows count={4} label="Verificando permisos" />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!roles.includes(user.role)) {
    return (
      <EmptyState
        title="No tenés acceso a esta sección"
        description="Tu rol actual no tiene permisos para visualizar esta vista."
      />
    );
  }

  return <>{children}</>;
}

export function RedirectIfAuthenticated({ children }: { children: ReactNode }) {
  const { status, user } = useAuth();

  if (status === 'loading') {
    return <SkeletonRows count={3} label="Cargando" />;
  }

  if (status === 'authenticated' && user) {
    return <Navigate to={getDefaultRouteForRole(user.role)} replace />;
  }

  return <>{children}</>;
}