import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, getFieldError } from '../../common/api/errors';
import { toNullableNumber, toNumber } from '../../common/api/numeric';
import type { ApplicationNoteResponse, ApplicationStatus } from '../../common/api/types';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Field,
  PageHeader,
  Pagination,
  Skeleton,
  SkeletonRows,
  StatusTag,
  Textarea,
  useToast,
  type StatusTone,
} from '../../common/components';
import {
  applicationStatusLabels,
  cvFormatLabels,
  formatDateTime,
} from '../../common/lib/format';
import { getAllowedNextApplicationStatuses, MAX_NOTE_LENGTH } from '../../common/lib/pipelineRules';
import { AnalysisReportView } from '../analyses/AnalysisReportView';
import { retrySemanticAnalysis } from '../analyses/api';
import {
  analyzeApplication,
  createApplicationNote,
  deleteApplication,
  deleteApplicationNote,
  fetchApplicationById,
  fetchApplicationNotes,
  updateApplicationStatus,
} from './recruiterApi';
import styles from './ApplicationDetailPage.module.css';

const NOTES_PAGE_SIZE = 10;

const statusTones: Record<ApplicationStatus, StatusTone> = {
  New: 'info',
  Shortlisted: 'info',
  Interview: 'warning',
  Rejected: 'danger',
  Hired: 'success',
};

function warningToneForSeverity(severity: string): StatusTone {
  const normalized = severity.trim().toLowerCase();
  if (normalized === 'high' || normalized === 'error' || normalized === 'critical') {
    return 'danger';
  }
  if (normalized === 'medium' || normalized === 'warning' || normalized === 'warn') {
    return 'warning';
  }
  return 'info';
}

