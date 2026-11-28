import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/useAuth';
import { isSupabaseConfigured } from '../../lib/supabase';
import { Button } from '../../components/common/Button';
import { AuthMessage } from '../../components/auth/AuthMessage';
import { AuthPageLayout, authInputClass } from '../../components/auth/AuthPageLayout';

export function ForgotPasswordPage() {
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      await requestPasswordReset(email.trim());
      setSent(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to send a password reset email.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthPageLayout title="Reset your password" description="We’ll send a secure password reset link to your email.">
      {sent ? (
        <AuthMessage kind="success">If an account exists for this address, a password reset link is on its way.</AuthMessage>
      ) : (
        <form className="space-y-4" onSubmit={handleSubmit}>
          {!isSupabaseConfigured && <AuthMessage kind="error">Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env to enable password reset.</AuthMessage>}
          <label className="block text-sm font-medium text-slate-700">
            Email
            <input className={authInputClass} type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
          </label>
          {error && <AuthMessage kind="error">{error}</AuthMessage>}
          <Button type="submit" fullWidth disabled={loading || !isSupabaseConfigured}>{loading ? 'Sending…' : 'Send reset link'}</Button>
        </form>
      )}
      <p className="mt-6 text-center text-sm"><Link className="font-medium text-indigo-600" to="/login">Back to sign in</Link></p>
    </AuthPageLayout>
  );
}
