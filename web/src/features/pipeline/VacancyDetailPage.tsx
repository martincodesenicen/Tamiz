import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Users } from 'lucide-react';
import { ApiError } from '../../common/api/errors';
import { toNullableNumber, toNumber } from '../../common/api/numeric';
import type {
  AnalysisStatus,
  ApplicationStatus,
  JobPostingStatus,
  PipelineApplicationSummaryResponse,
} from '../../common/api/types';
import {
  Button,
  ConfirmDialog,
  DataTable,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  PageHeader,
  Pagination,
  Select,
  Skeleton,
  SkeletonRows,
  StatusTag,
  useToast,
  type DataTableColumn,
  type StatusTone,
} from '../../common/components';
import {
  analysisStatusLabels,
  applicationStatusLabels,
  formatDateTime,
  formatScore,
  jobStatusLabels,
} from '../../common/lib/format';
import { getAllowedNextJobStatuses } from '../../common/lib/pipelineRules';
import { deleteJob, fetchJobById, updateJobStatus } from '../jobs/api';
import { VacancyFormDialog } from '../jobs/VacancyFormDialog';
import { AddApplicationDialog } from './AddApplicationDialog';
import { BatchApplicationsDialog } from './BatchApplicationsDialog';
import { deleteApplication, fetchJobApplications } from './recruiterApi';
import styles from './VacancyDetailPage.module.css';

const PAGE_SIZE = 12;

const jobStatusTones: Record<JobPostingStatus, StatusTone> = {
  Draft: 'neutral',
  Open: 'success',
  Closed: 'warning',
};

const appStatusTones: Record<ApplicationStatus, StatusTone> = {
  New: 'info',
  Shortlisted: 'info',
  Interview: 'warning',
  Rejected: 'danger',
  Hired: 'success',
};

const analysisStatusTones: Record<AnalysisStatus, StatusTone> = {
  Completed: 'success',
  PendingSemantic: 'warning',
  SemanticFailed: 'danger',
};

const VALID_APP_STATUSES: ApplicationStatus[] = [
  'New',
  'Shortlisted',
  'Interview',
  'Rejected',
  'Hired',
];

function parseAppStatus(raw: string | null): ApplicationStatus | undefined {
  if (raw && VALID_APP_STATUSES.includes(raw as ApplicationStatus)) {
    return raw as ApplicationStatus;
  }
  return undefined;
}

function parseMinScore(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) {
    return undefined;
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0 || num > 100) {
    return undefined;
  }
  return num;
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

