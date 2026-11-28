import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session } from '@supabase/supabase-js';
import { AuthContext, type AuthContextValue, type UserRole } from './AuthContext';
import { isSupabaseConfigured, requireSupabase, supabase } from '../lib/supabase';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [role, setRole] = useState<UserRole>(null);
  const [roleLoading, setRoleLoading] = useState(false);
  const [roleError, setRoleError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;

    let active = true;
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) setRoleError(error.message);
      setSession(data.session);
      setRole(null);
      setRoleLoading(Boolean(data.session));
      setLoading(false);
    }).catch((reason: unknown) => {
      if (!active) return;
      setRoleError(reason instanceof Error ? `Unable to restore your session: ${reason.message}` : 'Unable to restore your session.');
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setRole(null);
      setRoleError(null);
      setRoleLoading(Boolean(nextSession));
      setLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const userId = session?.user.id;
  useEffect(() => {
    if (!userId) return;
    let active = true;
    void Promise.resolve(
      requireSupabase()
        .from('user_roles')
        .select('role')
        .eq('user_id', userId)
        .maybeSingle(),
    )
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setRoleError(`Unable to verify your account role: ${error.message}`);
          setRole(null);
        } else {
          setRole(data?.role === 'admin' ? 'admin' : data?.role === 'student' ? 'student' : null);
          setRoleError(null);
        }
        setRoleLoading(false);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setRoleError(reason instanceof Error ? `Unable to verify your account role: ${reason.message}` : 'Unable to verify your account role.');
        setRole(null);
        setRoleLoading(false);
      });

    return () => {
      active = false;
    };
  }, [userId]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await requireSupabase().auth.signInWithPassword({ email, password });
    if (error) throw error;
  }, []);

  const signUp = useCallback(async (email: string, password: string, fullName: string) => {
    const { data, error } = await requireSupabase().auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName.trim() } },
    });
    if (error) throw error;
    return Boolean(data.session);
  }, []);

  const signOut = useCallback(async () => {
    const { error } = await requireSupabase().auth.signOut();
    if (error) throw error;
  }, []);

  const requestPasswordReset = useCallback(async (email: string) => {
    const { error } = await requireSupabase().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) throw error;
  }, []);

  const updatePassword = useCallback(async (password: string) => {
    const { error } = await requireSupabase().auth.updateUser({ password });
    if (error) throw error;
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      session,
      role,
      loading,
      roleLoading,
      roleError,
      signIn,
      signUp,
      signOut,
      requestPasswordReset,
      updatePassword,
    }),
    [
      session,
      role,
      loading,
      roleLoading,
      roleError,
      signIn,
      signUp,
      signOut,
      requestPasswordReset,
      updatePassword,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
