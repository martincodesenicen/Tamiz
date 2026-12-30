import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, getFieldError } from '../../common/api/errors';
import type { JobDetailResponse } from '../../common/api/types';
import {
  Button,
  Dialog,
  ErrorBanner,
  Field,
  Input,
  Skeleton,
  SkillListInput,
  Textarea,
  useToast,
} from '../../common/components';
import { createAdHocJob, fetchJobById, updateJob } from './api';
import styles from './AdHocJobFormDialog.module.css';

export interface AdHocJobFormDialogProps {
  open: boolean;
  editingJobId: string | null;
  onClose: () => void;
  onSaved?: (job: JobDetailResponse) => void;
}

interface FormErrors {
  title?: string;
  rawDescription?: string;
}

export function AdHocJobFormDialog({
  open,
  editingJobId,
  onClose,
  onSaved,
}: AdHocJobFormDialogProps) {
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const isEditing = editingJobId !== null;

  const [title, setTitle] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [rawDescription, setRawDescription] = useState('');
  const [mustHaveSkills, setMustHaveSkills] = useState<string[]>([]);
  const [niceToHaveSkills, setNiceToHaveSkills] = useState<string[]>([]);
  const [clientErrors, setClientErrors] = useState<FormErrors>({});

  const detailQuery = useQuery({
    queryKey: ['job', editingJobId],
    queryFn: ({ signal }) => fetchJobById(editingJobId!, signal),
    enabled: open && isEditing,
  });

  useEffect(() => {
    if (!open) {
      return;
    }
    if (!isEditing) {
      setTitle('');
      setCompanyName('');
      setRawDescription('');
      setMustHaveSkills([]);
      setNiceToHaveSkills([]);
      setClientErrors({});
      return;
    }
    if (detailQuery.data) {
      setTitle(detailQuery.data.title);
      setCompanyName(detailQuery.data.companyName ?? '');
      setRawDescription(detailQuery.data.rawDescription);
      setMustHaveSkills(detailQuery.data.mustHaveSkills);
      setNiceToHaveSkills(detailQuery.data.niceToHaveSkills);
      setClientErrors({});
    }
  }, [open, isEditing, detailQuery.data]);

  const createMutation = useMutation({
    mutationFn: createAdHocJob,
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ['jobs'] });
      notify('Oferta guardada.', 'success');
      onClose();
      onSaved?.(saved);
    },
  });

  const updateMutation = useMutation({
    mutationFn: (params: {
      id: string;
      payload: {
        title: string;
        companyName: string | null;
        rawDescription: string;
        mustHaveSkills: string[];
        niceToHaveSkills: string[];
      };
    }) => updateJob(params.id, params.payload),
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ['jobs'] });
      void queryClient.invalidateQueries({ queryKey: ['job', saved.id] });
      notify('Oferta actualizada.', 'success');
      onClose();
      onSaved?.(saved);
    },
  });

  const isBusy = createMutation.isPending || updateMutation.isPending;
  const activeError = isEditing ? updateMutation.error : createMutation.error;

  const titleError = clientErrors.title ?? getFieldError(activeError, 'title');
  const companyError = getFieldError(activeError, 'companyName');
  const descriptionError =
    clientErrors.rawDescription ?? getFieldError(activeError, 'rawDescription');
  const mustHaveError = getFieldError(activeError, 'mustHaveSkills');
  const niceToHaveError = getFieldError(activeError, 'niceToHaveSkills');

  const hasOnlyFieldErrors =
    activeError instanceof ApiError &&
    activeError.status === 400 &&
    Boolean(
      getFieldError(activeError, 'title') ||
        getFieldError(activeError, 'companyName') ||
        getFieldError(activeError, 'rawDescription') ||
        getFieldError(activeError, 'mustHaveSkills') ||
        getFieldError(activeError, 'niceToHaveSkills')
    );

  const handleClose = () => {
    if (isBusy) {
      return;
    }
    createMutation.reset();
    updateMutation.reset();
    setClientErrors({});
    onClose();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const errors: FormErrors = {};
    const trimmedTitle = title.trim();
    const trimmedDescription = rawDescription.trim();

    if (!trimmedTitle) {
      errors.title = 'Ingresá el título del puesto.';
    }
    if (!trimmedDescription) {
      errors.rawDescription = 'Pegá la descripción del aviso.';
    }

    if (Object.keys(errors).length > 0) {
      setClientErrors(errors);
      return;
    }

    setClientErrors({});
    const payload = {
      title: trimmedTitle,
      companyName: companyName.trim() || null,
      rawDescription: trimmedDescription,
      mustHaveSkills,
      niceToHaveSkills,
    };

    if (isEditing && editingJobId) {
      updateMutation.mutate({ id: editingJobId, payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const formId = 'adhoc-job-form';

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title={isEditing ? 'Editar oferta privada' : 'Nueva oferta privada'}
      description="Guardá el aviso para evaluar y comparar versiones de tu CV."
      busy={isBusy}
      size="wide"
      footer={
        <div className={styles.footerActions}>
          <Button variant="secondary" onClick={handleClose} disabled={isBusy}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            loading={isBusy}
            disabled={isEditing && detailQuery.isPending}
          >
            {isEditing ? 'Guardar cambios' : 'Crear oferta'}
          </Button>
        </div>
      }
    >
      {isEditing && detailQuery.isPending ? (
        <div className={styles.loadingStack}>
          <Skeleton height="2.5rem" />
          <Skeleton height="2.5rem" />
          <Skeleton height="10rem" />
        </div>
      ) : isEditing && detailQuery.isError ? (
        <ErrorBanner
          error={detailQuery.error}
          onRetry={() => void detailQuery.refetch()}
        />
      ) : (
        <form id={formId} className={styles.form} onSubmit={handleSubmit} noValidate>
          <Field id="offer-title" label="Título del puesto" required error={titleError}>
            <Input
              id="offer-title"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                if (clientErrors.title) {
                  setClientErrors((prev) => ({ ...prev, title: undefined }));
                }
              }}
              placeholder="Ej. Desarrollador Backend .NET"
              disabled={isBusy}
              aria-invalid={titleError ? true : undefined}
              aria-describedby={titleError ? 'offer-title-error' : undefined}
            />
          </Field>

          <Field id="offer-company" label="Empresa" hint="Opcional." error={companyError}>
            <Input
              id="offer-company"
              value={companyName}
              onChange={(event) => setCompanyName(event.target.value)}
              placeholder="Ej. Empresa SA"
              disabled={isBusy}
              aria-invalid={companyError ? true : undefined}
              aria-describedby={companyError ? 'offer-company-error' : undefined}
            />
          </Field>

          <Field
            id="offer-description"
            label="Descripción del aviso"
            required
            error={descriptionError}
          >
            <Textarea
              id="offer-description"
              value={rawDescription}
              onChange={(event) => {
                setRawDescription(event.target.value);
                if (clientErrors.rawDescription) {
                  setClientErrors((prev) => ({ ...prev, rawDescription: undefined }));
                }
              }}
              placeholder="Pegá los requisitos, responsabilidades y tecnologías del aviso."
              className={styles.descriptionArea}
              disabled={isBusy}
              aria-invalid={descriptionError ? true : undefined}
              aria-describedby={descriptionError ? 'offer-description-error' : undefined}
            />
          </Field>

          <Field
            id="offer-must-have"
            label="Requisitos obligatorios"
            hint="Separá por coma o presioná Enter. Si falta alguno, se aplica tope de puntaje."
            error={mustHaveError}
          >
            <SkillListInput
              id="offer-must-have"
              value={mustHaveSkills}
              onChange={setMustHaveSkills}
              placeholder="Ej. C#, PostgreSQL"
              disabled={isBusy}
              invalid={Boolean(mustHaveError)}
            />
          </Field>

          <Field
            id="offer-nice-to-have"
            label="Requisitos deseables"
            hint="Opcional."
            error={niceToHaveError}
          >
            <SkillListInput
              id="offer-nice-to-have"
              value={niceToHaveSkills}
              onChange={setNiceToHaveSkills}
              placeholder="Ej. Docker, React"
              disabled={isBusy}
              invalid={Boolean(niceToHaveError)}
            />
          </Field>

          {activeError !== null && activeError !== undefined && !hasOnlyFieldErrors && (
            <ErrorBanner error={activeError} />
          )}
        </form>
      )}
    </Dialog>
  );
}