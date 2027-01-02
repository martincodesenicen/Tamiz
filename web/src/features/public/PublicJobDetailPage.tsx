import { useState, type FormEvent } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useAuth } from '../../app/AuthProvider';
import { ApiError, getFieldError } from '../../common/api/errors';
import { toNumber } from '../../common/api/numeric';
import type { ApplicationStatus, CandidateApplicationResponse } from '../../common/api/types';
import {
  Button,
  EmptyState,
  ErrorBanner,
  Field,
  Pagination,
  Select,
  Skeleton,
  SkeletonRows,
  StatusTag,
  Surface,
  useToast,
  type StatusTone,
} from '../../common/components';
import {
  applicationStatusLabels,
  cvFormatLabels,
  formatDateTime,
} from '../../common/lib/format';
import { applyToPublicJob, fetchCandidateCvs, fetchPublicJobBySlug } from './api';
import { fetchMyApplications, updateMyApplicationCv } from '../pipeline/candidateApi';
import styles from './PublicJobDetailPage.module.css';

const CV_PAGE_SIZE = 50;

const applicationStatusTones: Record<ApplicationStatus, StatusTone> = {
  New: 'info',
  Shortlisted: 'info',
  Interview: 'warning',
  Rejected: 'danger',
  Hired: 'success',
};

