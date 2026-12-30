import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { GitCompare } from 'lucide-react';
import { ApiError } from '../../common/api/errors';
import { toNullableNumber, toNumber } from '../../common/api/numeric';
import type { AnalysisComparisonPoint, AnalysisStatus } from '../../common/api/types';
import {
  DataTable,
  EmptyState,
  ErrorBanner,
  Field,
  PageHeader,
  Select,
  SkeletonRows,
  StatusTag,
  type DataTableColumn,
  type StatusTone,
} from '../../common/components';
import {
  analysisStatusLabels,
  formatDateTime,
  formatDelta,
  formatScore,
} from '../../common/lib/format';
import { fetchJobs } from '../jobs/api';
import { compareAnalyses } from './api';
import { ComparisonChart } from './ComparisonChart';
import styles from './CompareAnalysesPage.module.css';

const statusTones: Record<AnalysisStatus, StatusTone> = {
  Completed: 'success',
  PendingSemantic: 'warning',
  SemanticFailed: 'danger',
};

function deltaClassName(raw: number | null): string {
  if (raw === null || raw === 0) {
    return styles.deltaNeutral;
  }
  return raw > 0 ? styles.deltaPositive : styles.deltaNegative;
}

export function CompareAnalysesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const jobPostingId = searchParams.get('jobPostingId') ?? '';

  const jobsQuery = useQuery({
    queryKey: ['jobs', 'compare-picker'],
    queryFn: ({ signal }) => fetchJobs({ page: 1, pageSize: 50, signal }),
  });

  const jobItems = jobsQuery.data?.items ?? [];

  const comparisonQuery = useQuery({
    queryKey: ['analyses-compare', jobPostingId],
    queryFn: ({ signal }) => compareAnalyses(jobPostingId, signal),
    enabled: jobPostingId.length > 0,
  });

  const handleJobSelect = (nextJobId: string) => {
    const next = new URLSearchParams(searchParams);
    if (nextJobId) {
      next.set('jobPostingId', nextJobId);
    } else {
      next.delete('jobPostingId');
    }
    setSearchParams(next);
  };

  const columns: DataTableColumn<AnalysisComparisonPoint>[] = [
    {
      key: 'run',
      header: 'Corrida',
      render: (point) => (
        <div className={styles.mainCell}>
          <Link to={`/analisis/${point.analysisRunId}`} className={styles.rowLink}>
            {point.cvLabel}
          </Link>
          <span className={`${styles.subMeta} tabular`}>{formatDateTime(point.createdAt)}</span>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Estado',
      render: (point) => (
        <StatusTag tone={statusTones[point.status]}>
          {analysisStatusLabels[point.status]}
        </StatusTag>
      ),
    },
    {
      key: 'final',
      header: 'Final',
      align: 'right',
      render: (point) => (
        <div className={styles.mainCell}>
          <span className="mono tabular">{formatScore(point.finalScore)}</span>
          <span className={deltaClassName(toNullableNumber(point.deltaFinalScore))}>
            {formatDelta(point.deltaFinalScore)}
          </span>
        </div>
      ),
    },
    {
      key: 'det',
      header: 'Det.',
      align: 'right',
      render: (point) => (
        <div className={styles.mainCell}>
          <span className="mono tabular">{formatScore(point.deterministicScore)}</span>
          <span className={deltaClassName(toNullableNumber(point.deltaDeterministicScore))}>
            {formatDelta(point.deltaDeterministicScore)}
          </span>
        </div>
      ),
    },
    {
      key: 'ai',
      header: 'IA',
      align: 'right',
      render: (point) => (
        <div className={styles.mainCell}>
          <span className="mono tabular">{formatScore(point.aiScore)}</span>
          <span className={deltaClassName(toNullableNumber(point.deltaAiScore))}>
            {formatDelta(point.deltaAiScore)}
          </span>
        </div>
      ),
    },
    {
      key: 'mustHaves',
      header: 'Obligatorios',
      render: (point) => (
        <div className={styles.changesList}>
          <span className="tabular">
            {toNumber(point.mustHavesMet)}/{toNumber(point.mustHavesTotal)}
          </span>
          {point.newlyMatchedMustHaves.length > 0 && (
            <span className={styles.changeGain}>
              Sumados: {point.newlyMatchedMustHaves.join(', ')}
            </span>
          )}
          {point.newlyMissingMustHaves.length > 0 && (
            <span className={styles.changeLoss}>
              Perdidos: {point.newlyMissingMustHaves.join(', ')}
            </span>
          )}
        </div>
      ),
    },
  ];

  return (
    <section className={styles.section}>
      <PageHeader
        title="Comparar análisis"
        description="Evolución cronológica de tus evaluaciones para una misma oferta o vacante."
      />

      {jobsQuery.isError ? (
        <ErrorBanner error={jobsQuery.error} onRetry={() => void jobsQuery.refetch()} />
      ) : (
        <div className={styles.selectorRow}>
          <Field id="compare-job-select" label="Oferta o vacante">
            <Select
              id="compare-job-select"
              value={jobPostingId}
              onChange={(event) => handleJobSelect(event.target.value)}
              disabled={jobsQuery.isPending}
            >
              <option value="">Seleccioná una oferta</option>
              {jobPostingId && !jobItems.some((j) => j.id === jobPostingId) && (
                <option value={jobPostingId}>
                  Oferta seleccionada ({jobPostingId.slice(0, 8)})
                </option>
              )}
              {jobItems.map((job) => (
                <option key={job.id} value={job.id}>
                  {job.title}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      )}

      {!jobPostingId ? (
        <EmptyState
          icon={<GitCompare aria-hidden="true" />}
          title="Elegí una oferta para comparar"
          description="Se mostrarán las variaciones de puntaje y los requisitos obligatorios ganados o perdidos entre corridas."
        />
      ) : comparisonQuery.isPending ? (
        <SkeletonRows count={5} label="Cargando comparativa" />
      ) : comparisonQuery.isError ? (
        comparisonQuery.error instanceof ApiError && comparisonQuery.error.status === 404 ? (
          <EmptyState
            icon={<GitCompare aria-hidden="true" />}
            title="Sin análisis para comparar"
            description="Todavía no registraste evaluaciones para esta oferta."
            action={
              <Link
                to={`/analisis/nuevo?jobPostingId=${encodeURIComponent(jobPostingId)}`}
                className={styles.primaryLink}
              >
                Ejecutar análisis
              </Link>
            }
          />
        ) : (
          <ErrorBanner
            error={comparisonQuery.error}
            onRetry={() => void comparisonQuery.refetch()}
          />
        )
      ) : (
        <>
          <div className={styles.summary}>
            <div className={styles.summaryItem}>
              <span className={styles.summaryLabel}>Corridas registradas</span>
              <span className={styles.summaryValue}>
                {toNumber(comparisonQuery.data.totalRuns)}
              </span>
            </div>
            <div className={styles.summaryItem}>
              <span className={styles.summaryLabel}>Mejor puntaje final</span>
              <span className={styles.summaryValue}>
                {formatScore(comparisonQuery.data.bestFinalScore)}
              </span>
            </div>
            <div className={styles.summaryItem}>
              <span className={styles.summaryLabel}>Último puntaje final</span>
              <span className={styles.summaryValue}>
                {formatScore(comparisonQuery.data.latestFinalScore)}
              </span>
            </div>
            <div className={styles.summaryItem}>
              <span className={styles.summaryLabel}>Cambio desde la primera</span>
              <span className={styles.summaryValue}>
                {formatDelta(comparisonQuery.data.scoreChangeFromFirst)}
              </span>
            </div>
          </div>

          <ComparisonChart history={comparisonQuery.data.history} />

          <DataTable
            caption="Tabla cronológica de variaciones entre análisis"
            columns={columns}
            rows={comparisonQuery.data.history}
            rowKey={(point) => point.analysisRunId}
          />
        </>
      )}
    </section>
  );
}