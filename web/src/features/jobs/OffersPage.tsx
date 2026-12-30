import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Briefcase } from 'lucide-react';
import { toNumber } from '../../common/api/numeric';
import type { JobSummaryResponse } from '../../common/api/types';
import {
  Button,
  ConfirmDialog,
  DataTable,
  EmptyState,
  ErrorBanner,
  PageHeader,
  Pagination,
  SkeletonRows,
  useToast,
  type DataTableColumn,
} from '../../common/components';
import { formatDateTime, shortHash } from '../../common/lib/format';
import { AdHocJobFormDialog } from './AdHocJobFormDialog';
import { deleteJob, fetchJobs } from './api';
import styles from './OffersPage.module.css';

const PAGE_SIZE = 12;

export function OffersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const rawPage = Number(searchParams.get('page') ?? '1');
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;

  const [formOpen, setFormOpen] = useState(false);
  const [editingJobId, setEditingJobId] = useState<string | null>(null);
  const [targetDelete, setTargetDelete] = useState<JobSummaryResponse | null>(null);

  const jobsQuery = useQuery({
    queryKey: ['jobs', 'ad-hoc', page, PAGE_SIZE],
    queryFn: ({ signal }) =>
      fetchJobs({
        page,
        pageSize: PAGE_SIZE,
        kind: 'CandidateAdHoc',
        signal,
      }),
    placeholderData: keepPreviousData,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteJob(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['jobs'] });
      setTargetDelete(null);
      notify('Oferta eliminada.', 'success');
    },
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

  const openCreate = () => {
    setEditingJobId(null);
    setFormOpen(true);
  };

  const openEdit = (jobId: string) => {
    setEditingJobId(jobId);
    setFormOpen(true);
  };

  const columns: DataTableColumn<JobSummaryResponse>[] = [
    {
      key: 'title',
      header: 'Oferta',
      render: (job) => (
        <div className={styles.titleCell}>
          <span className={styles.jobTitle}>{job.title}</span>
          {job.companyName && <span className={styles.company}>{job.companyName}</span>}
          <span className={styles.hash}>{shortHash(job.contentHash, 12)}</span>
        </div>
      ),
    },
    {
      key: 'mustHave',
      header: 'Obligatorios',
      align: 'right',
      render: (job) => <span className="tabular">{toNumber(job.mustHaveCount)}</span>,
    },
    {
      key: 'niceToHave',
      header: 'Deseables',
      align: 'right',
      render: (job) => <span className="tabular">{toNumber(job.niceToHaveCount)}</span>,
    },
    {
      key: 'updatedAt',
      header: 'Actualizada',
      align: 'right',
      render: (job) => <span className="tabular">{formatDateTime(job.updatedAt)}</span>,
    },
    {
      key: 'actions',
      header: 'Acciones',
      align: 'right',
      render: (job) => (
        <div className={styles.rowActions}>
          <Link
            to={`/analisis/nuevo?jobPostingId=${encodeURIComponent(job.id)}`}
            className={styles.inlineLink}
          >
            Analizar
          </Link>
          <Link
            to={`/analisis/comparar?jobPostingId=${encodeURIComponent(job.id)}`}
            className={styles.inlineLink}
          >
            Comparar
          </Link>
          <Button variant="ghost" size="sm" onClick={() => openEdit(job.id)}>
            Editar
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              deleteMutation.reset();
              setTargetDelete(job);
            }}
          >
            Eliminar
          </Button>
        </div>
      ),
    },
  ];

  return (
    <section className={styles.section}>
      <PageHeader
        title="Ofertas privadas"
        description="Avisos guardados en tu cuenta para autoevaluar y comparar tus CVs."
        actions={
          <Button variant="primary" onClick={openCreate}>
            Nueva oferta
          </Button>
        }
      />

      {jobsQuery.isPending ? (
        <SkeletonRows count={5} label="Cargando ofertas privadas" />
      ) : jobsQuery.isError ? (
        <ErrorBanner error={jobsQuery.error} onRetry={() => void jobsQuery.refetch()} />
      ) : jobsQuery.data.items.length === 0 ? (
        <EmptyState
          icon={<Briefcase aria-hidden="true" />}
          title={page > 1 ? 'No hay ofertas en esta página' : 'No tenés ofertas guardadas'}
          description={
            page > 1
              ? 'Volvé a la primera página para revisar tus avisos.'
              : 'Cargá la descripción de un puesto con sus requisitos para analizar tus CVs.'
          }
          action={
            page > 1 ? (
              <Button variant="secondary" onClick={() => handlePageChange(1)}>
                Volver a la primera página
              </Button>
            ) : (
              <Button variant="primary" onClick={openCreate}>
                Crear primera oferta
              </Button>
            )
          }
        />
      ) : (
        <>
          <DataTable
            caption="Listado paginado de ofertas privadas"
            columns={columns}
            rows={jobsQuery.data.items}
            rowKey={(job) => job.id}
          />
          {jobsQuery.isFetching && (
            <p className={styles.loadingNote} aria-live="polite">
              Actualizando listado...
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

      <AdHocJobFormDialog
        open={formOpen}
        editingJobId={editingJobId}
        onClose={() => {
          setFormOpen(false);
          setEditingJobId(null);
        }}
      />

      <ConfirmDialog
        open={targetDelete !== null}
        onClose={() => {
          if (!deleteMutation.isPending) {
            deleteMutation.reset();
            setTargetDelete(null);
          }
        }}
        onConfirm={() => {
          if (targetDelete) {
            deleteMutation.mutate(targetDelete.id);
          }
        }}
        title="Eliminar oferta"
        description={
          targetDelete
            ? `Se eliminará "${targetDelete.title}". Si tiene análisis asociados protegidos por el servidor, la operación será rechazada.`
            : ''
        }
        confirmLabel="Eliminar"
        destructive
        busy={deleteMutation.isPending}
        error={deleteMutation.error}
      />
    </section>
  );
}