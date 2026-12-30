import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Menu, Monitor, Moon, Sun, X, type LucideIcon } from 'lucide-react';
import type { ThemePreference } from '../common/api/storage';
import { Button } from '../common/components';
import { useAuth } from './AuthProvider';
import { useTheme } from './ThemeProvider';
import styles from './PublicShell.module.css';

const themeOptions: { value: ThemePreference; label: string; icon: LucideIcon }[] = [
  { value: 'light', label: 'Tema claro', icon: Sun },
  { value: 'dark', label: 'Tema oscuro', icon: Moon },
  { value: 'system', label: 'Tema del sistema', icon: Monitor },
];

export interface PublicShellProps {
  narrow?: boolean;
  children: ReactNode;
}

export function PublicShell({ narrow = false, children }: PublicShellProps) {
  const { status, user, logout } = useAuth();
  const { preference, setPreference } = useTheme();
  const [drawerOpen, setDrawerOpen] = useState(false);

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

  const isAuthenticated = status === 'authenticated' && user !== null;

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

  return (
    <div className={styles.page}>
      <a href="#main-content" className={styles.skipLink}>
        Ir al contenido principal
      </a>

      <header className={styles.header}>
        <div className={styles.headerInner}>
          <div className={styles.left}>
            {renderBrand()}
            <nav className={styles.desktopNav} aria-label="Navegación pública">
              <NavLink
                to="/vacantes"
                className={({ isActive }) =>
                  isActive ? `${styles.navLink} ${styles.navLinkActive}` : styles.navLink
                }
              >
                Vacantes
              </NavLink>
            </nav>
          </div>

          <div className={styles.desktopActions}>
            <div className={styles.themeGroup} role="group" aria-label="Preferencia de tema">
              {themeOptions.map((opt) => {
                const Icon = opt.icon;
                const active = preference === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    className={
                      active
                        ? `${styles.themeButton} ${styles.themeButtonActive}`
                        : styles.themeButton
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

            {isAuthenticated ? (
              <Link to="/cuenta" className={styles.actionLinkSecondary}>
                Mi cuenta
              </Link>
            ) : (
              <>
                <Link to="/login" className={styles.actionLinkGhost}>
                  Ingresar
                </Link>
                <Link to="/registro" className={styles.actionLinkPrimary}>
                  Crear cuenta
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            className={styles.mobileMenuButton}
            onClick={() => setDrawerOpen(true)}
            aria-label="Abrir menú"
            aria-expanded={drawerOpen}
            aria-controls="public-mobile-drawer"
          >
            <Menu aria-hidden="true" />
          </button>
        </div>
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
            id="public-mobile-drawer"
            className={styles.drawerPanel}
            role="dialog"
            aria-modal="true"
            aria-label="Menú público"
          >
            <div className={styles.drawerTop}>
              <div className={styles.drawerHeader}>
                {renderBrand()}
                <button
                  type="button"
                  className={styles.mobileMenuButton}
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Cerrar menú"
                >
                  <X aria-hidden="true" />
                </button>
              </div>

              <nav aria-label="Enlaces principales">
                <ul className={styles.drawerNavList}>
                  <li>
                    <NavLink
                      to="/vacantes"
                      className={({ isActive }) =>
                        isActive
                          ? `${styles.drawerNavLink} ${styles.drawerNavLinkActive}`
                          : styles.drawerNavLink
                      }
                      onClick={() => setDrawerOpen(false)}
                    >
                      Vacantes
                    </NavLink>
                  </li>
                  {isAuthenticated && (
                    <li>
                      <NavLink
                        to="/cuenta"
                        className={({ isActive }) =>
                          isActive
                            ? `${styles.drawerNavLink} ${styles.drawerNavLinkActive}`
                            : styles.drawerNavLink
                        }
                        onClick={() => setDrawerOpen(false)}
                      >
                        Mi cuenta
                      </NavLink>
                    </li>
                  )}
                </ul>
              </nav>
            </div>

            <div className={styles.drawerFooter}>
              <div className={styles.drawerThemeGroup} role="group" aria-label="Preferencia de tema">
                {themeOptions.map((opt) => {
                  const Icon = opt.icon;
                  const active = preference === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      className={
                        active
                          ? `${styles.drawerThemeButton} ${styles.drawerThemeButtonActive}`
                          : styles.drawerThemeButton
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

              {isAuthenticated ? (
                <Button
                  variant="ghost"
                  fullWidth
                  onClick={() => {
                    setDrawerOpen(false);
                    logout();
                  }}
                >
                  Cerrar sesión
                </Button>
              ) : (
                <>
                  <Link
                    to="/login"
                    className={styles.drawerActionLinkSecondary}
                    onClick={() => setDrawerOpen(false)}
                  >
                    Ingresar
                  </Link>
                  <Link
                    to="/registro"
                    className={styles.drawerActionLinkPrimary}
                    onClick={() => setDrawerOpen(false)}
                  >
                    Crear cuenta
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <main id="main-content" className={styles.main}>
        <div className={narrow ? `${styles.content} ${styles.contentNarrow}` : styles.content}>
          {children}
        </div>
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <div className={styles.footerMeta}>
            <span className={styles.footerBrand}>Tamiz</span>
            <span className={styles.footerNote}>
              Evaluación ATS explicable para candidatos y recruiters.
            </span>
          </div>
          <nav className={styles.footerLinks} aria-label="Pie de página">
            <Link to="/vacantes" className={styles.footerLink}>
              Vacantes abiertas
            </Link>
            {isAuthenticated ? (
              <Link to="/cuenta" className={styles.footerLink}>
                Mi cuenta
              </Link>
            ) : (
              <>
                <Link to="/login" className={styles.footerLink}>
                  Ingresar
                </Link>
                <Link to="/registro" className={styles.footerLink}>
                  Crear cuenta
                </Link>
              </>
            )}
          </nav>
        </div>
      </footer>
    </div>
  );
}