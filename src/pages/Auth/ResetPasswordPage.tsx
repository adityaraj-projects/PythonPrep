import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/useAuth';
import { isSupabaseConfigured } from '../../lib/supabase';
import { Button } from '../../components/common/Button';
import { AuthMessage } from '../../components/auth/AuthMessage';
import { AuthPageLayout, authInputClass } from '../../components/auth/AuthPageLayout';

export function ResetPasswordPage() {
  const { user, loading: authLoading, updatePassword } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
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
      await updatePassword(password);
      navigate('/profile', { replace: true });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update your password.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthPageLayout title="Choose a new password" description="Use at least 8 characters for your new password.">
      {authLoading ? <p className="text-sm text-slate-500">Checking your reset link…</p> : !user ? (
        <div className="space-y-4">
          <AuthMessage kind="error">This password reset link is invalid or expired. Request a new link to continue.</AuthMessage>
          <Link className="block text-center text-sm font-medium text-indigo-600" to="/forgot-password">Request another link</Link>
        </div>
      ) : (
        <form className="space-y-4" onSubmit={handleSubmit}>
          {!isSupabaseConfigured && <AuthMessage kind="error">Supabase is not configured.</AuthMessage>}
          <label className="block text-sm font-medium text-slate-700">
            New password
            <input className={authInputClass} type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Confirm new password
            <input className={authInputClass} type="password" autoComplete="new-password" required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
          </label>
          {error && <AuthMessage kind="error">{error}</AuthMessage>}
          <Button type="submit" fullWidth disabled={loading || !isSupabaseConfigured}>{loading ? 'Saving…' : 'Update password'}</Button>
        </form>
      )}
    </AuthPageLayout>
  );
}
