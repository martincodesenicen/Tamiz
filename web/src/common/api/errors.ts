import type { HttpValidationProblemDetails } from './types';

export class ApiError extends Error {
  readonly status: number;
  readonly title: string;
  readonly detail: string | null;
  readonly fieldErrors: Record<string, string[]>;
  readonly isNetworkError: boolean;

  constructor(params: {
    status: number;
    title: string;
    detail?: string | null;
    fieldErrors?: Record<string, string[]>;
    isNetworkError?: boolean;
  }) {
    super(params.detail || params.title);
    this.name = 'ApiError';
    this.status = params.status;
    this.title = params.title;
    this.detail = params.detail ?? null;
    this.fieldErrors = params.fieldErrors ?? {};
    this.isNetworkError = params.isNetworkError ?? false;
  }
}

function defaultMessageForStatus(status: number): { title: string; detail: string } {
  switch (status) {
    case 400:
      return {
        title: 'Datos inválidos',
        detail: 'Revisá los campos señalados e intentá nuevamente.',
      };
    case 401:
      return {
        title: 'Sesión requerida',
        detail: 'Tu sesión expiró o las credenciales no son válidas.',
      };
    case 403:
      return {
        title: 'Acceso denegado',
        detail: 'Tu rol no tiene permisos para realizar esta operación.',
      };
    case 404:
      return {
        title: 'Recurso no encontrado',
        detail: 'No encontramos el elemento solicitado o no tenés acceso.',
      };
    case 409:
      return {
        title: 'Conflicto con el estado actual',
        detail: 'La operación no puede completarse por el estado vigente del recurso.',
      };
    case 422:
      return {
        title: 'No se pudo procesar el contenido',
        detail: 'El archivo o texto enviado no cumple con el formato esperado.',
      };
    default:
      if (status >= 500) {
        return {
          title: 'Error del servidor',
          detail: 'Ocurrió un fallo inesperado. Intentá nuevamente en unos instantes.',
        };
      }
      return {
        title: 'Error de solicitud',
        detail: 'No se pudo completar la operación.',
      };
  }
}

export function normalizeFieldErrors(
  rawErrors?: Record<string, string[]>
): Record<string, string[]> {
  if (!rawErrors || typeof rawErrors !== 'object') {
    return {};
  }

  const normalized: Record<string, string[]> = {};
  for (const [key, messages] of Object.entries(rawErrors)) {
    if (!Array.isArray(messages) || messages.length === 0) {
      continue;
    }
    const cleanKey = key.trim().toLowerCase();
    normalized[cleanKey] = messages.filter((m): m is string => typeof m === 'string' && m.length > 0);
  }
  return normalized;
}

export function normalizeHttpError(status: number, body: unknown): ApiError {
  const fallback = defaultMessageForStatus(status);
  const problem =
    body && typeof body === 'object' ? (body as HttpValidationProblemDetails) : undefined;

  return new ApiError({
    status,
    title: typeof problem?.title === 'string' && problem.title.trim() ? problem.title : fallback.title,
    detail:
      typeof problem?.detail === 'string' && problem.detail.trim()
        ? problem.detail
        : fallback.detail,
    fieldErrors: normalizeFieldErrors(problem?.errors),
  });
}

export function normalizeNetworkError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }
  return new ApiError({
    status: 0,
    title: 'Sin conexión con el servidor',
    detail: 'Verificá tu conexión o que la API esté levantada e intentá nuevamente.',
    isNetworkError: true,
  });
}

export function getFieldError(error: unknown, fieldName: string): string | undefined {
  if (!(error instanceof ApiError)) {
    return undefined;
  }
  const key = fieldName.trim().toLowerCase();
  const list = error.fieldErrors[key];
  return list && list.length > 0 ? list[0] : undefined;
}