export function PublicJobDetailPage() {
  const { slug = '' } = useParams();
  const location = useLocation();
  const { status: authStatus, user } = useAuth();
  const { notify } = useToast();

  const [cvPage, setCvPage] = useState(1);
  const [selectedCvId, setSelectedCvId] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [application, setApplication] = useState<CandidateApplicationResponse | null>(null);

  const jobQuery = useQuery({
    queryKey: ['public-job', slug],
    queryFn: ({ signal }) => fetchPublicJobBySlug(slug, signal),
    enabled: slug.length > 0,
  });

  const isCandidate = authStatus === 'authenticated' && user?.role === 'Candidate';

  const cvsQuery = useQuery({
    queryKey: ['candidate-cvs-picker', cvPage, CV_PAGE_SIZE],
    queryFn: ({ signal }) => fetchCandidateCvs(cvPage, CV_PAGE_SIZE, signal),
    enabled: isCandidate && jobQuery.isSuccess,
  });

  const myAppsQuery = useQuery({
    queryKey: ['my-applications', 'public-job-check'],
    queryFn: ({ signal }) => fetchMyApplications(1, 50, signal),
    enabled: isCandidate && jobQuery.isSuccess,
  });

  const existingApplication =
    application ??
    myAppsQuery.data?.items.find((item) => item.jobPostingId === jobQuery.data?.id) ??
    null;

  const cvItems = cvsQuery.data?.items ?? [];
  const activeCvId = cvItems.some((item) => item.id === selectedCvId)
    ? selectedCvId
    : existingApplication?.cvDocumentId &&
        cvItems.some((item) => item.id === existingApplication.cvDocumentId)
      ? existingApplication.cvDocumentId
      : (cvItems[0]?.id ?? '');

  const applyMutation = useMutation({
    mutationFn: (cvDocumentId: string) => applyToPublicJob(slug, { cvDocumentId }),
    onSuccess: (result) => {
      setApplication(result);
      setLocalError(null);
      notify('Postulación registrada.', 'success');
      void myAppsQuery.refetch();
    },
  });

  const updateCvMutation = useMutation({
    mutationFn: (cvDocumentId: string) => {
      if (!existingApplication) {
        throw new Error('No hay postulación para actualizar.');
      }
      return updateMyApplicationCv(existingApplication.applicationId, { cvDocumentId });
    },
    onSuccess: (updated) => {
      setApplication(updated);
      setLocalError(null);
      notify('CV de la postulación actualizado.', 'success');
      void myAppsQuery.refetch();
    },
  });

  const serverCvError = getFieldError(applyMutation.error, 'cvDocumentId');
  const cvError = localError ?? serverCvError;

  const handleApplySubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeCvId) {
      setLocalError('Seleccioná un CV para postularte.');
      return;
    }
    setLocalError(null);
    applyMutation.mutate(activeCvId);
  };

  if (jobQuery.isPending) {
    return (
      <section className={styles.section}>
        <Skeleton width="8rem" height="1rem" />
        <Skeleton width="55%" height="2rem" />
        <SkeletonRows count={5} label="Cargando detalle de la vacante" />
      </section>
    );
  }

  if (jobQuery.isError) {
    const isNotFound = jobQuery.error instanceof ApiError && jobQuery.error.status === 404;
    if (isNotFound) {
      return (
        <section className={styles.section}>
          <Link to="/vacantes" className={styles.backLink}>
            Volver a vacantes
          </Link>
          <EmptyState
            title="Vacante no encontrada"
            description="El enlace no existe o la vacante dejó de estar abierta para postulaciones."
            action={
              <Link to="/vacantes" className={styles.secondaryLink}>
                Ver vacantes abiertas
              </Link>
            }
          />
        </section>
      );
    }

    return (
      <section className={styles.section}>
        <Link to="/vacantes" className={styles.backLink}>
          Volver a vacantes
        </Link>
        <ErrorBanner
          error={jobQuery.error}
          onRetry={() => void jobQuery.refetch()}
        />
      </section>
    );
  }

  const job = jobQuery.data;
  const loginNext = encodeURIComponent(location.pathname);

  const renderApplyPanel = () => {
    if (authStatus === 'loading') {
      return (
        <div className={styles.applyPanel}>
          <Skeleton width="60%" height="1.25rem" />
          <Skeleton width="100%" height="2.5rem" />
        </div>
      );
    }

    if (authStatus !== 'authenticated' || !user) {
      return (
        <div className={styles.applyPanel}>
          <h2 className={styles.panelTitle}>Postularse</h2>
          <p className={styles.panelText}>
            Iniciá sesión con una cuenta de candidato para elegir uno de tus CVs y enviar la
            postulación.
          </p>
          <div className={styles.panelActions}>
            <Link to={`/login?next=${loginNext}`} className={styles.primaryLink}>
              Ingresar para postularme
            </Link>
            <Link to="/registro?role=Candidate" className={styles.secondaryLink}>
              Crear cuenta de candidato
            </Link>
          </div>
        </div>
      );
    }

    if (user.role !== 'Candidate') {
      return (
        <div className={styles.applyPanel}>
          <h2 className={styles.panelTitle}>Postulación</h2>
          <p className={styles.panelText}>
            Las postulaciones públicas están habilitadas únicamente para cuentas con rol Candidato.
          </p>
        </div>
      );
    }

    if (myAppsQuery.isPending && !application) {
      return (
        <div className={styles.applyPanel}>
          <h2 className={styles.panelTitle}>Postulación</h2>
          <Skeleton width="100%" height="2.5rem" />
          <Skeleton width="100%" height="2.5rem" />
        </div>
      );
    }

    if (existingApplication) {
      const hasCvList = cvItems.length > 0;
      const isSameCv = activeCvId === existingApplication.cvDocumentId;

      return (
        <div className={styles.confirmation}>
          <div className={styles.confirmationHeader}>
            <h2 className={styles.panelTitle}>Ya te postulaste</h2>
            <StatusTag tone={applicationStatusTones[existingApplication.status]}>
              {applicationStatusLabels[existingApplication.status]}
            </StatusTag>
          </div>
          <p className={styles.panelText}>
            Tu envío ya está registrado para esta vacante. Podés actualizar el CV enviado si querés
            usar otra versión.
          </p>
          <dl className={styles.confirmationList}>
            <div className={styles.confirmationRow}>
              <dt className={styles.confirmationLabel}>CV enviado</dt>
              <dd className={styles.confirmationValue}>{existingApplication.cvLabel}</dd>
            </div>
            <div className={styles.confirmationRow}>
              <dt className={styles.confirmationLabel}>Fecha</dt>
              <dd className={`${styles.confirmationValue} tabular`}>
                {formatDateTime(existingApplication.appliedAt)}
              </dd>
            </div>
            <div className={styles.confirmationRow}>
              <dt className={styles.confirmationLabel}>Identificador</dt>
              <dd className={styles.confirmationMono}>{existingApplication.applicationId}</dd>
            </div>
          </dl>

          {hasCvList && (
            <form
              className={styles.applyForm}
              onSubmit={(event) => {
                event.preventDefault();
                if (!activeCvId || isSameCv) {
                  return;
                }
                setLocalError(null);
                updateCvMutation.mutate(activeCvId);
              }}
              noValidate
            >
              <Field id="update-cv-select" label="Cambiar CV enviado">
                <Select
                  id="update-cv-select"
                  value={activeCvId}
                  onChange={(event) => {
                    setSelectedCvId(event.target.value);
                    setLocalError(null);
                    if (updateCvMutation.isError) {
                      updateCvMutation.reset();
                    }
                  }}
                  disabled={updateCvMutation.isPending}
                >
                  {cvItems.map((cv) => (
                    <option key={cv.id} value={cv.id}>
                      {cv.label} ({cvFormatLabels[cv.sourceFormat]})
                    </option>
                  ))}
                </Select>
              </Field>

              {updateCvMutation.isError && <ErrorBanner error={updateCvMutation.error} />}

              <Button
                type="submit"
                variant="secondary"
                fullWidth
                disabled={isSameCv}
                loading={updateCvMutation.isPending}
              >
                Actualizar CV
              </Button>
            </form>
          )}

          <div className={styles.panelActions}>
            <Link to="/postulaciones" className={styles.primaryLink}>
              Ver mis postulaciones
            </Link>
            <Link to="/vacantes" className={styles.secondaryLink}>
              Explorar otras vacantes
            </Link>
          </div>
        </div>
      );
    }

    if (cvsQuery.isPending) {
      return (
        <div className={styles.applyPanel}>
          <h2 className={styles.panelTitle}>Postularse</h2>
          <Skeleton width="100%" height="2.5rem" />
          <Skeleton width="100%" height="2.5rem" />
        </div>
      );
    }

    if (cvsQuery.isError) {
      return (
        <div className={styles.applyPanel}>
          <h2 className={styles.panelTitle}>Postularse</h2>
          <ErrorBanner
            error={cvsQuery.error}
            onRetry={() => void cvsQuery.refetch()}
          />
        </div>
      );
    }

    if (cvItems.length === 0) {
      return (
        <div className={styles.applyPanel}>
          <h2 className={styles.panelTitle}>Postularse</h2>
          <p className={styles.panelText}>
            Todavía no tenés CVs cargados en tu cuenta. Subí uno para enviar tu postulación.
          </p>
          <div className={styles.panelActions}>
            <Link to="/cvs" className={styles.primaryLink}>
              Ir a Mis CVs
            </Link>
            <Button
              variant="secondary"
              fullWidth
              loading={cvsQuery.isFetching}
              onClick={() => void cvsQuery.refetch()}
            >
              Actualizar CVs
            </Button>
          </div>
        </div>
      );
    }

    const totalCvPages = toNumber(cvsQuery.data.totalPages);

    return (
      <div className={styles.applyPanel}>
        <h2 className={styles.panelTitle}>Postularse</h2>
        <form className={styles.applyForm} onSubmit={handleApplySubmit} noValidate>
          <Field
            id="apply-cv-select"
            label="CV a enviar"
            required
            error={cvError}
          >
            <Select
              id="apply-cv-select"
              value={activeCvId}
              onChange={(event) => {
                setSelectedCvId(event.target.value);
                setLocalError(null);
                if (applyMutation.isError) {
                  applyMutation.reset();
                }
              }}
              disabled={applyMutation.isPending}
              aria-invalid={cvError ? true : undefined}
              aria-describedby={cvError ? 'apply-cv-select-error' : undefined}
            >
              {cvItems.map((cv) => (
                <option key={cv.id} value={cv.id}>
                  {cv.label} ({cvFormatLabels[cv.sourceFormat]})
                </option>
              ))}
            </Select>
          </Field>

          {totalCvPages > 1 && (
            <Pagination
              page={toNumber(cvsQuery.data.page)}
              totalPages={totalCvPages}
              totalItems={toNumber(cvsQuery.data.totalItems)}
              onPageChange={setCvPage}
              disabled={cvsQuery.isFetching || applyMutation.isPending}
            />
          )}

          {applyMutation.isError && !serverCvError && (
            <ErrorBanner error={applyMutation.error} />
          )}

          <div className={styles.panelActions}>
            <Button
              type="submit"
              variant="primary"
              fullWidth
              loading={applyMutation.isPending}
            >
              Enviar postulación
            </Button>
            <Link to="/cvs" className={styles.secondaryLink}>
              Administrar mis CVs
            </Link>
          </div>
        </form>
      </div>
    );
  };

  return (
    <section className={styles.section}>
      <Link to="/vacantes" className={styles.backLink}>
        Volver a vacantes
      </Link>

      <header className={styles.header}>
        <h1 className={styles.title}>{job.title}</h1>
        <div className={styles.meta}>
          {job.companyName && <span>{job.companyName}</span>}
          <span className="tabular">Actualizada el {formatDateTime(job.updatedAt)}</span>
          <span className={styles.slug}>{job.publicSlug}</span>
        </div>
      </header>

      <div className={styles.layout}>
        <div className={styles.details}>
          <section className={`${styles.block} ${styles.blockFirst}`}>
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

        <aside aria-label="Postulación a la vacante">
          <Surface tone="subtle" padding="lg">
            {renderApplyPanel()}
          </Surface>
        </aside>
      </div>
    </section>
  );
}