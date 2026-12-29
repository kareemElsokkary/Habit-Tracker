import { validateLogin, validateRegistration } from '@move/shared';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { Field, FormError } from '../components/ui.jsx';

function AuthForm({ mode }) {
  const auth = useAuth();
  const isRegister = mode === 'register';
  const [values, setValues] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const update = (key) => (event) => setValues((v) => ({ ...v, [key]: event.target.value }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError(null);
    const check = (isRegister ? validateRegistration : validateLogin)(values);
    if (check.errors) {
      setErrors(check.errors);
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      await (isRegister ? auth.register(values) : auth.login(values));
    } catch (error) {
      setErrors(error.fields || {});
      setFormError(Object.keys(error.fields || {}).length ? null : error.message);
      setSubmitting(false);
    }
  };

  return (
    <form className="stack" onSubmit={handleSubmit} noValidate>
      <h1 className="auth__title">{isRegister ? 'Create your account' : 'Sign in'}</h1>
      <p className="muted">
        {isRegister
          ? 'Your habits and reflections are private to you.'
          : 'Welcome back. Pick up where you left off.'}
      </p>
      <FormError error={formError} />
      <Field label="Email" error={errors.email}>
        {(props) => (
          <input
            {...props}
            type="email"
            autoComplete="email"
            value={values.email}
            onChange={update('email')}
          />
        )}
      </Field>
      <Field
        label="Password"
        error={errors.password}
        hint={isRegister ? 'At least 8 characters.' : undefined}
      >
        {(props) => (
          <input
            {...props}
            type="password"
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            value={values.password}
            onChange={update('password')}
          />
        )}
      </Field>
      <button type="submit" className="button button--primary button--wide" disabled={submitting}>
        {submitting
          ? isRegister
            ? 'Creating account…'
            : 'Signing in…'
          : isRegister
            ? 'Create account'
            : 'Sign in'}
      </button>
      <p className="auth__switch">
        {isRegister ? (
          <>
            Already have an account? <Link to="/login">Sign in</Link>
          </>
        ) : (
          <>
            New to move? <Link to="/register">Create an account</Link>
          </>
        )}
      </p>
    </form>
  );
}

export const LoginPage = () => <AuthForm mode="login" />;
export const RegisterPage = () => <AuthForm mode="register" />;
