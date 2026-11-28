import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/useAuth';
import { isSupabaseConfigured } from '../../lib/supabase';
import { Button } from '../common/Button';
import { AuthMessage } from './AuthMessage';
import { AuthPageLayout, authInputClass } from './AuthPageLayout';

export function RegisterForm() {
  const { signUp } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSuccess('');
    if (fullName.trim().length < 2) {
      setError('Enter your full name (at least 2 characters).');
      return;
    }
    if (password.length < 8) {
      setError('Your password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const signedIn = await signUp(email.trim(), password, fullName);
      if (signedIn) navigate('/profile', { replace: true });
      else setSuccess('Account created. Check your email to confirm your address, then sign in.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to create your account.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthPageLayout title="Create your account" description="Register as a student to save your learning progress.">
      {!isSupabaseConfigured && (
        <div className="mb-4">
          <AuthMessage kind="error">Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to your environment settings.</AuthMessage>
        </div>
      )}
      <form className="space-y-4" onSubmit={handleSubmit}>
        <label className="block text-sm font-medium text-slate-700">
          Full name
          <input className={authInputClass} autoComplete="name" required minLength={2} value={fullName} onChange={(event) => setFullName(event.target.value)} />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Email
          <input className={authInputClass} type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Password
          <input className={authInputClass} type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Confirm password
          <input className={authInputClass} type="password" autoComplete="new-password" required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
        </label>
        {error && <AuthMessage kind="error">{error}</AuthMessage>}
        {success && <AuthMessage kind="success">{success}</AuthMessage>}
        <Button type="submit" fullWidth disabled={loading || !isSupabaseConfigured}>
          {loading ? 'Creating account…' : 'Create student account'}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-600">
        Already registered? <Link className="font-semibold text-indigo-600 hover:text-indigo-800" to="/login">Sign in</Link>
      </p>
    </AuthPageLayout>
  );
}
