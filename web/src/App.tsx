import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { Briefcase, User } from 'lucide-react';
import { ToastProvider } from './common/components';
import type { UserRole } from './common/api/types';
import { AdaptiveShell } from './app/AdaptiveShell';
import { AppShell, type NavItem } from './app/AppShell';
import { AuthProvider, useAuth } from './app/AuthProvider';
import { PublicShell } from './app/PublicShell';
import { queryClient } from './app/queryClient';
import { RedirectIfAuthenticated, RequireAuth } from './app/RouteGuards';
import { ThemeProvider } from './app/ThemeProvider';
import { AccountPage } from './features/auth/AccountPage';
import { LoginPage } from './features/auth/LoginPage';
import { RegisterPage } from './features/auth/RegisterPage';
import { LandingPage } from './features/public/LandingPage';
import { PublicJobDetailPage } from './features/public/PublicJobDetailPage';
import { PublicJobsPage } from './features/public/PublicJobsPage';

function getStage2NavItems(role: UserRole | null): NavItem[] {
  if (role === 'Admin') {
    return [{ to: '/cuenta', label: 'Cuenta', icon: User }];
  }
  return [
    { to: '/vacantes', label: 'Vacantes abiertas', icon: Briefcase },
    { to: '/cuenta', label: 'Cuenta', icon: User },
  ];
}

function AuthenticatedShell({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return <AppShell navItems={getStage2NavItems(user?.role ?? null)}>{children}</AppShell>;
}

function AdaptiveStage2Shell({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return (
    <AdaptiveShell navItems={getStage2NavItems(user?.role ?? null)}>
      {children}
    </AdaptiveShell>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter>
              <Routes>
                <Route
                  path="/"
                  element={
                    <PublicShell>
                      <LandingPage />
                    </PublicShell>
                  }
                />
                <Route
                  path="/vacantes"
                  element={
                    <AdaptiveStage2Shell>
                      <PublicJobsPage />
                    </AdaptiveStage2Shell>
                  }
                />
                <Route
                  path="/vacantes/:slug"
                  element={
                    <AdaptiveStage2Shell>
                      <PublicJobDetailPage />
                    </AdaptiveStage2Shell>
                  }
                />
                <Route
                  path="/login"
                  element={
                    <PublicShell narrow>
                      <RedirectIfAuthenticated>
                        <LoginPage />
                      </RedirectIfAuthenticated>
                    </PublicShell>
                  }
                />
                <Route
                  path="/registro"
                  element={
                    <PublicShell narrow>
                      <RedirectIfAuthenticated>
                        <RegisterPage />
                      </RedirectIfAuthenticated>
                    </PublicShell>
                  }
                />
                <Route
                  path="/cuenta"
                  element={
                    <AuthenticatedShell>
                      <RequireAuth>
                        <AccountPage />
                      </RequireAuth>
                    </AuthenticatedShell>
                  }
                />
                <Route path="/analisis" element={<Navigate to="/cuenta" replace />} />
                <Route path="/vacantes-gestion" element={<Navigate to="/cuenta" replace />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}