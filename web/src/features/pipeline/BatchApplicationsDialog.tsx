import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, getFieldError } from '../../common/api/errors';
import { toNumber } from '../../common/api/numeric';
import type {
  BatchApplicationItemResult,
  BatchCreateApplicationsResponse,
} from '../../common/api/types';
import {
  Button,
  DataTable,
  Dialog,
  ErrorBanner,
  SkeletonRows,
  StatusTag,
  useToast,
  type DataTableColumn,
  type StatusTone,
} from '../../common/components';
import { analysisStatusLabels, cvFormatLabels, formatScore } from '../../common/lib/format';
import { MAX_BATCH_SIZE } from '../../common/lib/pipelineRules';
import { fetchCvs } from '../cvs/api';
import { batchCreateApplications } from './recruiterApi';
import styles from './BatchApplicationsDialog.module.css';

export interface BatchApplicationsDialogProps {
  open: boolean;
  jobId: string;
  onClose: () => void;
}

function getOutcomePresentation(outcome: string): { label: string; tone: StatusTone } {
  const normalized = outcome.trim().toLowerCase();
  if (normalized === 'created') {
    return { label: 'Creada', tone: 'success' };
  }
  if (normalized === 'skipped' || normalized === 'duplicate') {
    return { label: 'Omitida', tone: 'warning' };
  }
  if (normalized === 'failed' || normalized === 'error') {
    return { label: 'Fallida', tone: 'danger' };
  }
  return { label: outcome, tone: 'neutral' };
}

