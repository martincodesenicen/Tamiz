import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardList } from 'lucide-react';
import { toNumber } from '../../common/api/numeric';
import type { JobPostingStatus, JobSummaryResponse } from '../../common/api/types';
import {
  Button,
  ConfirmDialog,
  DataTable,
  EmptyState,
  ErrorBanner,
  Field,
  PageHeader,
  Pagination,
  Select,
  SkeletonRows,
  StatusTag,
  useToast,
  type DataTableColumn,
  type StatusTone,
} from '../../common/components';
import { formatDateTime, jobStatusLabels } from '../../common/lib/format';
import { getAllowedNextJobStatuses } from '../../common/lib/pipelineRules';
import { deleteJob, fetchJobs, updateJobStatus } from './api';
import { VacancyFormDialog } from './VacancyFormDialog';
import styles from './VacanciesPage.module.css';

const PAGE_SIZE = 12;

const VALID_STATUSES: JobPostingStatus[] = ['Draft', 'Open', 'Closed'];

const statusTones: Record<JobPostingStatus, StatusTone> = {
  Draft: 'neutral',
  Open: 'success',
  Closed: 'warning',
};

function parseStatus(raw: string | null): JobPostingStatus | undefined {
  if (raw && VALID_STATUSES.includes(raw as JobPostingStatus)) {
    return raw as JobPostingStatus;
  }
  return undefined;
}

function getJobStatusActionLabel(current: JobPostingStatus, target: JobPostingStatus): string {
  if (target === 'Open') {
    return current === 'Closed' ? 'Reabrir' : 'Abrir';
  }
  if (target === 'Closed') {
    return 'Cerrar';
  }
  return jobStatusLabels[target];
}

