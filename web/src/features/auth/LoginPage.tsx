import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { getDefaultRouteForRole, useAuth } from '../../app/AuthProvider';
import { ApiError, getFieldError } from '../../common/api/errors';
import { Button, ErrorBanner, Field, Input, Surface } from '../../common/components';
import { getSafeNextPath } from '../../common/lib/navigation';
import styles from './AuthLayout.module.css';

interface LoginFieldErrors {
  email?: string;
  password?: string;
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [clientErrors, setClientErrors] = useState<LoginFieldErrors>({});
  const [submitError, setSubmitError] = useState<unknown>(null);

  const nextPath = getSafeNextPath(searchParams.get('next'));

  const emailError = clientErrors.email ?? getFieldError(submitError, 'email');
  const passwordError = clientErrors.password ?? getFieldError(submitError, 'password');

  const hasOnlyFieldErrors =
    submitError instanceof ApiError &&
    submitError.status === 400 &&
    (Boolean(getFieldError(submitError, 'email')) ||
      Boolean(getFieldError(submitError, 'password')));

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const errors: LoginFieldErrors = {};
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      errors.email = 'Ingresá tu correo electrónico.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errors.email = 'El formato del correo no es válido.';
    }

    if (!password) {
      errors.password = 'Ingresá tu contraseña.';
    }

    if (Object.keys(errors).length > 0) {
      setClientErrors(errors);
      setSubmitError(null);
      return;
    }

    setClientErrors({});
    setSubmitError(null);
    setSubmitting(true);

    try {
      const profile = await login({ email: trimmedEmail, password });
      navigate(nextPath ?? getDefaultRouteForRole(profile.role), { replace: true });
    } catch (error) {
      setSubmitError(error);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className={styles.wrapper}>
      <header className={styles.header}>
        <h1 className={styles.title}>Iniciar sesión</h1>
        <p className={styles.description}>
          Ingresá con tu cuenta para acceder a tu espacio en Tamiz.
        </p>
      </header>

      <Surface padding="lg">
        <form className={styles.form} onSubmit={(e) => void handleSubmit(e)} noValidate>
          <Field id="login-email" label="Correo electrónico" required error={emailError}>
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                if (clientErrors.email) {
                  setClientErrors((prev) => ({ ...prev, email: undefined }));
                }
              }}
              placeholder="nombre@dominio.com"
              disabled={submitting}
              aria-invalid={emailError ? true : undefined}
              aria-describedby={emailError ? 'login-email-error' : undefined}
            />
          </Field>

          <Field id="login-password" label="Contraseña" required error={passwordError}>
            <div className={styles.passwordRow}>
              <Input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (clientErrors.password) {
                    setClientErrors((prev) => ({ ...prev, password: undefined }));
                  }
                }}
                disabled={submitting}
                className={styles.passwordInput}
                aria-invalid={passwordError ? true : undefined}
                aria-describedby={passwordError ? 'login-password-error' : undefined}
              />
              <button
                type="button"
                className={styles.togglePassword}
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                aria-pressed={showPassword}
                disabled={submitting}
              >
                {showPassword ? 'Ocultar' : 'Mostrar'}
              </button>
            </div>
          </Field>

          {submitError !== null && !hasOnlyFieldErrors && (
            <ErrorBanner error={submitError} />
          )}

          <Button type="submit" variant="primary" fullWidth loading={submitting}>
            Ingresar
          </Button>
        </form>
      </Surface>

      <p className={styles.footerNote}>
        ¿No tenés cuenta?{' '}
        <Link to={nextPath ? `/registro?next=${encodeURIComponent(nextPath)}` : '/registro'}>
          Crear cuenta
        </Link>
      </p>
    </section>
  );
}