import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../../common/api/errors';
import {
  EmptyState,
  ErrorBanner,
  PageHeader,
  Skeleton,
  SkeletonRows,
  useToast,
} from '../../common/components';
import { AnalysisReportView } from './AnalysisReportView';
import { fetchAnalysisById, retrySemanticAnalysis } from './api';
import styles from './AnalysisDetailPage.module.css';

export function AnalysisDetailPage() {
  const { id = '' } = useParams();
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const analysisQuery = useQuery({
    queryKey: ['analysis', id],
    queryFn: ({ signal }) => fetchAnalysisById(id, signal),
    enabled: id.length > 0,
  });

  const retryMutation = useMutation({
    mutationFn: () => retrySemanticAnalysis(id),
    onSuccess: (updated) => {
      queryClient.setQueryData(['analysis', id], updated);
      void queryClient.invalidateQueries({ queryKey: ['analyses'] });
      if (updated.status === 'Completed') {
        notify('Evaluación semántica completada.', 'success');
      } else {
        notify('El reintento no completó la etapa semántica; se conserva el puntaje determinista.', 'info');
      }
    },
  });

  if (analysisQuery.isPending) {
    return (
      <section className={styles.section}>
        <Skeleton width="8rem" height="1rem" />
        <Skeleton width="55%" height="2rem" />
        <SkeletonRows count={6} label="Cargando detalle del análisis" />
      </section>
    );
  }

  if (analysisQuery.isError) {
    const isNotFound =
      analysisQuery.error instanceof ApiError && analysisQuery.error.status === 404;
    return (
      <section className={styles.section}>
        <Link to="/analisis" className={styles.backLink}>
          Volver a análisis
        </Link>
        {isNotFound ? (
          <EmptyState
            title="Análisis no encontrado"
            description="El registro solicitado no existe o no pertenece a tu cuenta."
            action={
              <Link to="/analisis" className={styles.secondaryLink}>
                Ver historial de análisis
              </Link>
            }
          />
        ) : (
          <ErrorBanner
            error={analysisQuery.error}
            onRetry={() => void analysisQuery.refetch()}
          />
        )}
      </section>
    );
  }

  const analysis = analysisQuery.data;

  return (
    <section className={styles.section}>
      <Link to="/analisis" className={styles.backLink}>
        Volver a análisis
      </Link>

      <PageHeader
        title={analysis.jobTitle}
        description={`CV evaluado: ${analysis.cvLabel}`}
        actions={
          <div className={styles.headerActions}>
            <Link
              to={`/analisis/comparar?jobPostingId=${encodeURIComponent(analysis.jobPostingId)}`}
              className={styles.secondaryLink}
            >
              Comparar evolución
            </Link>
            <Link
              to={`/analisis/nuevo?jobPostingId=${encodeURIComponent(analysis.jobPostingId)}&cvDocumentId=${encodeURIComponent(analysis.cvDocumentId)}`}
              className={styles.secondaryLink}
            >
              Volver a analizar
            </Link>
          </div>
        }
      />

      <AnalysisReportView
        analysis={analysis}
        onRetrySemantic={() => retryMutation.mutate()}
        retrying={retryMutation.isPending}
        retryError={retryMutation.error}
      />
    </section>
  );
}