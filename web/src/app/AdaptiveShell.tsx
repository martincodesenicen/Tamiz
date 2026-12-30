import type { ReactNode } from 'react';
import { AppShell, type NavItem } from './AppShell';
import { useAuth } from './AuthProvider';
import { PublicShell } from './PublicShell';

export interface AdaptiveShellProps {
  navItems?: NavItem[];
  wide?: boolean;
  children: ReactNode;
}

export function AdaptiveShell({ navItems, wide = false, children }: AdaptiveShellProps) {
  const { status, user } = useAuth();

  if (status === 'authenticated' && user) {
    return (
      <AppShell navItems={navItems} wide={wide}>
        {children}
      </AppShell>
    );
  }

  return <PublicShell>{children}</PublicShell>;
}