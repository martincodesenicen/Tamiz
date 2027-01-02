import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, getFieldError } from '../../common/api/errors';
import { toNumber } from '../../common/api/numeric';
import type { PipelineApplicationDetailResponse } from '../../common/api/types';
import {
  Button,
  Dialog,
  ErrorBanner,
  Field,
  Select,
  Skeleton,
  useToast,
} from '../../common/components';
import { cvFormatLabels } from '../../common/lib/format';
import { fetchCvs } from '../cvs/api';
import { createApplication } from './recruiterApi';
import styles from './AddApplicationDialog.module.css';

export interface AddApplicationDialogProps {
  open: boolean;
  jobId: string;
  onClose: () => void;
  onCreated?: (application: PipelineApplicationDetailResponse) => void;
}

export function AddApplicationDialog({
  open,
  jobId,
  onClose,
  onCreated,
}: AddApplicationDialogProps) {
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const [selectedCvId, setSelectedCvId] = useState('');
  const [analyzeWithAi, setAnalyzeWithAi] = useState(true);
  const [localError, setLocalError] = useState<string | null>(null);

  const cvsQuery = useQuery({
    queryKey: ['cvs', 'recruiter-app-picker'],
    queryFn: ({ signal }) => fetchCvs(1, 50, signal),
    enabled: open,
  });

  const cvItems = cvsQuery.data?.items ?? [];
  const activeCvId =
    cvItems.some((item) => item.id === selectedCvId) ? selectedCvId : cvItems[0]?.id ?? '';

  const createMutation = useMutation({
    mutationFn: (cvDocumentId: string) =>
      createApplication(jobId, { cvDocumentId, analyzeWithAi }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ['job-applications', jobId] });
      void queryClient.invalidateQueries({ queryKey: ['analyses'] });
      setLocalError(null);
      setSelectedCvId('');
      setAnalyzeWithAi(true);
      notify('Postulación agregada.', 'success');
      onClose();
      onCreated?.(created);
    },
  });

  const serverCvError = getFieldError(createMutation.error, 'cvDocumentId');
  const cvError = localError ?? serverCvError;
  const hasOnlyFieldError =
    createMutation.error instanceof ApiError &&
    createMutation.error.status === 400 &&
    Boolean(serverCvError);

  const handleClose = () => {
    if (createMutation.isPending) {
      return;
    }
    createMutation.reset();
    setLocalError(null);
    onClose();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeCvId) {
      setLocalError('Seleccioná un CV.');
      return;
    }
    setLocalError(null);
    createMutation.mutate(activeCvId);
  };

  const cvsHint =
    cvsQuery.data && toNumber(cvsQuery.data.totalItems) > cvItems.length
      ? `Mostrando los primeros ${cvItems.length} de ${toNumber(cvsQuery.data.totalItems)} CVs.`
      : undefined;

  const formId = 'add-application-form';

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title="Agregar CV a la vacante"
      description="Incorporá un CV de tu biblioteca al pipeline de esta búsqueda."
      busy={createMutation.isPending}
      footer={
        <div className={styles.footerActions}>
          <Button variant="secondary" onClick={handleClose} disabled={createMutation.isPending}>
            Cancelar
          </Button>
          {cvItems.length > 0 && (
            <Button
              type="submit"
              form={formId}
              variant="primary"
              loading={createMutation.isPending}
            >
              Agregar postulación
            </Button>
          )}
        </div>
      }
    >
      {cvsQuery.isPending ? (
        <Skeleton height="2.5rem" />
      ) : cvsQuery.isError ? (
        <ErrorBanner error={cvsQuery.error} onRetry={() => void cvsQuery.refetch()} />
      ) : cvItems.length === 0 ? (
        <div>
          <p className={styles.emptyText}>
            No tenés CVs cargados en tu cuenta todavía. Subí al menos uno para agregarlo al
            pipeline.
          </p>
          <Link to="/cvs" className={styles.inlineLink} onClick={handleClose}>
            Ir a CVs
          </Link>
        </div>
      ) : (
        <form id={formId} className={styles.form} onSubmit={handleSubmit} noValidate>
          <Field id="add-app-cv" label="CV" required hint={cvsHint} error={cvError}>
            <Select
              id="add-app-cv"
              value={activeCvId}
              onChange={(event) => {
                setSelectedCvId(event.target.value);
                setLocalError(null);
                if (createMutation.isError) {
                  createMutation.reset();
                }
              }}
              disabled={createMutation.isPending}
              aria-invalid={cvError ? true : undefined}
              aria-describedby={cvError ? 'add-app-cv-error' : cvsHint ? 'add-app-cv-hint' : undefined}
            >
              {cvItems.map((cv) => (
                <option key={cv.id} value={cv.id}>
                  {cv.label} ({cvFormatLabels[cv.sourceFormat]})
                </option>
              ))}
            </Select>
          </Field>

          <label className={styles.checkboxRow}>
            <input
              type="checkbox"
              className={styles.checkbox}
              checked={analyzeWithAi}
              onChange={(event) => setAnalyzeWithAi(event.target.checked)}
              disabled={createMutation.isPending}
            />
            <span>
              Ejecutar evaluación semántica con IA
              <span className={styles.checkboxHint}>
                Si se desmarca, solo se calcula el puntaje determinista.
              </span>
            </span>
          </label>

          {createMutation.isError && !hasOnlyFieldError && (
            <ErrorBanner error={createMutation.error} />
          )}
        </form>
      )}
    </Dialog>
  );
}