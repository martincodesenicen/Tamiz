import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Upload } from 'lucide-react';
import { ApiError, getFieldError } from '../../common/api/errors';
import type { CvDetailResponse } from '../../common/api/types';
import {
  Button,
  Dialog,
  ErrorBanner,
  Field,
  Input,
  Textarea,
  useToast,
} from '../../common/components';
import { formatBytes } from '../../common/lib/format';
import { ALLOWED_CV_EXTENSIONS, MAX_CV_UPLOAD_BYTES } from '../../common/lib/pipelineRules';
import { createPlainTextCv, uploadCv } from './api';
import styles from './CvUploadDialog.module.css';

type UploadMode = 'file' | 'text';

export interface CvUploadDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (cv: CvDetailResponse) => void;
}

function hasAllowedExtension(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  return ALLOWED_CV_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export function CvUploadDialog({ open, onClose, onCreated }: CvUploadDialogProps) {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<UploadMode>('file');
  const [label, setLabel] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [plainText, setPlainText] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [localLabelError, setLocalLabelError] = useState<string | null>(null);

  const resetForm = () => {
    setLabel('');
    setSelectedFile(null);
    setPlainText('');
    setLocalError(null);
    setLocalLabelError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const uploadMutation = useMutation({
    mutationFn: uploadCv,
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ['cvs'] });
      void queryClient.invalidateQueries({ queryKey: ['candidate-cvs-picker'] });
      notify(
        created.isDuplicateForOwner
          ? 'CV registrado. Se detectó contenido idéntico a un documento existente.'
          : 'CV cargado correctamente.',
        'success'
      );
      resetForm();
      onClose();
      onCreated?.(created);
    },
  });

  const textMutation = useMutation({
    mutationFn: createPlainTextCv,
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ['cvs'] });
      void queryClient.invalidateQueries({ queryKey: ['candidate-cvs-picker'] });
      notify(
        created.isDuplicateForOwner
          ? 'CV guardado. Se detectó contenido idéntico a un documento existente.'
          : 'CV de texto guardado.',
        'success'
      );
      resetForm();
      onClose();
      onCreated?.(created);
    },
  });

  const isBusy = uploadMutation.isPending || textMutation.isPending;
  const activeError = mode === 'file' ? uploadMutation.error : textMutation.error;

  const serverLabelError = getFieldError(activeError, 'label');
  const serverFileError = getFieldError(activeError, 'file');
  const serverTextError = getFieldError(activeError, 'text');

  const labelError = localLabelError ?? serverLabelError;
  const bodyError =
    localError ?? (mode === 'file' ? serverFileError : serverTextError);

  const hasOnlyFieldErrors =
    activeError instanceof ApiError &&
    activeError.status === 400 &&
    Boolean(serverLabelError || serverFileError || serverTextError);

  const handleClose = () => {
    if (isBusy) {
      return;
    }
    uploadMutation.reset();
    textMutation.reset();
    resetForm();
    onClose();
  };

  const handleModeChange = (nextMode: UploadMode) => {
    if (isBusy || nextMode === mode) {
      return;
    }
    setMode(nextMode);
    setLocalError(null);
    setLocalLabelError(null);
    uploadMutation.reset();
    textMutation.reset();
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    setLocalError(null);
    if (uploadMutation.isError) {
      uploadMutation.reset();
    }

    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (!hasAllowedExtension(file.name)) {
      setSelectedFile(null);
      setLocalError('Formato no admitido. Usá un archivo .pdf, .docx o .txt.');
      return;
    }

    if (file.size > MAX_CV_UPLOAD_BYTES) {
      setSelectedFile(null);
      setLocalError(
        `El archivo supera el límite de ${formatBytes(MAX_CV_UPLOAD_BYTES)}.`
      );
      return;
    }

    setSelectedFile(file);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLocalError(null);
    setLocalLabelError(null);

    if (mode === 'file') {
      if (!selectedFile) {
        setLocalError('Seleccioná un archivo .pdf, .docx o .txt.');
        return;
      }
      uploadMutation.mutate({
        file: selectedFile,
        label: label.trim() || undefined,
      });
      return;
    }

    const trimmedLabel = label.trim();
    const trimmedText = plainText.trim();
    let hasError = false;

    if (!trimmedLabel) {
      setLocalLabelError('Ingresá una etiqueta para identificar este CV.');
      hasError = true;
    }
    if (!trimmedText) {
      setLocalError('Pegá el texto del CV.');
      hasError = true;
    }
    if (hasError) {
      return;
    }

    textMutation.mutate({ label: trimmedLabel, text: trimmedText });
  };

  const formId = 'cv-upload-form';

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title="Agregar CV"
      description="Subí un documento o pegá el contenido en texto plano para extraerlo y revisarlo."
      busy={isBusy}
      size="wide"
      footer={
        <div className={styles.footerActions}>
          <Button variant="secondary" onClick={handleClose} disabled={isBusy}>
            Cancelar
          </Button>
          <Button type="submit" form={formId} variant="primary" loading={isBusy}>
            {mode === 'file' ? 'Subir archivo' : 'Guardar texto'}
          </Button>
        </div>
      }
    >
      <div className={styles.tabs} role="tablist" aria-label="Origen del CV">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'file'}
          className={mode === 'file' ? `${styles.tab} ${styles.tabActive}` : styles.tab}
          onClick={() => handleModeChange('file')}
          disabled={isBusy}
        >
          Subir archivo
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'text'}
          className={mode === 'text' ? `${styles.tab} ${styles.tabActive}` : styles.tab}
          onClick={() => handleModeChange('text')}
          disabled={isBusy}
        >
          Pegar texto
        </button>
      </div>

      <form id={formId} className={styles.form} onSubmit={handleSubmit} noValidate>
        <Field
          id="cv-label-input"
          label="Etiqueta"
          required={mode === 'text'}
          hint={
            mode === 'file'
              ? 'Opcional para distinguir versiones (por ejemplo, Backend .NET v2).'
              : 'Nombre corto para identificar esta versión en análisis y postulaciones.'
          }
          error={labelError}
        >
          <Input
            id="cv-label-input"
            value={label}
            onChange={(event) => {
              setLabel(event.target.value);
              if (localLabelError) {
                setLocalLabelError(null);
              }
            }}
            placeholder="Ej. Backend .NET 2026"
            disabled={isBusy}
            aria-invalid={labelError ? true : undefined}
            aria-describedby={labelError ? 'cv-label-input-error' : 'cv-label-input-hint'}
          />
        </Field>

        {mode === 'file' ? (
          <Field
            id="cv-file-input"
            label="Archivo"
            required
            hint={`Formatos aceptados: PDF, DOCX o TXT. Máximo ${formatBytes(MAX_CV_UPLOAD_BYTES)}.`}
            error={bodyError}
          >
            <div className={styles.fileDrop}>
              <div className={styles.fileHeader}>
                <Upload className={styles.fileIcon} aria-hidden="true" />
                <span>
                  {selectedFile ? selectedFile.name : 'Elegí un archivo desde tu dispositivo'}
                </span>
              </div>
              <input
                ref={fileInputRef}
                id="cv-file-input"
                type="file"
                accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                onChange={handleFileChange}
                className={styles.fileInput}
                disabled={isBusy}
                aria-invalid={bodyError ? true : undefined}
                aria-describedby={bodyError ? 'cv-file-input-error' : 'cv-file-input-hint'}
              />
              {selectedFile && (
                <span className={styles.fileMeta}>{formatBytes(selectedFile.size)}</span>
              )}
            </div>
          </Field>
        ) : (
          <Field
            id="cv-text-input"
            label="Contenido del CV"
            required
            error={bodyError}
          >
            <Textarea
              id="cv-text-input"
              value={plainText}
              onChange={(event) => {
                setPlainText(event.target.value);
                if (localError) {
                  setLocalError(null);
                }
              }}
              placeholder="Pegá aquí las secciones del CV (experiencia, habilidades, formación)."
              className={styles.textAreaTall}
              disabled={isBusy}
              aria-invalid={bodyError ? true : undefined}
              aria-describedby={bodyError ? 'cv-text-input-error' : undefined}
            />
          </Field>
        )}

        {activeError !== null && activeError !== undefined && !hasOnlyFieldErrors && (
          <ErrorBanner error={activeError} />
        )}
      </form>
    </Dialog>
  );
}