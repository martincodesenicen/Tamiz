import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiRequest, setUnauthorizedHandler } from '../common/api/client';
import { ApiError } from '../common/api/errors';
import {
  clearStoredSession,
  getStoredSession,
  isSessionExpired,
  setStoredSession,
} from '../common/api/storage';
import type {
  AuthResponse,
  LoginRequest,
  RegisterRequest,
  UserProfileResponse,
  UserRole,
} from '../common/api/types';

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

interface AuthContextValue {
  status: AuthStatus;
  user: UserProfileResponse | null;
  sessionError: ApiError | null;
  login: (payload: LoginRequest) => Promise<UserProfileResponse>;
  register: (payload: RegisterRequest) => Promise<UserProfileResponse>;
  logout: () => void;
  refreshProfile: () => Promise<void>;
  retrySession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function getDefaultRouteForRole(role: UserRole): string {
  switch (role) {
    case 'Recruiter':
      return '/vacantes-gestion';
    case 'Candidate':
      return '/analisis';
    case 'Admin':
    default:
      return '/cuenta';
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<UserProfileResponse | null>(null);
  const [sessionError, setSessionError] = useState<ApiError | null>(null);

  const clearSessionState = useCallback(() => {
    clearStoredSession();
    setUser(null);
    setSessionError(null);
    setStatus('unauthenticated');
    queryClient.clear();
  }, [queryClient]);

  const hydrate = useCallback(async () => {
    const stored = getStoredSession();
    if (!stored || isSessionExpired(stored.expiresAt)) {
      clearStoredSession();
      setUser(null);
      setSessionError(null);
      setStatus('unauthenticated');
      return;
    }

    setStatus('loading');
    setSessionError(null);

    try {
      const profile = await apiRequest<UserProfileResponse>('/api/auth/me', {
        suppressUnauthorizedEvent: true,
      });
      setUser(profile);
      setStatus('authenticated');
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        clearSessionState();
        return;
      }
      setSessionError(
        error instanceof ApiError
          ? error
          : new ApiError({
              status: 0,
              title: 'No se pudo verificar la sesión',
              detail: 'Revisá tu conexión e intentá nuevamente.',
              isNetworkError: true,
            })
      );
      setStatus('unauthenticated');
    }
  }, [clearSessionState]);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSessionState();
    });
    return () => setUnauthorizedHandler(null);
  }, [clearSessionState]);

  const applyAuthResponse = useCallback(
    async (response: AuthResponse): Promise<UserProfileResponse> => {
      queryClient.clear();
      setStoredSession(response.accessToken, response.expiresAt);
      setSessionError(null);
      try {
        const profile = await apiRequest<UserProfileResponse>('/api/auth/me', {
          suppressUnauthorizedEvent: true,
        });
        setUser(profile);
        setStatus('authenticated');
        return profile;
      } catch {
        setUser(response.user);
        setStatus('authenticated');
        return response.user;
      }
    },
    [queryClient]
  );

  const login = useCallback(
    async (payload: LoginRequest) => {
      const response = await apiRequest<AuthResponse>('/api/auth/login', {
        method: 'POST',
        body: payload,
        skipAuth: true,
      });
      return applyAuthResponse(response);
    },
    [applyAuthResponse]
  );

  const register = useCallback(
    async (payload: RegisterRequest) => {
      const response = await apiRequest<AuthResponse>('/api/auth/register', {
        method: 'POST',
        body: payload,
        skipAuth: true,
      });
      return applyAuthResponse(response);
    },
    [applyAuthResponse]
  );

  const refreshProfile = useCallback(async () => {
    const profile = await apiRequest<UserProfileResponse>('/api/auth/me');
    setUser(profile);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        status,
        user,
        sessionError,
        login,
        register,
        logout: clearSessionState,
        refreshProfile,
        retrySession: hydrate,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe usarse dentro de AuthProvider.');
  }
  return ctx;
}