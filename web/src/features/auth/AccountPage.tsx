import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react';
import { useAuth } from '../../app/AuthProvider';
import { useTheme } from '../../app/ThemeProvider';
import { apiRequest } from '../../common/api/client';
import type { ThemePreference } from '../../common/api/storage';
import type { HealthResponse } from '../../common/api/types';
import {
  Button,
  ErrorBanner,
  PageHeader,
  Skeleton,
  StatusTag,
  useToast,
} from '../../common/components';
import { formatDateTime, roleLabels } from '../../common/lib/format';
import styles from './AccountPage.module.css';

const themeChoices: { value: ThemePreference; label: string; icon: LucideIcon }[] = [
  { value: 'light', label: 'Claro', icon: Sun },
  { value: 'dark', label: 'Oscuro', icon: Moon },
  { value: 'system', label: 'Sistema', icon: Monitor },
];

export function AccountPage() {
  const { user, logout, refreshProfile } = useAuth();
  const { preference, setPreference } = useTheme();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [refreshingProfile, setRefreshingProfile] = useState(false);
  const [profileError, setProfileError] = useState<unknown>(null);

  const liveQuery = useQuery({
    queryKey: ['account-health', 'live'],
    queryFn: ({ signal }) =>
      apiRequest<HealthResponse>('/health/live', { skipAuth: true, signal }),
    enabled: false,
    retry: false,
  });

  const readinessQuery = useQuery({
    queryKey: ['account-health', 'readiness'],
    queryFn: ({ signal }) =>
      apiRequest<HealthResponse>('/health', { skipAuth: true, signal }),
    enabled: false,
    retry: false,
  });

  const handleRefreshProfile = async () => {
    setRefreshingProfile(true);
    setProfileError(null);
    try {
      await refreshProfile();
      notify('Perfil actualizado.', 'success');
    } catch (error) {
      setProfileError(error);
    } finally {
      setRefreshingProfile(false);
    }
  };

  const handleCheckServer = async () => {
    const [liveResult, readinessResult] = await Promise.all([
      liveQuery.refetch(),
      readinessQuery.refetch(),
    ]);

    if (liveResult.isSuccess && readinessResult.isSuccess) {
      notify('API y base de datos operativas.', 'success');
    } else {
      notify('La comprobación detectó un error en el servidor.', 'error');
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/', { replace: true });
  };

  if (!user) {
    return null;
  }

  const checkingServer = liveQuery.isFetching || readinessQuery.isFetching;

  return (
    <div className={styles.page}>
      <PageHeader
        title="Cuenta"
        description="Datos de sesión en solo lectura, preferencia de tema y comprobación manual del servidor."
        actions={
          <Button variant="secondary" onClick={handleLogout}>
            Cerrar sesión
          </Button>
        }
      />

      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>Perfil</h2>
          <Button
            variant="ghost"
            size="sm"
            loading={refreshingProfile}
            onClick={() => void handleRefreshProfile()}
          >
            Actualizar datos
          </Button>
        </div>

        {profileError !== null && (
          <ErrorBanner
            error={profileError}
            onRetry={() => void handleRefreshProfile()}
          />
        )}

        <dl className={styles.list}>
          <div className={styles.row}>
            <dt className={styles.label}>Nombre completo</dt>
            <dd className={styles.value}>{user.fullName}</dd>
          </div>
          <div className={styles.row}>
            <dt className={styles.label}>Correo electrónico</dt>
            <dd className={styles.value}>{user.email}</dd>
          </div>
          <div className={styles.row}>
            <dt className={styles.label}>Rol</dt>
            <dd className={styles.value}>
              <StatusTag tone="info">{roleLabels[user.role]}</StatusTag>
            </dd>
          </div>
          <div className={styles.row}>
            <dt className={styles.label}>Alta</dt>
            <dd className={`${styles.value} tabular`}>{formatDateTime(user.createdAt)}</dd>
          </div>
          <div className={styles.row}>
            <dt className={styles.label}>Identificador</dt>
            <dd className={styles.monoValue}>{user.id}</dd>
          </div>
        </dl>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>Apariencia</h2>
        </div>
        <div className={styles.themeGroup} role="group" aria-label="Selector de tema">
          {themeChoices.map((choice) => {
            const Icon = choice.icon;
            const active = preference === choice.value;
            return (
              <button
                key={choice.value}
                type="button"
                className={
                  active
                    ? `${styles.themeButton} ${styles.themeButtonActive}`
                    : styles.themeButton
                }
                onClick={() => setPreference(choice.value)}
                aria-pressed={active}
              >
                <Icon className={styles.themeIcon} aria-hidden="true" />
                <span>{choice.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <div>
            <h2 className={styles.sectionTitle}>Estado del servidor</h2>
            <p className={styles.sectionDescription}>
              Ejecuta una comprobación manual contra los endpoints de salud de Tamiz.Api.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            loading={checkingServer}
            onClick={() => void handleCheckServer()}
          >
            Comprobar estado
          </Button>
        </div>

        {liveQuery.isError && (
          <ErrorBanner
            error={liveQuery.error}
            onRetry={() => void liveQuery.refetch()}
          />
        )}

        {readinessQuery.isError && (
          <ErrorBanner
            error={readinessQuery.error}
            onRetry={() => void readinessQuery.refetch()}
          />
        )}

        <div className={styles.list}>
          <div className={styles.row}>
            <div className={styles.healthMeta}>
              <span className={styles.label}>Proceso HTTP</span>
              <span className={styles.healthEndpoint}>GET /health/live</span>
            </div>
            <div className={styles.healthStatusWrap}>
              {liveQuery.isFetching ? (
                <Skeleton width="5.5rem" height="1.5rem" />
              ) : liveQuery.isError ? (
                <StatusTag tone="danger">Sin respuesta</StatusTag>
              ) : liveQuery.data ? (
                <StatusTag tone="success">{liveQuery.data.status ?? 'ok'}</StatusTag>
              ) : (
                <StatusTag tone="neutral">Sin verificar</StatusTag>
              )}
            </div>
          </div>

          <div className={styles.row}>
            <div className={styles.healthMeta}>
              <span className={styles.label}>Base de datos</span>
              <span className={styles.healthEndpoint}>GET /health</span>
            </div>
            <div className={styles.healthStatusWrap}>
              {readinessQuery.isFetching ? (
                <Skeleton width="5.5rem" height="1.5rem" />
              ) : readinessQuery.isError ? (
                <StatusTag tone="danger">Error</StatusTag>
              ) : readinessQuery.data ? (
                <StatusTag
                  tone={readinessQuery.data.database === 'up' ? 'success' : 'warning'}
                >
                  {readinessQuery.data.database ?? readinessQuery.data.status ?? 'ok'}
                </StatusTag>
              ) : (
                <StatusTag tone="neutral">Sin verificar</StatusTag>
              )}
              {readinessQuery.data?.timestamp && (
                <span className={styles.healthTime}>
                  {formatDateTime(readinessQuery.data.timestamp)}
                </span>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}