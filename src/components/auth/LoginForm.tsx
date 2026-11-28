import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/useAuth';
import { isSupabaseConfigured } from '../../lib/supabase';
import { Button } from '../common/Button';
import { AuthMessage } from './AuthMessage';
import { AuthPageLayout, authInputClass } from './AuthPageLayout';

export function LoginForm() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname ?? '/profile';

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Enter your email address and password.');
      return;
    }

    setLoading(true);
    try {
      await signIn(email.trim(), password);
      navigate(from, { replace: true });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthPageLayout title="Welcome back" description="Sign in to continue your DataPrep learning journey.">
      {!isSupabaseConfigured && (
        <div className="mb-4">
          <AuthMessage kind="error">
            Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to your environment settings.
          </AuthMessage>
        </div>
      )}
      <form className="space-y-4" onSubmit={handleSubmit}>
        <label className="block text-sm font-medium text-slate-700">
          Email
          <input className={authInputClass} type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Password
          <input className={authInputClass} type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
        </label>
        {error && <AuthMessage kind="error">{error}</AuthMessage>}
        <div className="text-right">
          <Link className="text-sm font-medium text-indigo-600 hover:text-indigo-800" to="/forgot-password">Forgot password?</Link>
        </div>
        <Button type="submit" fullWidth disabled={loading || !isSupabaseConfigured}>
          {loading ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-600">
        New to DataPrep? <Link className="font-semibold text-indigo-600 hover:text-indigo-800" to="/register">Create an account</Link>
      </p>
    </AuthPageLayout>
  );
}