export function ApplicationDetailPage() {
  const { applicationId = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const [notesPage, setNotesPage] = useState(1);
  const [noteBody, setNoteBody] = useState('');
  const [noteLocalError, setNoteLocalError] = useState<string | null>(null);
  const [deleteAppOpen, setDeleteAppOpen] = useState(false);
  const [targetDeleteNote, setTargetDeleteNote] = useState<ApplicationNoteResponse | null>(null);

  const appQuery = useQuery({
    queryKey: ['application', applicationId],
    queryFn: ({ signal }) => fetchApplicationById(applicationId, signal),
    enabled: applicationId.length > 0,
  });

  const notesQuery = useQuery({
    queryKey: ['application-notes', applicationId, notesPage, NOTES_PAGE_SIZE],
    queryFn: ({ signal }) =>
      fetchApplicationNotes(applicationId, notesPage, NOTES_PAGE_SIZE, signal),
    enabled: applicationId.length > 0 && appQuery.isSuccess,
    placeholderData: keepPreviousData,
  });

  const statusMutation = useMutation({
    mutationFn: (nextStatus: ApplicationStatus) =>
      updateApplicationStatus(applicationId, { status: nextStatus }),
    onSuccess: (summary) => {
      void queryClient.invalidateQueries({ queryKey: ['application', applicationId] });
      void queryClient.invalidateQueries({ queryKey: ['job-applications', summary.jobPostingId] });
      notify(`Estado actualizado a ${applicationStatusLabels[summary.status]}.`, 'success');
    },
  });

  const analyzeMutation = useMutation({
    mutationFn: (forceReanalyze: boolean) =>
      analyzeApplication(applicationId, forceReanalyze),
    onSuccess: (analysis) => {
      void queryClient.invalidateQueries({ queryKey: ['application', applicationId] });
      void queryClient.invalidateQueries({ queryKey: ['job-applications', analysis.jobPostingId] });
      void queryClient.invalidateQueries({ queryKey: ['analyses'] });
      notify(
        analysis.status === 'Completed'
          ? 'Análisis completado.'
          : 'Análisis actualizado con respaldo determinista.',
        analysis.status === 'Completed' ? 'success' : 'info'
      );
    },
  });

  const retryMutation = useMutation({
    mutationFn: (analysisId: string) => retrySemanticAnalysis(analysisId),
    onSuccess: (analysis) => {
      void queryClient.invalidateQueries({ queryKey: ['application', applicationId] });
      void queryClient.invalidateQueries({ queryKey: ['job-applications', analysis.jobPostingId] });
      void queryClient.invalidateQueries({ queryKey: ['analyses'] });
      notify(
        analysis.status === 'Completed'
          ? 'Evaluación semántica completada.'
          : 'No se pudo completar la etapa semántica; se conserva el puntaje determinista.',
        analysis.status === 'Completed' ? 'success' : 'info'
      );
    },
  });

  const createNoteMutation = useMutation({
    mutationFn: (body: string) => createApplicationNote(applicationId, { body }),
    onSuccess: () => {
      setNoteBody('');
      setNoteLocalError(null);
      setNotesPage(1);
      void queryClient.invalidateQueries({ queryKey: ['application-notes', applicationId] });
      void queryClient.invalidateQueries({ queryKey: ['application', applicationId] });
      if (appQuery.data) {
        void queryClient.invalidateQueries({
          queryKey: ['job-applications', appQuery.data.jobPostingId],
        });
      }
      notify('Nota privada guardada.', 'success');
    },
  });

  const deleteNoteMutation = useMutation({
    mutationFn: (noteId: string) => deleteApplicationNote(applicationId, noteId),
    onSuccess: () => {
      setTargetDeleteNote(null);
      void queryClient.invalidateQueries({ queryKey: ['application-notes', applicationId] });
      void queryClient.invalidateQueries({ queryKey: ['application', applicationId] });
      if (appQuery.data) {
        void queryClient.invalidateQueries({
          queryKey: ['job-applications', appQuery.data.jobPostingId],
        });
      }
      notify('Nota eliminada.', 'success');
    },
  });

  const deleteAppMutation = useMutation({
    mutationFn: () => deleteApplication(applicationId),
    onSuccess: () => {
      const targetJobId = appQuery.data?.jobPostingId;
      if (targetJobId) {
        void queryClient.invalidateQueries({ queryKey: ['job-applications', targetJobId] });
      }
      notify('Postulación eliminada.', 'success');
      navigate(targetJobId ? `/vacantes-gestion/${targetJobId}` : '/vacantes-gestion', {
        replace: true,
      });
    },
  });

  const serverNoteError = getFieldError(createNoteMutation.error, 'body');
  const noteError = noteLocalError ?? serverNoteError;
  const hasOnlyNoteFieldError =
    createNoteMutation.error instanceof ApiError &&
    createNoteMutation.error.status === 400 &&
    Boolean(serverNoteError);

  const handleNoteSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = noteBody.trim();
    if (!trimmed) {
      setNoteLocalError('Escribí el contenido de la nota.');
      return;
    }
    if (trimmed.length > MAX_NOTE_LENGTH) {
      setNoteLocalError(`La nota no puede superar los ${MAX_NOTE_LENGTH} caracteres.`);
      return;
    }
    setNoteLocalError(null);
    createNoteMutation.mutate(trimmed);
  };

  if (appQuery.isPending) {
    return (
      <section className={styles.section}>
        <Skeleton width="8rem" height="1rem" />
        <Skeleton width="50%" height="2rem" />
        <SkeletonRows count={6} label="Cargando postulación" />
      </section>
    );
  }

  if (appQuery.isError) {
    const isNotFound = appQuery.error instanceof ApiError && appQuery.error.status === 404;
    return (
      <section className={styles.section}>
        <Link to="/vacantes-gestion" className={styles.backLink}>
          Volver a Mis vacantes
        </Link>
        {isNotFound ? (
          <EmptyState
            title="Postulación no encontrada"
            description="El registro no existe o no pertenece a tus vacantes."
            action={
              <Link to="/vacantes-gestion" className={styles.inlineLink}>
                Ir a Mis vacantes
              </Link>
            }
          />
        ) : (
          <ErrorBanner error={appQuery.error} onRetry={() => void appQuery.refetch()} />
        )}
      </section>
    );
  }

  const app = appQuery.data;
  const allowedNext = getAllowedNextApplicationStatuses(app.status);
  const cvPageCount = toNullableNumber(app.cvPageCount);
  const noteItems = notesQuery.data?.items ?? [];

  return (
    <section className={styles.section}>
      <Link to={`/vacantes-gestion/${app.jobPostingId}`} className={styles.backLink}>
        Volver al ranking de {app.jobTitle}
      </Link>

      <PageHeader
        title={app.cvLabel}
        description={app.jobTitle}
        actions={
          <Button
            variant="ghost"
            onClick={() => {
              deleteAppMutation.reset();
              setDeleteAppOpen(true);
            }}
          >
            Eliminar postulación
          </Button>
        }
      />

      <div className={styles.statusBand}>
        <div className={styles.metaRow}>
          <StatusTag tone={statusTones[app.status]}>
            {applicationStatusLabels[app.status]}
          </StatusTag>
          <StatusTag tone={app.isExternalUpload ? 'info' : 'neutral'}>
            {app.isExternalUpload ? 'Postulación externa' : 'Cargado por recruiter'}
          </StatusTag>
          <span className="tabular">Alta: {formatDateTime(app.createdAt)}</span>
          <span className="tabular">Actualizada: {formatDateTime(app.updatedAt)}</span>
        </div>

        <div className={styles.transitions}>
          {allowedNext.length === 0 ? (
            <span className={styles.mutedText}>
              Estado final sin transiciones disponibles.
            </span>
          ) : (
            <>
              <span className={styles.transitionLabel}>Mover a:</span>
              {allowedNext.map((nextStatus) => (
                <Button
                  key={nextStatus}
                  variant="secondary"
                  size="sm"
                  loading={statusMutation.isPending}
                  onClick={() => statusMutation.mutate(nextStatus)}
                >
                  {applicationStatusLabels[nextStatus]}
                </Button>
              ))}
            </>
          )}
        </div>

        {statusMutation.isError && <ErrorBanner error={statusMutation.error} />}
      </div>

      <section className={`${styles.block} ${styles.blockFirst}`}>
        <div className={styles.blockHeader}>
          <h2 className={styles.blockTitle}>Evaluación ATS</h2>
          {app.latestAnalysis ? (
            <Button
              variant="secondary"
              size="sm"
              loading={analyzeMutation.isPending}
              disabled={retryMutation.isPending}
              onClick={() => analyzeMutation.mutate(true)}
            >
              Recalcular análisis
            </Button>
          ) : (
            <Button
              variant="primary"
              size="sm"
              loading={analyzeMutation.isPending}
              onClick={() => analyzeMutation.mutate(false)}
            >
              Ejecutar análisis híbrido
            </Button>
          )}
        </div>

        {analyzeMutation.isError && <ErrorBanner error={analyzeMutation.error} />}

        {app.latestAnalysis ? (
          <AnalysisReportView
            analysis={app.latestAnalysis}
            showDocumentLinks={false}
            onRetrySemantic={() => retryMutation.mutate(app.latestAnalysis!.id)}
            retrying={retryMutation.isPending}
            retryError={retryMutation.error}
          />
        ) : (
          <EmptyState
            title="Sin evaluación registrada"
            description="Ejecutá el análisis híbrido para obtener puntaje determinista, resumen ejecutivo y preguntas de entrevista."
            action={
              <Button
                variant="primary"
                loading={analyzeMutation.isPending}
                onClick={() => analyzeMutation.mutate(false)}
              >
                Ejecutar análisis híbrido
              </Button>
            }
          />
        )}
      </section>

      <section className={styles.block}>
        <h2 className={styles.blockTitle}>Notas privadas</h2>

        <form className={styles.noteForm} onSubmit={handleNoteSubmit} noValidate>
          <Field id="note-body" label="Nueva nota interna" required error={noteError}>
            <Textarea
              id="note-body"
              value={noteBody}
              onChange={(event) => {
                setNoteBody(event.target.value);
                if (noteLocalError) {
                  setNoteLocalError(null);
                }
                if (createNoteMutation.isError) {
                  createNoteMutation.reset();
                }
              }}
              placeholder="Registrá observaciones de entrevista o seguimiento. El candidato no ve estas notas."
              className={styles.noteArea}
              maxLength={MAX_NOTE_LENGTH}
              disabled={createNoteMutation.isPending}
              aria-invalid={noteError ? true : undefined}
              aria-describedby={noteError ? 'note-body-error' : undefined}
            />
          </Field>

          {createNoteMutation.isError && !hasOnlyNoteFieldError && (
            <ErrorBanner error={createNoteMutation.error} />
          )}

          <div className={styles.noteFormFooter}>
            <span className={styles.charCounter}>
              {noteBody.length}/{MAX_NOTE_LENGTH}
            </span>
            <Button type="submit" variant="primary" loading={createNoteMutation.isPending}>
              Guardar nota
            </Button>
          </div>
        </form>

        {notesQuery.isPending ? (
          <SkeletonRows count={2} label="Cargando notas privadas" />
        ) : notesQuery.isError ? (
          <ErrorBanner error={notesQuery.error} onRetry={() => void notesQuery.refetch()} />
        ) : noteItems.length === 0 ? (
          <p className={styles.mutedText}>Todavía no hay notas para esta postulación.</p>
        ) : (
          <>
            <ul className={styles.noteList}>
              {noteItems.map((note) => (
                <li key={note.id} className={styles.noteItem}>
                  <div className={styles.noteHeader}>
                    <div className={styles.noteMeta}>
                      <span className={styles.noteAuthor}>{note.authorName}</span>
                      <span className={styles.noteDate}>{formatDateTime(note.createdAt)}</span>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        deleteNoteMutation.reset();
                        setTargetDeleteNote(note);
                      }}
                    >
                      Eliminar
                    </Button>
                  </div>
                  <p className={styles.noteBody}>{note.body}</p>
                </li>
              ))}
            </ul>
            {toNumber(notesQuery.data.totalPages) > 1 && (
              <Pagination
                page={toNumber(notesQuery.data.page)}
                totalPages={toNumber(notesQuery.data.totalPages)}
                totalItems={toNumber(notesQuery.data.totalItems)}
                onPageChange={setNotesPage}
                disabled={notesQuery.isFetching}
              />
            )}
          </>
        )}
      </section>

      <section className={styles.block}>
        <div className={styles.blockHeader}>
          <h2 className={styles.blockTitle}>Documento del candidato</h2>
          {!app.isExternalUpload && (
            <Link to={`/cvs/${app.cvDocumentId}`} className={styles.inlineLink}>
              Abrir en biblioteca de CVs
            </Link>
          )}
        </div>

        <div className={styles.metaRow}>
          <StatusTag tone="neutral">{cvFormatLabels[app.cvSourceFormat]}</StatusTag>
          <span className="tabular">
            Páginas: {cvPageCount !== null ? cvPageCount : 'No aplica'}
          </span>
        </div>

        {app.cvFormatWarnings.length > 0 && (
          <ul className={styles.warningList}>
            {app.cvFormatWarnings.map((warning, index) => (
              <li key={`${warning.code}-${index}`} className={styles.warningItem}>
                <div className={styles.warningTop}>
                  <StatusTag tone={warningToneForSeverity(warning.severity)}>
                    {warning.severity}
                  </StatusTag>
                  <span className={styles.warningCode}>{warning.code}</span>
                </div>
                <p className={styles.warningMessage}>{warning.message}</p>
              </li>
            ))}
          </ul>
        )}

        <pre className={styles.extractedText}>{app.cvExtractedText}</pre>
      </section>

      <ConfirmDialog
        open={deleteAppOpen}
        onClose={() => {
          if (!deleteAppMutation.isPending) {
            deleteAppMutation.reset();
            setDeleteAppOpen(false);
          }
        }}
        onConfirm={() => deleteAppMutation.mutate()}
        title="Eliminar postulación"
        description={`Se eliminará la postulación "${app.cvLabel}" junto con sus notas privadas.`}
        confirmLabel="Eliminar"
        destructive
        busy={deleteAppMutation.isPending}
        error={deleteAppMutation.error}
      />

      <ConfirmDialog
        open={targetDeleteNote !== null}
        onClose={() => {
          if (!deleteNoteMutation.isPending) {
            deleteNoteMutation.reset();
            setTargetDeleteNote(null);
          }
        }}
        onConfirm={() => {
          if (targetDeleteNote) {
            deleteNoteMutation.mutate(targetDeleteNote.id);
          }
        }}
        title="Eliminar nota"
        description="Esta acción elimina de forma permanente la nota privada."
        confirmLabel="Eliminar"
        destructive
        busy={deleteNoteMutation.isPending}
        error={deleteNoteMutation.error}
      />
    </section>
  );
}