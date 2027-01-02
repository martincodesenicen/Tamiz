import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import {
  BarChart3,
  Briefcase,
  ClipboardList,
  FileText,
  GitCompare,
  Send,
  User,
} from 'lucide-react';
import { ToastProvider } from './common/components';
import type { UserRole } from './common/api/types';
import { AdaptiveShell } from './app/AdaptiveShell';
import { AppShell, type NavItem } from './app/AppShell';
import { AuthProvider, useAuth } from './app/AuthProvider';
import { PublicShell } from './app/PublicShell';
import { queryClient } from './app/queryClient';
import { RedirectIfAuthenticated, RequireAuth, RequireRole } from './app/RouteGuards';
import { ThemeProvider } from './app/ThemeProvider';
import { AnalysesListPage } from './features/analyses/AnalysesListPage';
import { AnalysisDetailPage } from './features/analyses/AnalysisDetailPage';
import { CompareAnalysesPage } from './features/analyses/CompareAnalysesPage';
import { NewAnalysisPage } from './features/analyses/NewAnalysisPage';
import { AccountPage } from './features/auth/AccountPage';
import { LoginPage } from './features/auth/LoginPage';
import { RegisterPage } from './features/auth/RegisterPage';
import { CvDetailPage } from './features/cvs/CvDetailPage';
import { CvsPage } from './features/cvs/CvsPage';
import { OffersPage } from './features/jobs/OffersPage';
import { VacanciesPage } from './features/jobs/VacanciesPage';
import { ApplicationDetailPage } from './features/pipeline/ApplicationDetailPage';
import { MyApplicationsPage } from './features/pipeline/MyApplicationsPage';
import { VacancyDetailPage } from './features/pipeline/VacancyDetailPage';
import { LandingPage } from './features/public/LandingPage';
import { PublicJobDetailPage } from './features/public/PublicJobDetailPage';
import { PublicJobsPage } from './features/public/PublicJobsPage';

function getNavItems(role: UserRole | null): NavItem[] {
  if (role === 'Candidate') {
    return [
      { to: '/analisis', label: 'Análisis', icon: BarChart3 },
      { to: '/analisis/comparar', label: 'Comparar', icon: GitCompare },
      { to: '/cvs', label: 'Mis CVs', icon: FileText },
      { to: '/ofertas', label: 'Ofertas', icon: Briefcase },
      { to: '/postulaciones', label: 'Postulaciones', icon: Send },
      { to: '/vacantes', label: 'Vacantes abiertas', icon: Briefcase },
      { to: '/cuenta', label: 'Cuenta', icon: User },
    ];
  }

  if (role === 'Recruiter') {
    return [
      { to: '/vacantes-gestion', label: 'Mis vacantes', icon: ClipboardList },
      { to: '/cvs', label: 'CVs', icon: FileText },
      { to: '/analisis', label: 'Análisis', icon: BarChart3 },
      { to: '/analisis/comparar', label: 'Comparar', icon: GitCompare },
      { to: '/vacantes', label: 'Vacantes abiertas', icon: Briefcase },
      { to: '/cuenta', label: 'Cuenta', icon: User },
    ];
  }

  return [{ to: '/cuenta', label: 'Cuenta', icon: User }];
}

function AuthenticatedShell({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return <AppShell navItems={getNavItems(user?.role ?? null)}>{children}</AppShell>;
}

function AdaptiveAppShell({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return (
    <AdaptiveShell navItems={getNavItems(user?.role ?? null)}>{children}</AdaptiveShell>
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
                    <AdaptiveAppShell>
                      <PublicJobsPage />
                    </AdaptiveAppShell>
                  }
                />
                <Route
                  path="/vacantes/:slug"
                  element={
                    <AdaptiveAppShell>
                      <PublicJobDetailPage />
                    </AdaptiveAppShell>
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
                  path="/cvs"
                  element={
                    <AuthenticatedShell>
                      <RequireAuth>
                        <RequireRole roles={['Candidate', 'Recruiter']}>
                          <CvsPage />
                        </RequireRole>
                      </RequireAuth>
                    </AuthenticatedShell>
                  }
                />
                <Route
                  path="/cvs/:id"
                  element={
                    <AuthenticatedShell>
                      <RequireAuth>
                        <RequireRole roles={['Candidate', 'Recruiter']}>
                          <CvDetailPage />
                        </RequireRole>
                      </RequireAuth>
                    </AuthenticatedShell>
                  }
                />
                <Route
                  path="/ofertas"
                  element={
                    <AuthenticatedShell>
                      <RequireAuth>
                        <RequireRole roles={['Candidate']}>
                          <OffersPage />
                        </RequireRole>
                      </RequireAuth>
                    </AuthenticatedShell>
                  }
                />
                <Route
                  path="/analisis"
                  element={
                    <AuthenticatedShell>
                      <RequireAuth>
                        <RequireRole roles={['Candidate', 'Recruiter']}>
                          <AnalysesListPage />
                        </RequireRole>
                      </RequireAuth>
                    </AuthenticatedShell>
                  }
                />
                <Route
                  path="/analisis/nuevo"
                  element={
                    <AuthenticatedShell>
                      <RequireAuth>
                        <RequireRole roles={['Candidate', 'Recruiter']}>
                          <NewAnalysisPage />
                        </RequireRole>
                      </RequireAuth>
                    </AuthenticatedShell>
                  }
                />
                <Route
                  path="/analisis/comparar"
                  element={
                    <AuthenticatedShell>
                      <RequireAuth>
                        <RequireRole roles={['Candidate', 'Recruiter']}>
                          <CompareAnalysesPage />
                        </RequireRole>
                      </RequireAuth>
                    </AuthenticatedShell>
                  }
                />
                <Route
                  path="/analisis/:id"
                  element={
                    <AuthenticatedShell>
                      <RequireAuth>
                        <RequireRole roles={['Candidate', 'Recruiter']}>
                          <AnalysisDetailPage />
                        </RequireRole>
                      </RequireAuth>
                    </AuthenticatedShell>
                  }
                />
                <Route
                  path="/postulaciones"
                  element={
                    <AuthenticatedShell>
                      <RequireAuth>
                        <RequireRole roles={['Candidate']}>
                          <MyApplicationsPage />
                        </RequireRole>
                      </RequireAuth>
                    </AuthenticatedShell>
                  }
                />
                <Route
                  path="/vacantes-gestion"
                  element={
                    <AuthenticatedShell>
                      <RequireAuth>
                        <RequireRole roles={['Recruiter']}>
                          <VacanciesPage />
                        </RequireRole>
                      </RequireAuth>
                    </AuthenticatedShell>
                  }
                />
                <Route
                  path="/vacantes-gestion/:jobId"
                  element={
                    <AuthenticatedShell>
                      <RequireAuth>
                        <RequireRole roles={['Recruiter']}>
                          <VacancyDetailPage />
                        </RequireRole>
                      </RequireAuth>
                    </AuthenticatedShell>
                  }
                />
                <Route
                  path="/postulaciones/:applicationId"
                  element={
                    <AuthenticatedShell>
                      <RequireAuth>
                        <RequireRole roles={['Recruiter']}>
                          <ApplicationDetailPage />
                        </RequireRole>
                      </RequireAuth>
                    </AuthenticatedShell>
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
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}