import { Link, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Briefcase } from 'lucide-react';
import { toNumber } from '../../common/api/numeric';
import type { PublicJobSummaryResponse } from '../../common/api/types';
import {
  Button,
  DataTable,
  EmptyState,
  ErrorBanner,
  PageHeader,
  Pagination,
  SkeletonRows,
  type DataTableColumn,
} from '../../common/components';
import { formatDate } from '../../common/lib/format';
import { fetchPublicJobs } from './api';
import styles from './PublicJobsPage.module.css';

const PAGE_SIZE = 12;

export function PublicJobsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawPage = Number(searchParams.get('page') ?? '1');
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;

  const jobsQuery = useQuery({
    queryKey: ['public-jobs', page, PAGE_SIZE],
    queryFn: ({ signal }) => fetchPublicJobs(page, PAGE_SIZE, signal),
    placeholderData: keepPreviousData,
  });

  const handlePageChange = (nextPage: number) => {
    const next = new URLSearchParams(searchParams);
    if (nextPage <= 1) {
      next.delete('page');
    } else {
      next.set('page', String(nextPage));
    }
    setSearchParams(next);
  };

  const columns: DataTableColumn<PublicJobSummaryResponse>[] = [
    {
      key: 'title',
      header: 'Vacante',
      render: (job) => (
        <div className={styles.jobCell}>
          <Link
            to={`/vacantes/${encodeURIComponent(job.publicSlug)}`}
            className={styles.jobLink}
          >
            {job.title}
          </Link>
          {job.companyName && <span className={styles.company}>{job.companyName}</span>}
          <span className={styles.slug}>{job.publicSlug}</span>
        </div>
      ),
    },
    {
      key: 'mustHaveCount',
      header: 'Obligatorios',
      align: 'right',
      render: (job) => <span className="tabular">{toNumber(job.mustHaveCount)}</span>,
    },
    {
      key: 'niceToHaveCount',
      header: 'Deseables',
      align: 'right',
      render: (job) => <span className="tabular">{toNumber(job.niceToHaveCount)}</span>,
    },
    {
      key: 'updatedAt',
      header: 'Actualizada',
      align: 'right',
      render: (job) => <span className="tabular">{formatDate(job.updatedAt)}</span>,
    },
    {
      key: 'action',
      header: 'Detalle',
      align: 'right',
      render: (job) => (
        <Link
          to={`/vacantes/${encodeURIComponent(job.publicSlug)}`}
          className={styles.detailLink}
        >
          Ver vacante
        </Link>
      ),
    },
  ];

  return (
    <section className={styles.section}>
      <PageHeader
        title="Vacantes abiertas"
        description="Búsquedas publicadas para postulación directa con tu CV."
      />

      {jobsQuery.isPending ? (
        <SkeletonRows count={5} label="Cargando vacantes abiertas" />
      ) : jobsQuery.isError ? (
        <ErrorBanner
          error={jobsQuery.error}
          onRetry={() => void jobsQuery.refetch()}
        />
      ) : jobsQuery.data.items.length === 0 ? (
        <EmptyState
          icon={<Briefcase aria-hidden="true" />}
          title={page > 1 ? 'No hay registros en esta página' : 'No hay vacantes abiertas'}
          description={
            page > 1
              ? 'El listado no tiene elementos para la página solicitada.'
              : 'Cuando un recruiter publique una vacante abierta aparecerá en este listado.'
          }
          action={
            page > 1 ? (
              <Button variant="secondary" onClick={() => handlePageChange(1)}>
                Volver a la primera página
              </Button>
            ) : (
              <Button variant="secondary" onClick={() => void jobsQuery.refetch()}>
                Actualizar listado
              </Button>
            )
          }
        />
      ) : (
        <>
          <DataTable
            caption="Listado paginado de vacantes abiertas"
            columns={columns}
            rows={jobsQuery.data.items}
            rowKey={(job) => job.id}
          />
          {jobsQuery.isFetching && (
            <p className={styles.loadingNote} aria-live="polite">
              Actualizando página...
            </p>
          )}
          <Pagination
            page={toNumber(jobsQuery.data.page)}
            totalPages={toNumber(jobsQuery.data.totalPages)}
            totalItems={toNumber(jobsQuery.data.totalItems)}
            onPageChange={handlePageChange}
            disabled={jobsQuery.isFetching}
          />
        </>
      )}
    </section>
  );
}