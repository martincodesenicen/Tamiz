import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../app/AuthProvider';
import { ApiError, getFieldError } from '../../common/api/errors';
import { toNumber } from '../../common/api/numeric';
import type { DeterministicPreviewResponse } from '../../common/api/types';
import {
  Button,
  EmptyState,
  ErrorBanner,
  Field,
  PageHeader,
  ScoreBar,
  Select,
  Skeleton,
  SkeletonRows,
  StatusTag,
  Surface,
  useToast,
} from '../../common/components';
import { cvFormatLabels, formatScore, jobKindLabels } from '../../common/lib/format';
import { fetchCvs } from '../cvs/api';
import { fetchJobs } from '../jobs/api';
import { fetchMyApplications } from '../pipeline/candidateApi';
import { DeterministicBreakdown } from './AnalysisReportView';
import { createAnalysis, previewDeterministicAnalysis } from './api';
import styles from './NewAnalysisPage.module.css';

export function NewAnalysisPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { notify } = useToast();

  const [selectedCvId, setSelectedCvId] = useState(
    () => searchParams.get('cvDocumentId') ?? ''
  );
  const [selectedJobId, setSelectedJobId] = useState(
    () => searchParams.get('jobPostingId') ?? ''
  );
  const preselectedJobTitle = searchParams.get('jobTitle');
  const [forceReanalyze, setForceReanalyze] = useState(false);
  const [localErrors, setLocalErrors] = useState<{ cv?: string; job?: string }>({});
  const [preview, setPreview] = useState<DeterministicPreviewResponse | null>(null);

  const isCandidate = user?.role === 'Candidate';

  const cvsQuery = useQuery({
    queryKey: ['cvs', 'analysis-picker'],
    queryFn: ({ signal }) => fetchCvs(1, 50, signal),
  });

  const jobsQuery = useQuery({
    queryKey: ['jobs', 'analysis-picker'],
    queryFn: ({ signal }) => fetchJobs({ page: 1, pageSize: 50, signal }),
  });

  const myAppsQuery = useQuery({
    queryKey: ['my-applications', 'analysis-picker'],
    queryFn: ({ signal }) => fetchMyApplications(1, 50, signal),
    enabled: isCandidate,
  });

  const cvItems = cvsQuery.data?.items ?? [];
  const jobItems = jobsQuery.data?.items ?? [];

  const jobOptions = [
    ...jobItems.map((job) => ({
      id: job.id,
      label: `${job.title} (${jobKindLabels[job.kind]})`,
    })),
    ...(myAppsQuery.data?.items ?? [])
      .filter((app) => !jobItems.some((j) => j.id === app.jobPostingId))
      .map((app) => ({
        id: app.jobPostingId,
        label: `${app.jobTitle} (Vacante pública)`,
      })),
  ];

  const activeCvId = selectedCvId || cvItems[0]?.id || '';
  const activeJobId = selectedJobId || jobOptions[0]?.id || '';

  const previewMutation = useMutation({
    mutationFn: previewDeterministicAnalysis,
    onSuccess: (result) => {
      setPreview(result);
    },
  });

  const runMutation = useMutation({
    mutationFn: createAnalysis,
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ['analyses'] });
      notify(
        created.cacheHit
          ? 'Se recuperó un análisis previo vigente en caché.'
          : 'Análisis registrado.',
        'success'
      );
      navigate(`/analisis/${created.id}`);
    },
  });

  const isBusy = previewMutation.isPending || runMutation.isPending;
  const activeError = runMutation.error ?? previewMutation.error;

  const cvError = localErrors.cv ?? getFieldError(activeError, 'cvDocumentId');
  const jobError = localErrors.job ?? getFieldError(activeError, 'jobPostingId');

  const hasOnlyFieldErrors =
    activeError instanceof ApiError &&
    activeError.status === 400 &&
    Boolean(
      getFieldError(activeError, 'cvDocumentId') ||
        getFieldError(activeError, 'jobPostingId')
    );

  const validateSelection = (): boolean => {
    const errors: { cv?: string; job?: string } = {};
    if (!activeCvId) {
      errors.cv = 'Seleccioná un CV.';
    }
    if (!activeJobId) {
      errors.job = 'Seleccioná una oferta o vacante.';
    }
    setLocalErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handlePreview = () => {
    if (!validateSelection()) {
      return;
    }
    runMutation.reset();
    previewMutation.mutate({
      cvDocumentId: activeCvId,
      jobPostingId: activeJobId,
    });
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!validateSelection()) {
      return;
    }
    previewMutation.reset();
    runMutation.mutate({
      cvDocumentId: activeCvId,
      jobPostingId: activeJobId,
      forceReanalyze: forceReanalyze || undefined,
    });
  };

  if (cvsQuery.isPending || jobsQuery.isPending || (isCandidate && myAppsQuery.isPending)) {
    return (
      <section className={styles.section}>
        <Skeleton width="8rem" height="1rem" />
        <Skeleton width="45%" height="2rem" />
        <SkeletonRows count={4} label="Cargando CVs y ofertas" />
      </section>
    );
  }

  if (cvsQuery.isError || jobsQuery.isError) {
    return (
      <section className={styles.section}>
        <Link to="/analisis" className={styles.backLink}>
          Volver a análisis
        </Link>
        {cvsQuery.isError && (
          <ErrorBanner error={cvsQuery.error} onRetry={() => void cvsQuery.refetch()} />
        )}
        {jobsQuery.isError && (
          <ErrorBanner error={jobsQuery.error} onRetry={() => void jobsQuery.refetch()} />
        )}
      </section>
    );
  }

  if (cvItems.length === 0 || (jobOptions.length === 0 && !selectedJobId)) {
    return (
      <section className={styles.section}>
        <Link to="/analisis" className={styles.backLink}>
          Volver a análisis
        </Link>
        <PageHeader title="Nuevo análisis" />
        <EmptyState
          title="Faltan datos para evaluar"
          description={
            cvItems.length === 0
              ? 'Primero cargá al menos un CV para poder compararlo contra una oferta.'
              : 'Necesitás al menos una oferta o vacante disponible en tu cuenta.'
          }
          action={
            <div className={styles.helperLinks}>
              <Link to="/cvs">Ir a CVs</Link>
              {isCandidate && <Link to="/ofertas">Ir a ofertas privadas</Link>}
            </div>
          }
        />
      </section>
    );
  }

  const jobsWarning =
    toNumber(jobsQuery.data.totalItems) > jobItems.length
      ? `Mostrando las primeras ${jobItems.length} de ${toNumber(jobsQuery.data.totalItems)}.`
      : undefined;
  const cvsWarning =
    toNumber(cvsQuery.data.totalItems) > cvItems.length
      ? `Mostrando los primeros ${cvItems.length} de ${toNumber(cvsQuery.data.totalItems)}.`
      : undefined;

  return (
    <section className={styles.section}>
      <Link to="/analisis" className={styles.backLink}>
        Volver a análisis
      </Link>

      <PageHeader
        title="Nuevo análisis"
        description="Probá el filtro determinista sin guardar o ejecutá la evaluación híbrida completa."
      />

      <Surface padding="lg">
        <form className={styles.form} onSubmit={handleSubmit} noValidate>
          <div className={styles.grid}>
            <Field id="analysis-cv" label="CV" required hint={cvsWarning} error={cvError}>
              <Select
                id="analysis-cv"
                value={activeCvId}
                onChange={(event) => {
                  setSelectedCvId(event.target.value);
                  setLocalErrors((prev) => ({ ...prev, cv: undefined }));
                  setPreview(null);
                }}
                disabled={isBusy}
                aria-invalid={cvError ? true : undefined}
              >
                {selectedCvId && !cvItems.some((c) => c.id === selectedCvId) && (
                  <option value={selectedCvId}>CV seleccionado ({selectedCvId.slice(0, 8)})</option>
                )}
                {cvItems.map((cv) => (
                  <option key={cv.id} value={cv.id}>
                    {cv.label} ({cvFormatLabels[cv.sourceFormat]})
                  </option>
                ))}
              </Select>
            </Field>

            <Field
              id="analysis-job"
              label="Oferta o vacante"
              required
              hint={jobsWarning}
              error={jobError}
            >
              <Select
                id="analysis-job"
                value={activeJobId}
                onChange={(event) => {
                  setSelectedJobId(event.target.value);
                  setLocalErrors((prev) => ({ ...prev, job: undefined }));
                  setPreview(null);
                }}
                disabled={isBusy}
                aria-invalid={jobError ? true : undefined}
              >
                {selectedJobId && !jobOptions.some((j) => j.id === selectedJobId) && (
                  <option value={selectedJobId}>
                    {preselectedJobTitle
                      ? `${preselectedJobTitle} (Vacante pública)`
                      : `Oferta seleccionada (${selectedJobId.slice(0, 8)})`}
                  </option>
                )}
                {jobOptions.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <label className={styles.checkboxRow}>
            <input
              type="checkbox"
              className={styles.checkbox}
              checked={forceReanalyze}
              onChange={(event) => setForceReanalyze(event.target.checked)}
              disabled={isBusy}
            />
            <span>
              Forzar reanálisis ignorando caché
              <span className={styles.checkboxHint}>
                Útil cuando querés generar una nueva corrida aunque no hayan cambiado el CV ni el
                aviso.
              </span>
            </span>
          </label>

          {activeError !== null && activeError !== undefined && !hasOnlyFieldErrors && (
            <ErrorBanner error={activeError} />
          )}

          <div className={styles.actions}>
            <Button
              type="submit"
              variant="primary"
              loading={runMutation.isPending}
              disabled={previewMutation.isPending}
            >
              Ejecutar análisis híbrido
            </Button>
            <Button
              type="button"
              variant="secondary"
              loading={previewMutation.isPending}
              disabled={runMutation.isPending}
              onClick={handlePreview}
            >
              Vista previa determinista
            </Button>
          </div>
        </form>
      </Surface>

      {(previewMutation.isPending || runMutation.isPending) && (
        <div className={styles.skeletonPreview} role="status" aria-busy="true">
          <Skeleton width="40%" height="1.5rem" />
          <SkeletonRows count={3} label="Calculando puntaje" />
        </div>
      )}

      {preview && !previewMutation.isPending && !runMutation.isPending && (
        <div className={styles.previewSection}>
          <div className={styles.previewHeader}>
            <h2 className={styles.previewTitle}>Vista previa determinista</h2>
            <StatusTag tone="info">Sin guardar en historial</StatusTag>
          </div>

          <div className={styles.previewScores}>
            <ScoreBar
              label="Puntaje determinista"
              value={toNumber(preview.result.deterministicScore)}
              tone="primary"
            />
            <ScoreBar
              label="Puntaje de respaldo sin IA"
              value={toNumber(preview.result.fallbackFinalScore)}
              tone="accent"
            />
          </div>

          {preview.result.mustHaveCapApplied && (
            <p className={styles.notice}>
              Tope por obligatorios aplicado (máximo {formatScore(preview.result.mustHaveCapLimit)}).
            </p>
          )}

          <DeterministicBreakdown detail={preview.result} />
        </div>
      )}
    </section>
  );
}