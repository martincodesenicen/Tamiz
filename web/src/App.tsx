import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { Activity } from 'lucide-react';
import { ToastProvider } from './common/components';
import { AppShell } from './app/AppShell';
import { AuthProvider } from './app/AuthProvider';
import { HealthCheckView } from './app/HealthCheckView';
import { queryClient } from './app/queryClient';
import { ThemeProvider } from './app/ThemeProvider';

const foundationNav = [{ to: '/', label: 'Estado del servicio', icon: Activity }];

export function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter>
              <AppShell navItems={foundationNav}>
                <Routes>
                  <Route path="/" element={<HealthCheckView />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </AppShell>
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}