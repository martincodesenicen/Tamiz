import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, Link } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Briefcase,
  FileText,
  GitCompare,
  Menu,
  Monitor,
  Moon,
  Send,
  Sun,
  User,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { ThemePreference } from '../common/api/storage';
import type { UserRole } from '../common/api/types';
import { Button } from '../common/components';
import { roleLabels } from '../common/lib/format';
import { useAuth } from './AuthProvider';
import { useTheme } from './ThemeProvider';
import styles from './AppShell.module.css';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

export function getNavItemsForRole(role: UserRole | null): NavItem[] {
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
      { to: '/vacantes-gestion', label: 'Vacantes', icon: Briefcase },
      { to: '/cvs', label: 'CVs', icon: FileText },
      { to: '/analisis', label: 'Análisis', icon: BarChart3 },
      { to: '/analisis/comparar', label: 'Comparar', icon: GitCompare },
      { to: '/cuenta', label: 'Cuenta', icon: User },
    ];
  }

  if (role === 'Admin') {
    return [{ to: '/cuenta', label: 'Cuenta', icon: User }];
  }

  return [{ to: '/', label: 'Estado del servicio', icon: Activity }];
}

const themeOptions: { value: ThemePreference; label: string; icon: LucideIcon }[] = [
  { value: 'light', label: 'Tema claro', icon: Sun },
  { value: 'dark', label: 'Tema oscuro', icon: Moon },
  { value: 'system', label: 'Tema del sistema', icon: Monitor },
];

export interface AppShellProps {
  navItems?: NavItem[];
  wide?: boolean;
  children: ReactNode;
}

export function AppShell({ navItems, wide = false, children }: AppShellProps) {
  const { user, logout } = useAuth();
  const { preference, setPreference } = useTheme();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const items = navItems ?? getNavItemsForRole(user?.role ?? null);

  useEffect(() => {
    if (!drawerOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDrawerOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [drawerOpen]);

  const renderBrand = () => (
    <Link to="/" className={styles.brand} onClick={() => setDrawerOpen(false)}>
      <img
        src="/logo.png"
        alt=""
        className={styles.logo}
        onError={(event) => {
          event.currentTarget.style.display = 'none';
        }}
      />
      <span>Tamiz</span>
    </Link>
  );

  const renderNavLinks = (closeOnSelect: boolean) => (
    <nav aria-label="Navegación principal">
      <ul className={styles.navList}>
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.to}>
              <NavLink
                to={item.to}
                end={item.to === '/' || item.to === '/analisis'}
                className={({ isActive }) =>
                  isActive ? `${styles.navLink} ${styles.navLinkActive}` : styles.navLink
                }
                onClick={closeOnSelect ? () => setDrawerOpen(false) : undefined}
              >
                <Icon className={styles.navIcon} aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );

  const renderFooter = () => (
    <div className={styles.sidebarFooter}>
      {user && (
        <div className={styles.userSummary}>
          <span className={styles.userName}>{user.fullName}</span>
          <span className={styles.userRole}>{roleLabels[user.role]}</span>
        </div>
      )}
      <div className={styles.themeGroup} role="group" aria-label="Preferencia de tema">
        {themeOptions.map((opt) => {
          const Icon = opt.icon;
          const active = preference === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              className={
                active ? `${styles.themeButton} ${styles.themeButtonActive}` : styles.themeButton
              }
              onClick={() => setPreference(opt.value)}
              aria-label={opt.label}
              aria-pressed={active}
            >
              <Icon className={styles.themeIcon} aria-hidden="true" />
            </button>
          );
        })}
      </div>
      {user && (
        <Button variant="ghost" size="sm" fullWidth onClick={logout}>
          Cerrar sesión
        </Button>
      )}
    </div>
  );

  return (
    <>
      <a href="#main-content" className={styles.skipLink}>
        Ir al contenido principal
      </a>
      <div className={styles.layout}>
        <aside className={styles.sidebar}>
          <div className={styles.sidebarTop}>
            {renderBrand()}
            {renderNavLinks(false)}
          </div>
          {renderFooter()}
        </aside>

        <header className={styles.mobileHeader}>
          {renderBrand()}
          <button
            type="button"
            className={styles.menuButton}
            onClick={() => setDrawerOpen(true)}
            aria-label="Abrir menú de navegación"
            aria-expanded={drawerOpen}
            aria-controls="mobile-navigation-drawer"
          >
            <Menu aria-hidden="true" />
          </button>
        </header>

        {drawerOpen && (
          <div
            className={styles.drawerBackdrop}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                setDrawerOpen(false);
              }
            }}
          >
            <div
              id="mobile-navigation-drawer"
              className={styles.drawerPanel}
              role="dialog"
              aria-modal="true"
              aria-label="Menú de navegación"
            >
              <div className={styles.sidebarTop}>
                <div className={styles.drawerHeader}>
                  {renderBrand()}
                  <button
                    type="button"
                    className={styles.menuButton}
                    onClick={() => setDrawerOpen(false)}
                    aria-label="Cerrar menú"
                  >
                    <X aria-hidden="true" />
                  </button>
                </div>
                {renderNavLinks(true)}
              </div>
              {renderFooter()}
            </div>
          </div>
        )}

        <main id="main-content" className={styles.main}>
          <div className={wide ? `${styles.content} ${styles.contentWide}` : styles.content}>
            {children}
          </div>
        </main>
      </div>
    </>
  );
}