export function BatchApplicationsDialog({
  open,
  jobId,
  onClose,
}: BatchApplicationsDialogProps) {
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [analyzeWithAi, setAnalyzeWithAi] = useState(true);
  const [localError, setLocalError] = useState<string | null>(null);
  const [result, setResult] = useState<BatchCreateApplicationsResponse | null>(null);

  const cvsQuery = useQuery({
    queryKey: ['cvs', 'recruiter-batch-picker'],
    queryFn: ({ signal }) => fetchCvs(1, 50, signal),
    enabled: open,
  });

  const cvItems = cvsQuery.data?.items ?? [];
  const cvLabels: Record<string, string> = {};
  for (const cv of cvItems) {
    cvLabels[cv.id] = cv.label;
  }

  const batchMutation = useMutation({
    mutationFn: (cvDocumentIds: string[]) =>
      batchCreateApplications(jobId, { cvDocumentIds, analyzeWithAi }),
    onSuccess: (response) => {
      void queryClient.invalidateQueries({ queryKey: ['job-applications', jobId] });
      void queryClient.invalidateQueries({ queryKey: ['analyses'] });
      setResult(response);
      setLocalError(null);
      notify(
        `Lote procesado: ${toNumber(response.createdCount)} creada(s), ${toNumber(response.skippedCount)} omitida(s).`,
        'success'
      );
    },
  });

  const serverError = getFieldError(batchMutation.error, 'cvDocumentIds');
  const selectionError = localError ?? serverError;
  const hasOnlyFieldError =
    batchMutation.error instanceof ApiError &&
    batchMutation.error.status === 400 &&
    Boolean(serverError);

  const toggleCv = (id: string) => {
    setLocalError(null);
    if (batchMutation.isError) {
      batchMutation.reset();
    }
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= MAX_BATCH_SIZE) {
        return prev;
      }
      return [...prev, id];
    });
  };

  const resetDialogState = () => {
    setSelectedIds([]);
    setAnalyzeWithAi(true);
    setLocalError(null);
    setResult(null);
    batchMutation.reset();
  };

  const handleClose = () => {
    if (batchMutation.isPending) {
      return;
    }
    resetDialogState();
    onClose();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (selectedIds.length === 0) {
      setLocalError('Seleccioná al menos un CV.');
      return;
    }
    if (selectedIds.length > MAX_BATCH_SIZE) {
      setLocalError(`El máximo por lote es ${MAX_BATCH_SIZE} CVs.`);
      return;
    }
    setLocalError(null);
    batchMutation.mutate(selectedIds);
  };

  const resultColumns: DataTableColumn<BatchApplicationItemResult>[] = [
    {
      key: 'cv',
      header: 'CV',
      render: (item) => (
        <div className={styles.detailCell}>
          <span>{cvLabels[item.cvDocumentId] ?? item.cvDocumentId.slice(0, 8)}</span>
          {item.applicationId && (
            <Link
              to={`/postulaciones/${item.applicationId}`}
              className={styles.inlineLink}
              onClick={handleClose}
            >
              Ver detalle
            </Link>
          )}
        </div>
      ),
    },
    {
      key: 'outcome',
      header: 'Resultado',
      render: (item) => {
        const meta = getOutcomePresentation(item.outcome);
        return <StatusTag tone={meta.tone}>{meta.label}</StatusTag>;
      },
    },
    {
      key: 'analysis',
      header: 'Análisis',
      render: (item) =>
        item.analysisStatus ? analysisStatusLabels[item.analysisStatus] : '-',
    },
    {
      key: 'score',
      header: 'Final',
      align: 'right',
      render: (item) => <span className="mono tabular">{formatScore(item.finalScore)}</span>,
    },
    {
      key: 'message',
      header: 'Detalle',
      render: (item) => (
        <div className={styles.detailCell}>
          <span className={styles.message}>{item.message ?? '-'}</span>
          {item.cacheHit && <StatusTag tone="info">Caché</StatusTag>}
        </div>
      ),
    },
  ];

  const formId = 'batch-applications-form';

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title="Carga en lote"
      description={`Agregá hasta ${MAX_BATCH_SIZE} CVs de tu biblioteca en una misma corrida. El procesamiento es secuencial y respeta el presupuesto de tiempo para IA.`}
      busy={batchMutation.isPending}
      size="wide"
      footer={
        <div className={styles.footerActions}>
          {result ? (
            <>
              <Button variant="secondary" onClick={resetDialogState}>
                Cargar otro lote
              </Button>
              <Button variant="primary" onClick={handleClose}>
                Cerrar
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="secondary"
                onClick={handleClose}
                disabled={batchMutation.isPending}
              >
                Cancelar
              </Button>
              {cvItems.length > 0 && (
                <Button
                  type="submit"
                  form={formId}
                  variant="primary"
                  loading={batchMutation.isPending}
                >
                  Procesar lote ({selectedIds.length})
                </Button>
              )}
            </>
          )}
        </div>
      }
    >
      {result ? (
        <div>
          <div className={styles.summary}>
            <div className={styles.summaryItem}>
              <span className={styles.summaryLabel}>Solicitados</span>
              <span className={styles.summaryValue}>{toNumber(result.totalRequested)}</span>
            </div>
            <div className={styles.summaryItem}>
              <span className={styles.summaryLabel}>Creados</span>
              <span className={styles.summaryValue}>{toNumber(result.createdCount)}</span>
            </div>
            <div className={styles.summaryItem}>
              <span className={styles.summaryLabel}>Omitidos</span>
              <span className={styles.summaryValue}>{toNumber(result.skippedCount)}</span>
            </div>
            <div className={styles.summaryItem}>
              <span className={styles.summaryLabel}>Fallidos</span>
              <span className={styles.summaryValue}>{toNumber(result.failedCount)}</span>
            </div>
          </div>

          <DataTable
            caption="Resultado individual de la carga en lote"
            columns={resultColumns}
            rows={result.items}
            rowKey={(item) => item.cvDocumentId}
          />
        </div>
      ) : cvsQuery.isPending ? (
        <SkeletonRows count={4} label="Cargando biblioteca de CVs" />
      ) : cvsQuery.isError ? (
        <ErrorBanner error={cvsQuery.error} onRetry={() => void cvsQuery.refetch()} />
      ) : cvItems.length === 0 ? (
        <div>
          <p className={styles.emptyText}>
            No tenés CVs cargados en tu cuenta todavía. Subí archivos desde la sección CVs.
          </p>
          <Link to="/cvs" className={styles.inlineLink} onClick={handleClose}>
            Ir a CVs
          </Link>
        </div>
      ) : (
        <form id={formId} className={styles.form} onSubmit={handleSubmit} noValidate>
          <div className={styles.selectionHeader}>
            <span className={styles.selectionLabel}>Seleccioná los CVs</span>
            <span className={styles.counter}>
              {selectedIds.length}/{MAX_BATCH_SIZE}
            </span>
          </div>

          <div className={styles.cvList} role="group" aria-label="Biblioteca de CVs">
            {cvItems.map((cv) => {
              const checked = selectedIds.includes(cv.id);
              const disabled =
                batchMutation.isPending || (!checked && selectedIds.length >= MAX_BATCH_SIZE);
              return (
                <label
                  key={cv.id}
                  className={
                    disabled ? `${styles.cvRow} ${styles.cvRowDisabled}` : styles.cvRow
                  }
                >
                  <input
                    type="checkbox"
                    className={styles.checkbox}
                    checked={checked}
                    disabled={disabled}
                    onChange={() => toggleCv(cv.id)}
                  />
                  <span className={styles.cvMeta}>
                    <span className={styles.cvTitle}>{cv.label}</span>
                    <span className={styles.cvSub}>
                      {cv.originalFileName} ({cvFormatLabels[cv.sourceFormat]})
                    </span>
                  </span>
                </label>
              );
            })}
          </div>

          {toNumber(cvsQuery.data.totalItems) > cvItems.length && (
            <p className={styles.hint}>
              Mostrando los primeros {cvItems.length} de {toNumber(cvsQuery.data.totalItems)} CVs.
            </p>
          )}

          {selectionError && (
            <p className={styles.fieldError} role="alert">
              {selectionError}
            </p>
          )}

          <label className={styles.checkboxRow}>
            <input
              type="checkbox"
              className={styles.checkboxTop}
              checked={analyzeWithAi}
              onChange={(event) => setAnalyzeWithAi(event.target.checked)}
              disabled={batchMutation.isPending}
            />
            <span>
              Ejecutar evaluación semántica con IA
              <span className={styles.checkboxHint}>
                Si se agota el tiempo del lote, los restantes se guardan con puntaje determinista.
              </span>
            </span>
          </label>

          {batchMutation.isError && !hasOnlyFieldError && (
            <ErrorBanner error={batchMutation.error} />
          )}
        </form>
      )}
    </Dialog>
  );
}