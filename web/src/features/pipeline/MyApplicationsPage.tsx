import { Link, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Send } from 'lucide-react';
import { toNumber } from '../../common/api/numeric';
import type { ApplicationStatus, CandidateApplicationResponse } from '../../common/api/types';
import {
  Button,
  DataTable,
  EmptyState,
  ErrorBanner,
  PageHeader,
  Pagination,
  SkeletonRows,
  StatusTag,
  type DataTableColumn,
  type StatusTone,
} from '../../common/components';
import { applicationStatusLabels, formatDateTime } from '../../common/lib/format';
import { fetchMyApplications } from './candidateApi';
import styles from './MyApplicationsPage.module.css';

const PAGE_SIZE = 12;

const statusTones: Record<ApplicationStatus, StatusTone> = {
  New: 'info',
  Shortlisted: 'info',
  Interview: 'warning',
  Rejected: 'danger',
  Hired: 'success',
};

export function MyApplicationsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawPage = Number(searchParams.get('page') ?? '1');
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;

  const applicationsQuery = useQuery({
    queryKey: ['my-applications', page, PAGE_SIZE],
    queryFn: ({ signal }) => fetchMyApplications(page, PAGE_SIZE, signal),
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

  const columns: DataTableColumn<CandidateApplicationResponse>[] = [
    {
      key: 'job',
      header: 'Vacante',
      render: (item) => (
        <div className={styles.jobCell}>
          {item.publicSlug ? (
            <Link
              to={`/vacantes/${encodeURIComponent(item.publicSlug)}`}
              className={styles.jobLink}
            >
              {item.jobTitle}
            </Link>
          ) : (
            <span className={styles.jobTitle}>{item.jobTitle}</span>
          )}
          {item.companyName && <span className={styles.company}>{item.companyName}</span>}
        </div>
      ),
    },
    {
      key: 'cv',
      header: 'CV enviado',
      render: (item) => (
        <Link to={`/cvs/${item.cvDocumentId}`} className={styles.cvLink}>
          {item.cvLabel}
        </Link>
      ),
    },
    {
      key: 'status',
      header: 'Estado',
      render: (item) => (
        <StatusTag tone={statusTones[item.status]}>
          {applicationStatusLabels[item.status]}
        </StatusTag>
      ),
    },
    {
      key: 'appliedAt',
      header: 'Postulado',
      align: 'right',
      render: (item) => <span className="tabular">{formatDateTime(item.appliedAt)}</span>,
    },
    {
      key: 'updatedAt',
      header: 'Actualizado',
      align: 'right',
      render: (item) => <span className="tabular">{formatDateTime(item.updatedAt)}</span>,
    },
    {
      key: 'actions',
      header: 'Acciones',
      align: 'right',
      render: (item) => (
        <Link
          to={`/analisis/nuevo?cvDocumentId=${encodeURIComponent(item.cvDocumentId)}&jobPostingId=${encodeURIComponent(item.jobPostingId)}&jobTitle=${encodeURIComponent(item.jobTitle)}`}
          className={styles.cvLink}
        >
          Analizar contra oferta
        </Link>
      ),
    },
  ];

  return (
    <section className={styles.section}>
      <PageHeader
        title="Mis postulaciones"
        description="Seguimiento de estado de las vacantes a las que enviaste tu CV."
        actions={
          <Link to="/vacantes" className={styles.primaryLink}>
            Explorar vacantes
          </Link>
        }
      />

      {applicationsQuery.isPending ? (
        <SkeletonRows count={5} label="Cargando postulaciones" />
      ) : applicationsQuery.isError ? (
        <ErrorBanner
          error={applicationsQuery.error}
          onRetry={() => void applicationsQuery.refetch()}
        />
      ) : applicationsQuery.data.items.length === 0 ? (
        <EmptyState
          icon={<Send aria-hidden="true" />}
          title={page > 1 ? 'No hay postulaciones en esta página' : 'Todavía no te postulaste'}
          description={
            page > 1
              ? 'Volvé a la primera página para ver tus envíos.'
              : 'Elegí una vacante abierta para enviar alguno de tus CVs.'
          }
          action={
            page > 1 ? (
              <Button variant="secondary" onClick={() => handlePageChange(1)}>
                Volver a la primera página
              </Button>
            ) : (
              <Link to="/vacantes" className={styles.primaryLink}>
                Ver vacantes abiertas
              </Link>
            )
          }
        />
      ) : (
        <>
          <DataTable
            caption="Listado paginado de mis postulaciones"
            columns={columns}
            rows={applicationsQuery.data.items}
            rowKey={(item) => item.applicationId}
          />
          {applicationsQuery.isFetching && (
            <p className={styles.loadingNote} aria-live="polite">
              Actualizando postulaciones...
            </p>
          )}
          <Pagination
            page={toNumber(applicationsQuery.data.page)}
            totalPages={toNumber(applicationsQuery.data.totalPages)}
            totalItems={toNumber(applicationsQuery.data.totalItems)}
            onPageChange={handlePageChange}
            disabled={applicationsQuery.isFetching}
          />
        </>
      )}
    </section>
  );
}