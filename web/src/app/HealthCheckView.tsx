import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../common/api/client';
import type { HealthResponse } from '../common/api/types';
import {
  Button,
  ErrorBanner,
  PageHeader,
  Skeleton,
  StatusTag,
  useToast,
} from '../common/components';
import { formatDateTime } from '../common/lib/format';
import styles from './HealthCheckView.module.css';

export function HealthCheckView() {
  const { notify } = useToast();

  const liveQuery = useQuery({
    queryKey: ['health', 'live'],
    queryFn: ({ signal }) => apiRequest<HealthResponse>('/health/live', { signal, skipAuth: true }),
    retry: false,
  });

  const readinessQuery = useQuery({
    queryKey: ['health', 'readiness'],
    queryFn: ({ signal }) => apiRequest<HealthResponse>('/health', { signal, skipAuth: true }),
    retry: false,
  });

  const checkReadiness = async () => {
    const result = await readinessQuery.refetch();
    if (result.isSuccess) {
      notify('Conexión con API y base de datos verificada.', 'success');
    } else if (result.error) {
      notify('No se pudo verificar la base de datos.', 'error');
    }
  };

  return (
    <section className={styles.section}>
      <PageHeader
        title="Estado del servicio"
        description="Comprobación de conectividad contra Tamiz.Api desde la base del frontend."
        actions={
          <div className={styles.actions}>
            <Button
              variant="secondary"
              loading={liveQuery.isFetching}
              onClick={() => void liveQuery.refetch()}
            >
              Verificar proceso
            </Button>
            <Button
              variant="primary"
              loading={readinessQuery.isFetching}
              onClick={() => void checkReadiness()}
            >
              Verificar base de datos
            </Button>
          </div>
        }
      />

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

      <div>
        <div className={styles.row}>
          <div className={styles.meta}>
            <span className={styles.label}>Proceso HTTP</span>
            <span className={styles.endpoint}>GET /health/live</span>
          </div>
          {liveQuery.isLoading ? (
            <Skeleton width="5.5rem" height="1.5rem" />
          ) : liveQuery.isError ? (
            <StatusTag tone="danger">Sin respuesta</StatusTag>
          ) : (
            <StatusTag tone="success">
              {liveQuery.data?.status ?? 'ok'}
            </StatusTag>
          )}
        </div>

        <div className={styles.row}>
          <div className={styles.meta}>
            <span className={styles.label}>Base de datos</span>
            <span className={styles.endpoint}>GET /health</span>
            {readinessQuery.data?.timestamp && (
              <span className={styles.timestamp}>
                {formatDateTime(readinessQuery.data.timestamp)}
              </span>
            )}
          </div>
          {readinessQuery.isLoading ? (
            <Skeleton width="5.5rem" height="1.5rem" />
          ) : readinessQuery.isError ? (
            <StatusTag tone="danger">Error</StatusTag>
          ) : (
            <StatusTag tone={readinessQuery.data?.database === 'up' ? 'success' : 'warning'}>
              {readinessQuery.data?.database ?? readinessQuery.data?.status ?? 'ok'}
            </StatusTag>
          )}
        </div>
      </div>
    </section>
  );
}