export function VacancyDetailPage() {
  const { jobId = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const activeTab = searchParams.get('tab') === 'config' ? 'config' : 'ranking';
  const rawPage = Number(searchParams.get('page') ?? '1');
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const minScoreRaw = searchParams.get('minScore') ?? '';
  const minScore = parseMinScore(minScoreRaw);
  const statusFilter = parseAppStatus(searchParams.get('status'));
  const onlyMustHavesMet = searchParams.get('onlyMustHavesMet') === 'true';
  const sortDir: 'asc' | 'desc' = searchParams.get('sortDir') === 'asc' ? 'asc' : 'desc';

  const [editOpen, setEditOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [batchOpen, setBatchOpen] = useState(false);
  const [deleteVacancyOpen, setDeleteVacancyOpen] = useState(false);
  const [targetDeleteApp, setTargetDeleteApp] =
    useState<PipelineApplicationSummaryResponse | null>(null);

  const jobQuery = useQuery({
    queryKey: ['job', jobId],
    queryFn: ({ signal }) => fetchJobById(jobId, signal),
    enabled: jobId.length > 0,
  });

  const isRecruiterVacancy = jobQuery.data?.kind === 'RecruiterVacancy';

  const applicationsQuery = useQuery({
    queryKey: [
      'job-applications',
      jobId,
      page,
      PAGE_SIZE,
      minScore ?? '',
      statusFilter ?? '',
      onlyMustHavesMet ? '1' : '0',
      sortDir,
    ],
    queryFn: ({ signal }) =>
      fetchJobApplications({
        jobId,
        minScore,
        status: statusFilter,
        onlyMustHavesMet: onlyMustHavesMet ? true : undefined,
        sortBy: 'score',
        sortDir,
        page,
        pageSize: PAGE_SIZE,
        signal,
      }),
    enabled: jobQuery.isSuccess && isRecruiterVacancy && activeTab === 'ranking',
    placeholderData: keepPreviousData,
  });

  const statusMutation = useMutation({
    mutationFn: (nextStatus: JobPostingStatus) =>
      updateJobStatus(jobId, { status: nextStatus }),
    onSuccess: (updated) => {
      queryClient.setQueryData(['job', jobId], updated);
      void queryClient.invalidateQueries({ queryKey: ['jobs'] });
      void queryClient.invalidateQueries({ queryKey: ['public-jobs'] });
      void queryClient.invalidateQueries({ queryKey: ['public-job'] });
      notify(`Vacante marcada como ${jobStatusLabels[updated.status]}.`, 'success');
    },
  });

  const deleteVacancyMutation = useMutation({
    mutationFn: () => deleteJob(jobId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['jobs'] });
      void queryClient.invalidateQueries({ queryKey: ['public-jobs'] });
      notify('Vacante eliminada.', 'success');
      navigate('/vacantes-gestion', { replace: true });
    },
  });

  const deleteAppMutation = useMutation({
    mutationFn: (applicationId: string) => deleteApplication(applicationId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['job-applications', jobId] });
      setTargetDeleteApp(null);
      notify('Postulación eliminada.', 'success');
    },
  });

  const updateParam = (key: string, value: string, resetPage = true) => {
    const next = new URLSearchParams(searchParams);
    if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    if (resetPage) {
      next.delete('page');
    }
    setSearchParams(next);
  };

  const clearFilters = () => {
    const next = new URLSearchParams();
    if (activeTab === 'config') {
      next.set('tab', 'config');
    }
    setSearchParams(next);
  };

  const handleCopyPublicUrl = async (slug: string) => {
    const fullUrl = `${window.location.origin}/vacantes/${encodeURIComponent(slug)}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      notify('Enlace público copiado.', 'success');
    } catch {
      notify('No se pudo copiar automáticamente el enlace.', 'error');
    }
  };

  if (jobQuery.isPending) {
    return (
      <section className={styles.section}>
        <Skeleton width="8rem" height="1rem" />
        <Skeleton width="50%" height="2rem" />
        <SkeletonRows count={5} label="Cargando vacante" />
      </section>
    );
  }

  if (jobQuery.isError) {
    const isNotFound = jobQuery.error instanceof ApiError && jobQuery.error.status === 404;
    return (
      <section className={styles.section}>
        <Link to="/vacantes-gestion" className={styles.backLink}>
          Volver a Mis vacantes
        </Link>
        {isNotFound ? (
          <EmptyState
            title="Vacante no encontrada"
            description="La búsqueda no existe o no pertenece a tu cuenta."
            action={
              <Link to="/vacantes-gestion" className={styles.inlineLink}>
                Ir a Mis vacantes
              </Link>
            }
          />
        ) : (
          <ErrorBanner error={jobQuery.error} onRetry={() => void jobQuery.refetch()} />
        )}
      </section>
    );
  }

  const job = jobQuery.data;

  if (!isRecruiterVacancy) {
    return (
      <section className={styles.section}>
        <Link to="/vacantes-gestion" className={styles.backLink}>
          Volver a Mis vacantes
        </Link>
        <EmptyState
          title="No es una vacante gestionable"
          description="El identificador corresponde a una oferta ad-hoc sin pipeline."
          action={
            <Link to="/vacantes-gestion" className={styles.inlineLink}>
              Ver Mis vacantes
            </Link>
          }
        />
      </section>
    );
  }

  const nextStatuses = getAllowedNextJobStatuses(job.status);
  const hasFilters = Boolean(minScoreRaw || statusFilter || onlyMustHavesMet || sortDir === 'asc');
  const minScoreInvalid =
    minScoreRaw.trim().length > 0 && parseMinScore(minScoreRaw) === undefined;

  const columns: DataTableColumn<PipelineApplicationSummaryResponse>[] = [
    {
      key: 'cv',
      header: 'Postulación',
      render: (item) => {
        const eqCount = toNumber(item.possibleEquivalenceCount);
        const qCount = toNumber(item.interviewQuestionCount);
        const nCount = toNumber(item.notesCount);
        return (
          <div className={styles.mainCell}>
            <div className={styles.rowTitleWrap}>
              <Link to={`/postulaciones/${item.applicationId}`} className={styles.rowLink}>
                {item.cvLabel}
              </Link>
              {!item.isExternalUpload && (
                <StatusTag tone="info">Postulación pública</StatusTag>
              )}
            </div>
            {item.executiveSummary && (
              <p className={styles.summarySnippet}>{item.executiveSummary}</p>
            )}
            <div className={styles.countsRow}>
              <span>{nCount} nota{nCount === 1 ? '' : 's'}</span>
              {eqCount > 0 && (
                <span>{eqCount} equivalencia{eqCount === 1 ? '' : 's'}</span>
              )}
              {qCount > 0 && (
                <span>{qCount} pregunta{qCount === 1 ? '' : 's'}</span>
              )}
            </div>
          </div>
        );
      },
    },
    {
      key: 'status',
      header: 'Estado',
      render: (item) => (
        <StatusTag tone={appStatusTones[item.status]}>
          {applicationStatusLabels[item.status]}
        </StatusTag>
      ),
    },
    {
      key: 'analysis',
      header: 'Análisis',
      render: (item) =>
        item.analysisStatus ? (
          <StatusTag tone={analysisStatusTones[item.analysisStatus]}>
            {analysisStatusLabels[item.analysisStatus]}
          </StatusTag>
        ) : (
          <StatusTag tone="neutral">Sin análisis</StatusTag>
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
      render: (item) => {
        const met = toNullableNumber(item.mustHavesMet);
        const total = toNullableNumber(item.mustHavesTotal);
        if (met === null || total === null) {
          return <span>-</span>;
        }
        return (
          <span className="tabular">
            {met}/{total}
          </span>
        );
      },
    },
    {
      key: 'actions',
      header: 'Acciones',
      align: 'right',
      render: (item) => (
        <div className={styles.rowActions}>
          <Link to={`/postulaciones/${item.applicationId}`} className={styles.inlineLink}>
            Ver detalle
          </Link>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              deleteAppMutation.reset();
              setTargetDeleteApp(item);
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
      <Link to="/vacantes-gestion" className={styles.backLink}>
        Volver a Mis vacantes
      </Link>

      <PageHeader
        title={job.title}
        description={job.companyName ?? undefined}
        actions={
          <div className={styles.headerActions}>
            {nextStatuses.map((nextStatus) => (
              <Button
                key={nextStatus}
                variant="secondary"
                loading={statusMutation.isPending}
                onClick={() => statusMutation.mutate(nextStatus)}
              >
                {getJobStatusActionLabel(job.status, nextStatus)}
              </Button>
            ))}
            <Button variant="secondary" onClick={() => setEditOpen(true)}>
              Editar
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                deleteVacancyMutation.reset();
                setDeleteVacancyOpen(true);
              }}
            >
              Eliminar
            </Button>
          </div>
        }
      />

      <div className={styles.metaRow}>
        <StatusTag tone={jobStatusTones[job.status]}>{jobStatusLabels[job.status]}</StatusTag>
        <span className="tabular">Actualizada el {formatDateTime(job.updatedAt)}</span>
      </div>

      {statusMutation.isError && <ErrorBanner error={statusMutation.error} />}

      {job.status === 'Open' && job.publicSlug && (
        <div className={styles.shareBar}>
          <span className={styles.shareUrl}>
            {`${window.location.origin}/vacantes/${job.publicSlug}`}
          </span>
          <div className={styles.shareActions}>
            <Link
              to={`/vacantes/${encodeURIComponent(job.publicSlug)}`}
              className={styles.inlineLink}
            >
              Abrir vista pública
            </Link>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void handleCopyPublicUrl(job.publicSlug!)}
            >
              <Copy aria-hidden="true" width={14} height={14} />
              Copiar enlace
            </Button>
          </div>
        </div>
      )}

      <div className={styles.tabs} role="tablist" aria-label="Secciones de la vacante">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'ranking'}
          className={activeTab === 'ranking' ? `${styles.tab} ${styles.tabActive}` : styles.tab}
          onClick={() => updateParam('tab', '', false)}
        >
          Ranking
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'config'}
          className={activeTab === 'config' ? `${styles.tab} ${styles.tabActive}` : styles.tab}
          onClick={() => updateParam('tab', 'config', false)}
        >
          Configuración
        </button>
      </div>

      {activeTab === 'ranking' ? (
        <>
          <div className={styles.toolbar}>
            <div className={styles.toolbarActions}>
              <Button variant="primary" onClick={() => setAddOpen(true)}>
                Agregar CV
              </Button>
              <Button variant="secondary" onClick={() => setBatchOpen(true)}>
                Carga en lote
              </Button>
            </div>
          </div>

          <div className={styles.filters}>
            <Field
              id="rank-min-score"
              label="Puntaje mínimo"
              error={minScoreInvalid ? 'Usá un número de 0 a 100.' : undefined}
            >
              <Input
                id="rank-min-score"
                type="number"
                min={0}
                max={100}
                step={1}
                value={minScoreRaw}
                onChange={(event) => updateParam('minScore', event.target.value)}
                placeholder="0 a 100"
              />
            </Field>

            <Field id="rank-status" label="Estado">
              <Select
                id="rank-status"
                value={statusFilter ?? ''}
                onChange={(event) => updateParam('status', event.target.value)}
              >
                <option value="">Todos</option>
                {VALID_APP_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {applicationStatusLabels[st]}
                  </option>
                ))}
              </Select>
            </Field>

            <Field id="rank-sort" label="Orden por puntaje">
              <Select
                id="rank-sort"
                value={sortDir}
                onChange={(event) =>
                  updateParam('sortDir', event.target.value === 'asc' ? 'asc' : '')
                }
              >
                <option value="desc">Mayor a menor</option>
                <option value="asc">Menor a mayor</option>
              </Select>
            </Field>

            <Button variant="secondary" disabled={!hasFilters} onClick={clearFilters}>
              Limpiar filtros
            </Button>

            <div className={styles.checkboxWrap}>
              <label className={styles.checkboxRow}>
                <input
                  type="checkbox"
                  className={styles.checkbox}
                  checked={onlyMustHavesMet}
                  onChange={(event) =>
                    updateParam('onlyMustHavesMet', event.target.checked ? 'true' : '')
                  }
                />
                Solo postulantes con todos los requisitos obligatorios cumplidos
              </label>
            </div>
          </div>

          {applicationsQuery.isPending ? (
            <SkeletonRows count={5} label="Cargando ranking de postulantes" />
          ) : applicationsQuery.isError ? (
            <ErrorBanner
              error={applicationsQuery.error}
              onRetry={() => void applicationsQuery.refetch()}
            />
          ) : applicationsQuery.data.items.length === 0 ? (
            <EmptyState
              icon={<Users aria-hidden="true" />}
              title={
                hasFilters
                  ? 'Sin postulantes para estos filtros'
                  : 'Todavía no hay postulaciones'
              }
              description={
                hasFilters
                  ? 'Quitá o flexibilizá los filtros para ver otros registros.'
                  : 'Agregá uno o varios CVs de tu biblioteca, o abrí la vacante con slug público para recibir envíos.'
              }
              action={
                hasFilters ? (
                  <Button variant="secondary" onClick={clearFilters}>
                    Limpiar filtros
                  </Button>
                ) : (
                  <Button variant="primary" onClick={() => setAddOpen(true)}>
                    Agregar primer CV
                  </Button>
                )
              }
            />
          ) : (
            <>
              <DataTable
                caption="Ranking paginado de postulaciones de la vacante"
                columns={columns}
                rows={applicationsQuery.data.items}
                rowKey={(item) => item.applicationId}
              />
              {applicationsQuery.isFetching && (
                <p className={styles.loadingNote} aria-live="polite">
                  Actualizando ranking...
                </p>
              )}
              <Pagination
                page={toNumber(applicationsQuery.data.page)}
                totalPages={toNumber(applicationsQuery.data.totalPages)}
                totalItems={toNumber(applicationsQuery.data.totalItems)}
                onPageChange={(nextPage) =>
                  updateParam('page', nextPage <= 1 ? '' : String(nextPage), false)
                }
                disabled={applicationsQuery.isFetching}
              />
            </>
          )}
        </>
      ) : (
        <div className={styles.configLayout}>
          <dl className={styles.metaList}>
            <div className={styles.metaItem}>
              <dt className={styles.metaLabel}>Estado</dt>
              <dd className={styles.metaValue}>{jobStatusLabels[job.status]}</dd>
            </div>
            <div className={styles.metaItem}>
              <dt className={styles.metaLabel}>Slug público</dt>
              <dd className={styles.monoValue}>{job.publicSlug ?? 'Sin asignar'}</dd>
            </div>
            <div className={styles.metaItem}>
              <dt className={styles.metaLabel}>Creada</dt>
              <dd className={`${styles.metaValue} tabular`}>{formatDateTime(job.createdAt)}</dd>
            </div>
            <div className={styles.metaItem}>
              <dt className={styles.metaLabel}>Actualizada</dt>
              <dd className={`${styles.metaValue} tabular`}>{formatDateTime(job.updatedAt)}</dd>
            </div>
            <div className={styles.metaItem}>
              <dt className={styles.metaLabel}>Hash de contenido</dt>
              <dd className={styles.monoValue}>{job.contentHash}</dd>
            </div>
            <div className={styles.metaItem}>
              <dt className={styles.metaLabel}>Identificador</dt>
              <dd className={styles.monoValue}>{job.id}</dd>
            </div>
          </dl>

          <section className={styles.block}>
            <h2 className={styles.blockTitle}>Descripción</h2>
            <p className={styles.description}>{job.rawDescription}</p>
          </section>

          <section className={styles.block}>
            <h2 className={styles.blockTitle}>Requisitos obligatorios</h2>
            {job.mustHaveSkills.length === 0 ? (
              <p className={styles.mutedText}>No especificados.</p>
            ) : (
              <ul className={styles.skillList}>
                {job.mustHaveSkills.map((skill) => (
                  <li key={skill} className={styles.skillItem}>
                    {skill}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={styles.block}>
            <h2 className={styles.blockTitle}>Requisitos deseables</h2>
            {job.niceToHaveSkills.length === 0 ? (
              <p className={styles.mutedText}>No especificados.</p>
            ) : (
              <ul className={styles.skillList}>
                {job.niceToHaveSkills.map((skill) => (
                  <li key={skill} className={styles.skillItem}>
                    {skill}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      <VacancyFormDialog
        open={editOpen}
        editingJobId={job.id}
        onClose={() => setEditOpen(false)}
      />

      <AddApplicationDialog
        open={addOpen}
        jobId={job.id}
        onClose={() => setAddOpen(false)}
      />

      <BatchApplicationsDialog
        open={batchOpen}
        jobId={job.id}
        onClose={() => setBatchOpen(false)}
      />

      <ConfirmDialog
        open={deleteVacancyOpen}
        onClose={() => {
          if (!deleteVacancyMutation.isPending) {
            deleteVacancyMutation.reset();
            setDeleteVacancyOpen(false);
          }
        }}
        onConfirm={() => deleteVacancyMutation.mutate()}
        title="Eliminar vacante"
        description={`Se eliminará "${job.title}". Si tiene postulaciones registradas, el servidor rechazará la eliminación.`}
        confirmLabel="Eliminar"
        destructive
        busy={deleteVacancyMutation.isPending}
        error={deleteVacancyMutation.error}
      />

      <ConfirmDialog
        open={targetDeleteApp !== null}
        onClose={() => {
          if (!deleteAppMutation.isPending) {
            deleteAppMutation.reset();
            setTargetDeleteApp(null);
          }
        }}
        onConfirm={() => {
          if (targetDeleteApp) {
            deleteAppMutation.mutate(targetDeleteApp.applicationId);
          }
        }}
        title="Eliminar postulación"
        description={
          targetDeleteApp
            ? `Se eliminará la postulación "${targetDeleteApp.cvLabel}" junto con sus notas privadas.`
            : ''
        }
        confirmLabel="Eliminar"
        destructive
        busy={deleteAppMutation.isPending}
        error={deleteAppMutation.error}
      />
    </section>
  );
}