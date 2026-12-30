import { AlertCircle } from 'lucide-react';
import { ApiError } from '../api/errors';
import { Button } from './Button';
import styles from './ErrorBanner.module.css';

export interface ErrorBannerProps {
  error: unknown;
  title?: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export function ErrorBanner({
  error,
  title,
  onRetry,
  retryLabel = 'Reintentar',
}: ErrorBannerProps) {
  const resolvedTitle =
    title ?? (error instanceof ApiError ? error.title : 'No se pudo cargar la información');
  const resolvedDetail =
    error instanceof ApiError
      ? error.detail || 'Intentá nuevamente en unos instantes.'
      : error instanceof Error
        ? error.message
        : 'Ocurrió un error inesperado.';

  return (
    <div className={styles.banner} role="alert">
      <div className={styles.content}>
        <AlertCircle className={styles.icon} aria-hidden="true" />
        <div className={styles.text}>
          <p className={styles.title}>{resolvedTitle}</p>
          <p className={styles.detail}>{resolvedDetail}</p>
        </div>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          {retryLabel}
        </Button>
      )}
    </div>
  );
}