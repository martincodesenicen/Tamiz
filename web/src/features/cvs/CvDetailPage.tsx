import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../../common/api/errors';
import { toNullableNumber } from '../../common/api/numeric';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  PageHeader,
  Skeleton,
  SkeletonRows,
  StatusTag,
  useToast,
  type StatusTone,
} from '../../common/components';
import { cvFormatLabels, formatBytes, formatDateTime } from '../../common/lib/format';
import { deleteCv, fetchCvById } from './api';
import styles from './CvDetailPage.module.css';

function warningToneForSeverity(severity: string): StatusTone {
  const normalized = severity.trim().toLowerCase();
  if (normalized === 'high' || normalized === 'error' || normalized === 'critical') {
    return 'danger';
  }
  if (normalized === 'medium' || normalized === 'warning' || normalized === 'warn') {
    return 'warning';
  }
  return 'info';
}

export function CvDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const [confirmOpen, setConfirmOpen] = useState(false);

  const cvQuery = useQuery({
    queryKey: ['cv', id],
    queryFn: ({ signal }) => fetchCvById(id, signal),
    enabled: id.length > 0,
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteCv(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['cvs'] });
      void queryClient.invalidateQueries({ queryKey: ['candidate-cvs-picker'] });
      notify('CV eliminado.', 'success');
      navigate('/cvs', { replace: true });
    },
  });

  if (cvQuery.isPending) {
    return (
      <section className={styles.section}>
        <Skeleton width="7rem" height="1rem" />
        <Skeleton width="50%" height="2rem" />
        <SkeletonRows count={5} label="Cargando detalle del CV" />
      </section>
    );
  }

  if (cvQuery.isError) {
    const isNotFound = cvQuery.error instanceof ApiError && cvQuery.error.status === 404;
    return (
      <section className={styles.section}>
        <Link to="/cvs" className={styles.backLink}>
          Volver a CVs
        </Link>
        {isNotFound ? (
          <EmptyState
            title="CV no encontrado"
            description="El documento no existe o no pertenece a tu cuenta."
            action={
              <Link to="/cvs" className={styles.primaryLink}>
                Ir a mis CVs
              </Link>
            }
          />
        ) : (
          <ErrorBanner error={cvQuery.error} onRetry={() => void cvQuery.refetch()} />
        )}
      </section>
    );
  }

  const cv = cvQuery.data;
  const pageCount = toNullableNumber(cv.pageCount);

  return (
    <section className={styles.section}>
      <Link to="/cvs" className={styles.backLink}>
        Volver a CVs
      </Link>

      <PageHeader
        title={cv.label}
        description={cv.originalFileName}
        actions={
          <div className={styles.headerActions}>
            <Link
              to={`/analisis/nuevo?cvDocumentId=${encodeURIComponent(cv.id)}`}
              className={styles.primaryLink}
            >
              Analizar contra oferta
            </Link>
            <Button
              variant="secondary"
              onClick={() => {
                deleteMutation.reset();
                setConfirmOpen(true);
              }}
            >
              Eliminar
            </Button>
          </div>
        }
      />

      {cv.isDuplicateForOwner && (
        <p className={styles.notice} role="status">
          El contenido extraído coincide con otro CV ya cargado en tu cuenta (mismo hash).
        </p>
      )}

      <dl className={styles.metaList}>
        <div className={styles.metaItem}>
          <dt className={styles.metaLabel}>Formato de origen</dt>
          <dd className={styles.metaValue}>{cvFormatLabels[cv.sourceFormat]}</dd>
        </div>
        <div className={styles.metaItem}>
          <dt className={styles.metaLabel}>Tamaño</dt>
          <dd className={`${styles.metaValue} tabular`}>{formatBytes(cv.sizeBytes)}</dd>
        </div>
        <div className={styles.metaItem}>
          <dt className={styles.metaLabel}>Páginas</dt>
          <dd className={`${styles.metaValue} tabular`}>
            {pageCount !== null ? pageCount : 'No aplica'}
          </dd>
        </div>
        <div className={styles.metaItem}>
          <dt className={styles.metaLabel}>Fecha de carga</dt>
          <dd className={`${styles.metaValue} tabular`}>{formatDateTime(cv.createdAt)}</dd>
        </div>
        <div className={styles.metaItem}>
          <dt className={styles.metaLabel}>Hash de contenido</dt>
          <dd className={styles.monoValue}>{cv.contentHash}</dd>
        </div>
        <div className={styles.metaItem}>
          <dt className={styles.metaLabel}>Identificador</dt>
          <dd className={styles.monoValue}>{cv.id}</dd>
        </div>
      </dl>

      <section className={styles.block}>
        <h2 className={styles.blockTitle}>Alertas de legibilidad ATS</h2>
        {cv.formatWarnings.length === 0 ? (
          <p className={styles.mutedText}>No se detectaron alertas estructurales en este documento.</p>
        ) : (
          <ul className={styles.warningList}>
            {cv.formatWarnings.map((warning, index) => (
              <li key={`${warning.code}-${index}`} className={styles.warningItem}>
                <div className={styles.warningTop}>
                  <StatusTag tone={warningToneForSeverity(warning.severity)}>
                    {warning.severity}
                  </StatusTag>
                  <span className={styles.warningCode}>{warning.code}</span>
                </div>
                <p className={styles.warningMessage}>{warning.message}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={styles.block}>
        <h2 className={styles.blockTitle}>Texto extraído</h2>
        <pre className={styles.extractedText}>{cv.extractedText}</pre>
      </section>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => {
          if (!deleteMutation.isPending) {
            deleteMutation.reset();
            setConfirmOpen(false);
          }
        }}
        onConfirm={() => deleteMutation.mutate()}
        title="Eliminar CV"
        description={`Se eliminará "${cv.label}". Si está vinculado a postulaciones o registros protegidos, el servidor rechazará la operación.`}
        confirmLabel="Eliminar"
        destructive
        busy={deleteMutation.isPending}
        error={deleteMutation.error}
      />
    </section>
  );
}