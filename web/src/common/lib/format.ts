import { toNullableNumber } from '../api/numeric';
import type {
  AnalysisAudience,
  AnalysisStatus,
  ApiNumber,
  ApplicationStatus,
  CvSourceFormat,
  JobPostingKind,
  JobPostingStatus,
  UserRole,
} from '../api/types';

const dateTimeFormatter = new Intl.DateTimeFormat('es-AR', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

const dateFormatter = new Intl.DateTimeFormat('es-AR', {
  dateStyle: 'medium',
});

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) {
    return '-';
  }
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) {
    return '-';
  }
  return dateTimeFormatter.format(new Date(parsed));
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) {
    return '-';
  }
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) {
    return '-';
  }
  return dateFormatter.format(new Date(parsed));
}

export function formatBytes(bytes: ApiNumber | null | undefined): string {
  const num = toNullableNumber(bytes);
  if (num === null || num < 0) {
    return '-';
  }
  if (num < 1024) {
    return `${Math.round(num)} B`;
  }
  if (num < 1024 * 1024) {
    return `${(num / 1024).toFixed(1)} KB`;
  }
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatScore(value: ApiNumber | null | undefined): string {
  const num = toNullableNumber(value);
  if (num === null) {
    return '-';
  }
  return Number.isInteger(num) ? String(num) : num.toFixed(1);
}

export function formatDelta(value: ApiNumber | null | undefined): string {
  const num = toNullableNumber(value);
  if (num === null) {
    return '-';
  }
  const abs = Number.isInteger(num) ? String(Math.abs(num)) : Math.abs(num).toFixed(1);
  if (num > 0) {
    return `+${abs}`;
  }
  if (num < 0) {
    return `-${abs}`;
  }
  return '0';
}

export function shortHash(hash: string | null | undefined, length = 10): string {
  if (!hash) {
    return '-';
  }
  return hash.length <= length ? hash : hash.slice(0, length);
}

export const roleLabels: Record<UserRole, string> = {
  Candidate: 'Candidato',
  Recruiter: 'Recruiter',
  Admin: 'Administrador',
};

export const cvFormatLabels: Record<CvSourceFormat, string> = {
  Pdf: 'PDF',
  Docx: 'DOCX',
  PlainText: 'Texto plano',
};

export const jobKindLabels: Record<JobPostingKind, string> = {
  RecruiterVacancy: 'Vacante',
  CandidateAdHoc: 'Oferta privada',
};

export const jobStatusLabels: Record<JobPostingStatus, string> = {
  Draft: 'Borrador',
  Open: 'Abierta',
  Closed: 'Cerrada',
};

export const analysisAudienceLabels: Record<AnalysisAudience, string> = {
  Candidate: 'Candidato',
  Recruiter: 'Recruiter',
};

export const analysisStatusLabels: Record<AnalysisStatus, string> = {
  Completed: 'Completado',
  PendingSemantic: 'Pendiente de IA',
  SemanticFailed: 'Fallo de IA',
};

export const applicationStatusLabels: Record<ApplicationStatus, string> = {
  New: 'Nueva',
  Shortlisted: 'Preseleccionada',
  Interview: 'Entrevista',
  Rejected: 'Descartada',
  Hired: 'Contratada',
};

export const failureReasonLabels: Record<string, string> = {
  AI_DISABLED: 'La evaluación semántica está desactivada en el servidor.',
  AI_NOT_CONFIGURED: 'Falta configurar la clave o el modelo del proveedor de IA.',
  AI_TIMEOUT: 'El proveedor de IA superó el tiempo límite de espera.',
  AI_RATE_LIMITED: 'Se alcanzó el límite de solicitudes del proveedor de IA.',
  AI_PROVIDER_ERROR: 'No se pudo obtener respuesta del proveedor de IA.',
  AI_INVALID_RESPONSE: 'La respuesta del modelo no tuvo formato JSON válido.',
  AI_SCHEMA_INVALID: 'La respuesta del modelo no cumplió el esquema esperado.',
  AI_BLOCKED_OR_TRUNCATED: 'La respuesta del modelo fue bloqueada o truncada.',
  AWAITING_RECRUITER_REVIEW: 'Postulación recibida con puntaje determinista pendiente de revisión con IA.',
  BATCH_TIME_BUDGET_EXCEEDED: 'Guardado con puntaje determinista al agotarse el tiempo asignado al lote.',
};