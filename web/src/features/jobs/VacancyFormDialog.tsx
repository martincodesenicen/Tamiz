import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, getFieldError } from '../../common/api/errors';
import type { JobDetailResponse, UpdateJobRequest } from '../../common/api/types';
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
import { createVacancy, fetchJobById, updateJob } from './api';
import styles from './VacancyFormDialog.module.css';

export interface VacancyFormDialogProps {
  open: boolean;
  editingJobId: string | null;
  onClose: () => void;
  onSaved?: (job: JobDetailResponse) => void;
}

interface FormErrors {
  title?: string;
  rawDescription?: string;
}

export function VacancyFormDialog({
  open,
  editingJobId,
  onClose,
  onSaved,
}: VacancyFormDialogProps) {
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const isEditing = editingJobId !== null;

  const [title, setTitle] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [publicSlug, setPublicSlug] = useState('');
  const [rawDescription, setRawDescription] = useState('');
  const [mustHaveSkills, setMustHaveSkills] = useState<string[]>([]);
  const [niceToHaveSkills, setNiceToHaveSkills] = useState<string[]>([]);
  const [openImmediately, setOpenImmediately] = useState(false);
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
      setPublicSlug('');
      setRawDescription('');
      setMustHaveSkills([]);
      setNiceToHaveSkills([]);
      setOpenImmediately(false);
      setClientErrors({});
      return;
    }
    if (detailQuery.data) {
      setTitle(detailQuery.data.title);
      setCompanyName(detailQuery.data.companyName ?? '');
      setPublicSlug(detailQuery.data.publicSlug ?? '');
      setRawDescription(detailQuery.data.rawDescription);
      setMustHaveSkills(detailQuery.data.mustHaveSkills);
      setNiceToHaveSkills(detailQuery.data.niceToHaveSkills);
      setClientErrors({});
    }
  }, [open, isEditing, detailQuery.data]);

  const invalidateJobCaches = (saved: JobDetailResponse) => {
    void queryClient.invalidateQueries({ queryKey: ['jobs'] });
    void queryClient.invalidateQueries({ queryKey: ['job', saved.id] });
    void queryClient.invalidateQueries({ queryKey: ['public-jobs'] });
    void queryClient.invalidateQueries({ queryKey: ['public-job'] });
  };

  const createMutation = useMutation({
    mutationFn: createVacancy,
    onSuccess: (saved) => {
      invalidateJobCaches(saved);
      notify('Vacante creada.', 'success');
      onClose();
      onSaved?.(saved);
    },
  });

  const updateMutation = useMutation({
    mutationFn: (params: { id: string; payload: UpdateJobRequest }) =>
      updateJob(params.id, params.payload),
    onSuccess: (saved) => {
      invalidateJobCaches(saved);
      notify('Vacante actualizada.', 'success');
      onClose();
      onSaved?.(saved);
    },
  });

  const isBusy = createMutation.isPending || updateMutation.isPending;
  const activeError = isEditing ? updateMutation.error : createMutation.error;

  const titleError = clientErrors.title ?? getFieldError(activeError, 'title');
  const companyError = getFieldError(activeError, 'companyName');
  const slugError = getFieldError(activeError, 'publicSlug');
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
        getFieldError(activeError, 'publicSlug') ||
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
      errors.title = 'Ingresá el título de la vacante.';
    }
    if (!trimmedDescription) {
      errors.rawDescription = 'Ingresá la descripción del puesto.';
    }

    if (Object.keys(errors).length > 0) {
      setClientErrors(errors);
      return;
    }

    setClientErrors({});
    const basePayload = {
      title: trimmedTitle,
      companyName: companyName.trim() || null,
      rawDescription: trimmedDescription,
      mustHaveSkills,
      niceToHaveSkills,
      publicSlug: publicSlug.trim() || null,
    };

    if (isEditing && editingJobId) {
      updateMutation.mutate({ id: editingJobId, payload: basePayload });
    } else {
      createMutation.mutate({
        ...basePayload,
        openImmediately,
      });
    }
  };

  const formId = 'vacancy-form';

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title={isEditing ? 'Editar vacante' : 'Nueva vacante'}
      description="Definí requisitos y, si querés recibir postulaciones públicas, asigná un slug."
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
            {isEditing ? 'Guardar cambios' : 'Crear vacante'}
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
          <Field id="vacancy-title" label="Título del puesto" required error={titleError}>
            <Input
              id="vacancy-title"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                if (clientErrors.title) {
                  setClientErrors((prev) => ({ ...prev, title: undefined }));
                }
              }}
              placeholder="Ej. Backend Engineer .NET"
              disabled={isBusy}
              aria-invalid={titleError ? true : undefined}
              aria-describedby={titleError ? 'vacancy-title-error' : undefined}
            />
          </Field>

          <div className={styles.row}>
            <Field id="vacancy-company" label="Empresa" hint="Opcional." error={companyError}>
              <Input
                id="vacancy-company"
                value={companyName}
                onChange={(event) => setCompanyName(event.target.value)}
                placeholder="Ej. Empresa SA"
                disabled={isBusy}
                aria-invalid={companyError ? true : undefined}
                aria-describedby={companyError ? 'vacancy-company-error' : undefined}
              />
            </Field>

            <Field
              id="vacancy-slug"
              label="Slug público"
              hint="Opcional. Se publica en /vacantes/tu-slug cuando esté abierta."
              error={slugError}
            >
              <Input
                id="vacancy-slug"
                value={publicSlug}
                onChange={(event) => setPublicSlug(event.target.value)}
                placeholder="Ej. backend-dotnet-2027"
                disabled={isBusy}
                aria-invalid={slugError ? true : undefined}
                aria-describedby={slugError ? 'vacancy-slug-error' : 'vacancy-slug-hint'}
              />
            </Field>
          </div>

          <Field
            id="vacancy-description"
            label="Descripción del aviso"
            required
            error={descriptionError}
          >
            <Textarea
              id="vacancy-description"
              value={rawDescription}
              onChange={(event) => {
                setRawDescription(event.target.value);
                if (clientErrors.rawDescription) {
                  setClientErrors((prev) => ({ ...prev, rawDescription: undefined }));
                }
              }}
              placeholder="Detallá responsabilidades, requisitos y condiciones de la búsqueda."
              className={styles.descriptionArea}
              disabled={isBusy}
              aria-invalid={descriptionError ? true : undefined}
              aria-describedby={descriptionError ? 'vacancy-description-error' : undefined}
            />
          </Field>

          <Field
            id="vacancy-must-have"
            label="Requisitos obligatorios"
            hint="Separá por coma o presioná Enter. Si falta alguno, se aplica tope de puntaje."
            error={mustHaveError}
          >
            <SkillListInput
              id="vacancy-must-have"
              value={mustHaveSkills}
              onChange={setMustHaveSkills}
              placeholder="Ej. C#, PostgreSQL"
              disabled={isBusy}
              invalid={Boolean(mustHaveError)}
            />
          </Field>

          <Field
            id="vacancy-nice-to-have"
            label="Requisitos deseables"
            hint="Opcional."
            error={niceToHaveError}
          >
            <SkillListInput
              id="vacancy-nice-to-have"
              value={niceToHaveSkills}
              onChange={setNiceToHaveSkills}
              placeholder="Ej. Docker, React"
              disabled={isBusy}
              invalid={Boolean(niceToHaveError)}
            />
          </Field>

          {!isEditing && (
            <label className={styles.checkboxRow}>
              <input
                type="checkbox"
                className={styles.checkbox}
                checked={openImmediately}
                onChange={(event) => setOpenImmediately(event.target.checked)}
                disabled={isBusy}
              />
              <span>
                Abrir inmediatamente
                <span className={styles.checkboxHint}>
                  Si se desmarca, la vacante se crea en estado Borrador.
                </span>
              </span>
            </label>
          )}

          {activeError !== null && activeError !== undefined && !hasOnlyFieldErrors && (
            <ErrorBanner error={activeError} />
          )}
        </form>
      )}
    </Dialog>
  );
}