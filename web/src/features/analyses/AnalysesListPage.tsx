import { Link, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { BarChart3 } from 'lucide-react';
import { toNumber } from '../../common/api/numeric';
import type { AnalysisStatus, AnalysisSummaryResponse } from '../../common/api/types';
import {
  Button,
  DataTable,
  EmptyState,
  ErrorBanner,
  Field,
  PageHeader,
  Pagination,
  Select,
  SkeletonRows,
  StatusTag,
  type DataTableColumn,
  type StatusTone,
} from '../../common/components';
import {
  analysisStatusLabels,
  formatDateTime,
  formatScore,
} from '../../common/lib/format';
import { fetchCvs } from '../cvs/api';
import { fetchJobs } from '../jobs/api';
import { fetchAnalyses } from './api';
import styles from './AnalysesListPage.module.css';

const PAGE_SIZE = 12;

const statusTones: Record<AnalysisStatus, StatusTone> = {
  Completed: 'success',
  PendingSemantic: 'warning',
  SemanticFailed: 'danger',
};

const VALID_STATUSES: AnalysisStatus[] = ['Completed', 'PendingSemantic', 'SemanticFailed'];

function parseStatus(raw: string | null): AnalysisStatus | undefined {
  if (raw && VALID_STATUSES.includes(raw as AnalysisStatus)) {
    return raw as AnalysisStatus;
  }
  return undefined;
}

export function AnalysesListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawPage = Number(searchParams.get('page') ?? '1');
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const jobPostingId = searchParams.get('jobPostingId') ?? '';
  const cvDocumentId = searchParams.get('cvDocumentId') ?? '';
  const status = parseStatus(searchParams.get('status'));

  const jobsQuery = useQuery({
    queryKey: ['jobs', 'filter-options'],
    queryFn: ({ signal }) => fetchJobs({ page: 1, pageSize: 50, signal }),
  });

  const cvsQuery = useQuery({
    queryKey: ['cvs', 'filter-options'],
    queryFn: ({ signal }) => fetchCvs(1, 50, signal),
  });

  const analysesQuery = useQuery({
    queryKey: ['analyses', page, PAGE_SIZE, jobPostingId, cvDocumentId, status ?? ''],
    queryFn: ({ signal }) =>
      fetchAnalyses({
        page,
        pageSize: PAGE_SIZE,
        jobPostingId: jobPostingId || undefined,
        cvDocumentId: cvDocumentId || undefined,
        status,
        signal,
      }),
    placeholderData: keepPreviousData,
  });

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    next.delete('page');
    setSearchParams(next);
  };

  const clearFilters = () => {
    setSearchParams(new URLSearchParams());
  };

  const handlePageChange = (nextPage: number) => {
    const next = new URLSearchParams(searchParams);
    if (nextPage <= 1) {
      next.delete('page');
    } else {
      next.set('page', String(nextPage));
    }
    setSearchParams(next);
  };

  const hasFilters = Boolean(jobPostingId || cvDocumentId || status);

  const columns: DataTableColumn<AnalysisSummaryResponse>[] = [
    {
      key: 'pair',
      header: 'Evaluación',
      render: (item) => (
        <div className={styles.mainCell}>
          <Link to={`/analisis/${item.id}`} className={styles.rowLink}>
            {item.jobTitle}
          </Link>
          <span className={styles.subLabel}>{item.cvLabel}</span>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Estado',
      render: (item) => (
        <StatusTag tone={statusTones[item.status]}>
          {analysisStatusLabels[item.status]}
        </StatusTag>
      ),
    },
    {
      key: 'deterministic',
      header: 'Det.',
      align: 'right',
      render: (item) => (
        <span className={styles.scoreCell}>{formatScore(item.deterministicScore)}</span>
      ),
    },
    {
      key: 'ai',
      header: 'IA',
      align: 'right',
      render: (item) => <span className={styles.scoreCell}>{formatScore(item.aiScore)}</span>,
    },
    {
      key: 'final',
      header: 'Final',
      align: 'right',
      render: (item) => <span className={styles.scoreCell}>{formatScore(item.finalScore)}</span>,
    },
    {
      key: 'mustHaves',
      header: 'Oblig.',
      align: 'right',
      render: (item) => (
        <span className="tabular">
          {toNumber(item.mustHavesMet)}/{toNumber(item.mustHavesTotal)}
        </span>
      ),
    },
    {
      key: 'createdAt',
      header: 'Fecha',
      align: 'right',
      render: (item) => <span className="tabular">{formatDateTime(item.createdAt)}</span>,
    },
  ];

  return (
    <section className={styles.section}>
      <PageHeader
        title="Análisis"
        description="Historial de evaluaciones deterministas e híbridas registradas en tu cuenta."
        actions={
          <Link to="/analisis/nuevo" className={styles.primaryLink}>
            Nuevo análisis
          </Link>
        }
      />

      <div className={styles.filters}>
        <Field id="filter-job" label="Oferta o vacante">
          <Select
            id="filter-job"
            value={jobPostingId}
            onChange={(event) => updateParam('jobPostingId', event.target.value)}
          >
            <option value="">Todas</option>
            {(jobsQuery.data?.items ?? []).map((job) => (
              <option key={job.id} value={job.id}>
                {job.title}
              </option>
            ))}
          </Select>
        </Field>

        <Field id="filter-cv" label="CV">
          <Select
            id="filter-cv"
            value={cvDocumentId}
            onChange={(event) => updateParam('cvDocumentId', event.target.value)}
          >
            <option value="">Todos</option>
            {(cvsQuery.data?.items ?? []).map((cv) => (
              <option key={cv.id} value={cv.id}>
                {cv.label}
              </option>
            ))}
          </Select>
        </Field>

        <Field id="filter-status" label="Estado">
          <Select
            id="filter-status"
            value={status ?? ''}
            onChange={(event) => updateParam('status', event.target.value)}
          >
            <option value="">Todos</option>
            <option value="Completed">{analysisStatusLabels.Completed}</option>
            <option value="PendingSemantic">{analysisStatusLabels.PendingSemantic}</option>
            <option value="SemanticFailed">{analysisStatusLabels.SemanticFailed}</option>
          </Select>
        </Field>

        <Button variant="secondary" disabled={!hasFilters} onClick={clearFilters}>
          Limpiar filtros
        </Button>
      </div>

      {analysesQuery.isPending ? (
        <SkeletonRows count={5} label="Cargando análisis" />
      ) : analysesQuery.isError ? (
        <ErrorBanner
          error={analysesQuery.error}
          onRetry={() => void analysesQuery.refetch()}
        />
      ) : analysesQuery.data.items.length === 0 ? (
        <EmptyState
          icon={<BarChart3 aria-hidden="true" />}
          title={hasFilters ? 'Sin resultados para estos filtros' : 'Todavía no hay análisis'}
          description={
            hasFilters
              ? 'Probá quitando alguno de los filtros activos.'
              : 'Elegí un CV y una oferta para ejecutar tu primera evaluación.'
          }
          action={
            hasFilters ? (
              <Button variant="secondary" onClick={clearFilters}>
                Limpiar filtros
              </Button>
            ) : (
              <Link to="/analisis/nuevo" className={styles.primaryLink}>
                Ejecutar análisis
              </Link>
            )
          }
        />
      ) : (
        <>
          <DataTable
            caption="Historial paginado de análisis"
            columns={columns}
            rows={analysesQuery.data.items}
            rowKey={(item) => item.id}
          />
          {analysesQuery.isFetching && (
            <p className={styles.loadingNote} aria-live="polite">
              Actualizando historial...
            </p>
          )}
          <Pagination
            page={toNumber(analysesQuery.data.page)}
            totalPages={toNumber(analysesQuery.data.totalPages)}
            totalItems={toNumber(analysesQuery.data.totalItems)}
            onPageChange={handlePageChange}
            disabled={analysesQuery.isFetching}
          />
        </>
      )}
    </section>
  );
}