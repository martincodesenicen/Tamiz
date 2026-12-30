import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { getDefaultRouteForRole, useAuth } from '../../app/AuthProvider';
import { ApiError, getFieldError } from '../../common/api/errors';
import { Button, ErrorBanner, Field, Input, Surface } from '../../common/components';
import { getSafeNextPath } from '../../common/lib/navigation';
import authStyles from './AuthLayout.module.css';
import styles from './RegisterPage.module.css';

type SelectableRole = 'Candidate' | 'Recruiter';

interface RegisterFieldErrors {
  fullName?: string;
  email?: string;
  password?: string;
  role?: string;
}

const roleChoices: { value: SelectableRole; label: string; description: string }[] = [
  {
    value: 'Candidate',
    label: 'Candidato',
    description: 'Cargá CVs, evaluá tu encaje contra avisos y postulate a vacantes abiertas.',
  },
  {
    value: 'Recruiter',
    label: 'Recruiter',
    description: 'Publicá vacantes, cargá postulaciones y revisá el ranking con notas internas.',
  },
];

function parseInitialRole(raw: string | null): SelectableRole {
  return raw === 'Recruiter' ? 'Recruiter' : 'Candidate';
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<SelectableRole>(() =>
    parseInitialRole(searchParams.get('role'))
  );
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [clientErrors, setClientErrors] = useState<RegisterFieldErrors>({});
  const [submitError, setSubmitError] = useState<unknown>(null);

  const nextPath = getSafeNextPath(searchParams.get('next'));

  const fullNameError = clientErrors.fullName ?? getFieldError(submitError, 'fullName');
  const emailError = clientErrors.email ?? getFieldError(submitError, 'email');
  const passwordError = clientErrors.password ?? getFieldError(submitError, 'password');
  const roleError = clientErrors.role ?? getFieldError(submitError, 'role');

  const hasOnlyFieldErrors =
    submitError instanceof ApiError &&
    submitError.status === 400 &&
    Boolean(
      getFieldError(submitError, 'fullName') ||
        getFieldError(submitError, 'email') ||
        getFieldError(submitError, 'password') ||
        getFieldError(submitError, 'role')
    );

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const errors: RegisterFieldErrors = {};
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      errors.fullName = 'Ingresá tu nombre completo.';
    }

    if (!trimmedEmail) {
      errors.email = 'Ingresá tu correo electrónico.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errors.email = 'El formato del correo no es válido.';
    }

    if (!password) {
      errors.password = 'Definí una contraseña.';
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
      const profile = await register({
        fullName: trimmedName,
        email: trimmedEmail,
        password,
        role,
      });
      navigate(nextPath ?? getDefaultRouteForRole(profile.role), { replace: true });
    } catch (error) {
      setSubmitError(error);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className={authStyles.wrapper}>
      <header className={authStyles.header}>
        <h1 className={authStyles.title}>Crear cuenta</h1>
        <p className={authStyles.description}>
          Elegí el tipo de perfil con el que vas a operar en Tamiz.
        </p>
      </header>

      <Surface padding="lg">
        <form className={authStyles.form} onSubmit={(e) => void handleSubmit(e)} noValidate>
          <fieldset className={styles.fieldset} disabled={submitting}>
            <legend className={styles.legend}>Perfil de cuenta</legend>
            <div className={styles.roleOptions}>
              {roleChoices.map((choice) => {
                const selected = role === choice.value;
                return (
                  <label
                    key={choice.value}
                    className={
                      selected
                        ? `${styles.roleOption} ${styles.roleOptionSelected}`
                        : styles.roleOption
                    }
                  >
                    <input
                      type="radio"
                      name="role"
                      value={choice.value}
                      checked={selected}
                      onChange={() => setRole(choice.value)}
                      className={styles.radio}
                    />
                    <span className={styles.roleContent}>
                      <span className={styles.roleName}>{choice.label}</span>
                      <span className={styles.roleDescription}>{choice.description}</span>
                    </span>
                  </label>
                );
              })}
            </div>
            {roleError && (
              <p className={styles.fieldError} role="alert">
                {roleError}
              </p>
            )}
          </fieldset>

          <Field id="register-name" label="Nombre completo" required error={fullNameError}>
            <Input
              id="register-name"
              type="text"
              autoComplete="name"
              value={fullName}
              onChange={(event) => {
                setFullName(event.target.value);
                if (clientErrors.fullName) {
                  setClientErrors((prev) => ({ ...prev, fullName: undefined }));
                }
              }}
              placeholder="Ej. Ana Gómez"
              disabled={submitting}
              aria-invalid={fullNameError ? true : undefined}
              aria-describedby={fullNameError ? 'register-name-error' : undefined}
            />
          </Field>

          <Field id="register-email" label="Correo electrónico" required error={emailError}>
            <Input
              id="register-email"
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
              aria-describedby={emailError ? 'register-email-error' : undefined}
            />
          </Field>

          <Field id="register-password" label="Contraseña" required error={passwordError}>
            <div className={authStyles.passwordRow}>
              <Input
                id="register-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (clientErrors.password) {
                    setClientErrors((prev) => ({ ...prev, password: undefined }));
                  }
                }}
                disabled={submitting}
                className={authStyles.passwordInput}
                aria-invalid={passwordError ? true : undefined}
                aria-describedby={passwordError ? 'register-password-error' : undefined}
              />
              <button
                type="button"
                className={authStyles.togglePassword}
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
            Registrar cuenta
          </Button>
        </form>
      </Surface>

      <p className={authStyles.footerNote}>
        ¿Ya tenés cuenta?{' '}
        <Link to={nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : '/login'}>
          Ingresar
        </Link>
      </p>
    </section>
  );
}