export function VacanciesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const rawPage = Number(searchParams.get('page') ?? '1');
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const status = parseStatus(searchParams.get('status'));

  const [formOpen, setFormOpen] = useState(false);
  const [editingJobId, setEditingJobId] = useState<string | null>(null);
  const [targetDelete, setTargetDelete] = useState<JobSummaryResponse | null>(null);
  const [updatingJobId, setUpdatingJobId] = useState<string | null>(null);

  const jobsQuery = useQuery({
    queryKey: ['jobs', 'vacancies', page, PAGE_SIZE, status ?? ''],
    queryFn: ({ signal }) =>
      fetchJobs({
        page,
        pageSize: PAGE_SIZE,
        kind: 'RecruiterVacancy',
        status,
        signal,
      }),
    placeholderData: keepPreviousData,
  });

  const statusMutation = useMutation({
    mutationFn: (params: { id: string; nextStatus: JobPostingStatus }) =>
      updateJobStatus(params.id, { status: params.nextStatus }),
    onMutate: (params) => {
      setUpdatingJobId(params.id);
    },
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ['jobs'] });
      void queryClient.invalidateQueries({ queryKey: ['job', updated.id] });
      void queryClient.invalidateQueries({ queryKey: ['public-jobs'] });
      void queryClient.invalidateQueries({ queryKey: ['public-job'] });
      notify(`Estado actualizado a ${jobStatusLabels[updated.status]}.`, 'success');
    },
    onSettled: () => {
      setUpdatingJobId(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteJob(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['jobs'] });
      void queryClient.invalidateQueries({ queryKey: ['public-jobs'] });
      setTargetDelete(null);
      notify('Vacante eliminada.', 'success');
    },
  });

  const handleStatusFilterChange = (value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) {
      next.set('status', value);
    } else {
      next.delete('status');
    }
    next.delete('page');
    setSearchParams(next);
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
      header: 'Vacante',
      render: (job) => (
        <div className={styles.titleCell}>
          <Link to={`/vacantes-gestion/${job.id}`} className={styles.jobLink}>
            {job.title}
          </Link>
          {job.companyName && <span className={styles.company}>{job.companyName}</span>}
          {job.publicSlug && <span className={styles.slug}>/vacantes/{job.publicSlug}</span>}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Estado',
      render: (job) => (
        <StatusTag tone={statusTones[job.status]}>{jobStatusLabels[job.status]}</StatusTag>
      ),
    },
    {
      key: 'mustHave',
      header: 'Oblig.',
      align: 'right',
      render: (job) => <span className="tabular">{toNumber(job.mustHaveCount)}</span>,
    },
    {
      key: 'niceToHave',
      header: 'Deseab.',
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
      render: (job) => {
        const nextStatuses = getAllowedNextJobStatuses(job.status);
        const isUpdatingRow = statusMutation.isPending && updatingJobId === job.id;
        return (
          <div className={styles.rowActions}>
            <Link to={`/vacantes-gestion/${job.id}`} className={styles.inlineLink}>
              Ranking
            </Link>
            {job.status === 'Open' && job.publicSlug && (
              <Link
                to={`/vacantes/${encodeURIComponent(job.publicSlug)}`}
                className={styles.inlineLink}
              >
                Pública
              </Link>
            )}
            {nextStatuses.map((nextStatus) => (
              <Button
                key={nextStatus}
                variant="ghost"
                size="sm"
                loading={isUpdatingRow}
                disabled={statusMutation.isPending && !isUpdatingRow}
                onClick={() => statusMutation.mutate({ id: job.id, nextStatus })}
              >
                {getJobStatusActionLabel(job.status, nextStatus)}
              </Button>
            ))}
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
        );
      },
    },
  ];

  return (
    <section className={styles.section}>
      <PageHeader
        title="Mis vacantes"
        description="Administrá tus búsquedas, su estado de publicación y el ranking de postulantes."
        actions={
          <Button variant="primary" onClick={openCreate}>
            Nueva vacante
          </Button>
        }
      />

      <div className={styles.filters}>
        <div className={styles.statusFilter}>
          <Field id="vacancies-status-filter" label="Estado">
            <Select
              id="vacancies-status-filter"
              value={status ?? ''}
              onChange={(event) => handleStatusFilterChange(event.target.value)}
            >
              <option value="">Todos</option>
              <option value="Draft">{jobStatusLabels.Draft}</option>
              <option value="Open">{jobStatusLabels.Open}</option>
              <option value="Closed">{jobStatusLabels.Closed}</option>
            </Select>
          </Field>
        </div>
        {status && (
          <Button variant="secondary" onClick={() => handleStatusFilterChange('')}>
            Limpiar filtro
          </Button>
        )}
      </div>

      {statusMutation.isError && <ErrorBanner error={statusMutation.error} />}

      {jobsQuery.isPending ? (
        <SkeletonRows count={5} label="Cargando vacantes" />
      ) : jobsQuery.isError ? (
        <ErrorBanner error={jobsQuery.error} onRetry={() => void jobsQuery.refetch()} />
      ) : jobsQuery.data.items.length === 0 ? (
        <EmptyState
          icon={<ClipboardList aria-hidden="true" />}
          title={
            status
              ? 'No hay vacantes con este estado'
              : page > 1
                ? 'No hay vacantes en esta página'
                : 'Todavía no creaste vacantes'
          }
          description={
            status
              ? 'Probá quitando el filtro de estado.'
              : page > 1
                ? 'Volvé a la primera página para revisar tus búsquedas.'
                : 'Creá una vacante para publicar un enlace o evaluar CVs en el pipeline.'
          }
          action={
            status ? (
              <Button variant="secondary" onClick={() => handleStatusFilterChange('')}>
                Ver todas
              </Button>
            ) : page > 1 ? (
              <Button variant="secondary" onClick={() => handlePageChange(1)}>
                Volver a la primera página
              </Button>
            ) : (
              <Button variant="primary" onClick={openCreate}>
                Crear primera vacante
              </Button>
            )
          }
        />
      ) : (
        <>
          <DataTable
            caption="Listado paginado de vacantes del recruiter"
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

      <VacancyFormDialog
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
        title="Eliminar vacante"
        description={
          targetDelete
            ? `Se eliminará "${targetDelete.title}". Si ya tiene postulaciones registradas, el servidor rechazará la eliminación.`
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