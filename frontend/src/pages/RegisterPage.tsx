import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { AuthShell } from '../components/AuthShell';
import { errorMessage, FieldMessage, FormError } from '../components/FormError';

interface Fields {
  name: string;
  email: string;
  password: string;
}

type FieldErrors = Partial<Record<keyof Fields, string>>;

/** Same rules as the API, checked first so the user gets instant feedback. */
function validate(fields: Fields): FieldErrors {
  const errors: FieldErrors = {};
  if (!fields.name.trim()) errors.name = 'Please enter your name';
  if (!/^\S+@\S+\.\S+$/.test(fields.email.trim())) errors.email = 'Please enter a valid email address';
  if (fields.password.length < 8) errors.password = 'Password must be at least 8 characters';
  return errors;
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [fields, setFields] = useState<Fields>({ name: '', email: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const update = (field: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setFields((current) => ({ ...current, [field]: e.target.value }));

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const errors = validate(fields);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      await register(fields.name.trim(), fields.email.trim(), fields.password);
      navigate('/', { replace: true });
    } catch (caught) {
      if (caught instanceof ApiError && caught.details) {
        setFieldErrors(
          Object.fromEntries(caught.details.map((detail) => [detail.field, detail.message])) as FieldErrors,
        );
      }
      setError(errorMessage(caught));
      setSubmitting(false);
    }
  }

  return (
    <AuthShell title="Create your account" subtitle="It takes less than a minute.">
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <FormError message={error} />
        <div>
          <label htmlFor="name" className="label">
            Full name
          </label>
          <input
            id="name"
            autoComplete="name"
            className="input"
            placeholder="Asha Patel"
            value={fields.name}
            onChange={update('name')}
            aria-invalid={Boolean(fieldErrors.name)}
            aria-describedby="name-error"
          />
          <FieldMessage id="name-error" message={fieldErrors.name} />
        </div>
        <div>
          <label htmlFor="email" className="label">
            Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            className="input"
            placeholder="you@example.com"
            value={fields.email}
            onChange={update('email')}
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby="email-error"
          />
          <FieldMessage id="email-error" message={fieldErrors.email} />
        </div>
        <div>
          <label htmlFor="password" className="label">
            Password
          </label>
          <input
            id="password"
            type="password"
            autoComplete="new-password"
            className="input"
            placeholder="At least 8 characters"
            value={fields.password}
            onChange={update('password')}
            aria-invalid={Boolean(fieldErrors.password)}
            aria-describedby="password-error"
          />
          <FieldMessage id="password-error" message={fieldErrors.password} />
        </div>
        <button type="submit" className="btn-primary w-full py-3" disabled={submitting}>
          {submitting ? 'Creating account...' : 'Create account'}
        </button>
        <p className="text-center text-sm text-slate-500">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-indigo-600 hover:text-indigo-500">
            Log in
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
