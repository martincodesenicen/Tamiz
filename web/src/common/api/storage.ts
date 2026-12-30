const TOKEN_KEY = 'tamiz.auth.token';
const EXPIRES_KEY = 'tamiz.auth.expiresAt';
const THEME_KEY = 'tamiz.theme';

export type ThemePreference = 'light' | 'dark' | 'system';

export interface StoredSession {
  accessToken: string;
  expiresAt: string | null;
}

export function getStoredSession(): StoredSession | null {
  try {
    const accessToken = localStorage.getItem(TOKEN_KEY);
    if (!accessToken) {
      return null;
    }
    const expiresAt = localStorage.getItem(EXPIRES_KEY);
    return { accessToken, expiresAt };
  } catch {
    return null;
  }
}

export function isSessionExpired(expiresAt: string | null): boolean {
  if (!expiresAt) {
    return false;
  }
  const timestamp = Date.parse(expiresAt);
  if (!Number.isFinite(timestamp)) {
    return false;
  }
  return timestamp <= Date.now();
}

export function setStoredSession(accessToken: string, expiresAt: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, accessToken);
    localStorage.setItem(EXPIRES_KEY, expiresAt);
  } catch {
    // Almacenamiento restringido por el navegador.
  }
}

export function clearStoredSession(): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(EXPIRES_KEY);
  } catch {
    // Almacenamiento restringido por el navegador.
  }
}

export function getStoredTheme(): ThemePreference {
  try {
    const value = localStorage.getItem(THEME_KEY);
    if (value === 'light' || value === 'dark' || value === 'system') {
      return value;
    }
  } catch {
    // Ignorar errores de acceso a almacenamiento.
  }
  return 'system';
}

export function setStoredTheme(preference: ThemePreference): void {
  try {
    localStorage.setItem(THEME_KEY, preference);
  } catch {
    // Ignorar errores de acceso a almacenamiento.
  }
}