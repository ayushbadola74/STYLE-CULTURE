import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { fetchMyProfile, updateMyProfile } from '../services/userApi';

const AuthContext = createContext(null);

function formatAuthError(error) {
  const msg = error?.message || 'Authentication error. Please try again.';
  if (/invalid login credentials/i.test(msg)) {
    return 'Invalid email or password. Please check your credentials and try again.';
  }
  if (/already registered|already exists/i.test(msg)) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (/email not confirmed/i.test(msg)) {
    return 'Please verify your email address before signing in.';
  }
  return msg;
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured);
  const [profile, setProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState(null);

  const loadProfile = useCallback(async (activeSession) => {
    if (!activeSession) {
      setProfile(null);
      setProfileError(null);
      return null;
    }

    setProfileLoading(true);
    setProfileError(null);
    try {
      const data = await fetchMyProfile();
      setProfile(data);
      return data;
    } catch (err) {
      setProfile(null);
      setProfileError(err.message || 'Unable to load profile from backend.');
      return null;
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthLoading(false);
      return undefined;
    }

    let isMounted = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!isMounted) return;
        const currentSession = data?.session || null;
        setSession(currentSession);
        setAuthLoading(false);
        if (currentSession) {
          loadProfile(currentSession);
        }
      })
      .catch(() => {
        if (isMounted) setAuthLoading(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!isMounted) return;
      setSession(nextSession);
      if (nextSession) {
        loadProfile(nextSession);
      } else {
        setProfile(null);
        setProfileError(null);
      }
    });

    return () => {
      isMounted = false;
      listener?.subscription?.unsubscribe();
    };
  }, [loadProfile]);

  const signIn = useCallback(async ({ email, password }) => {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error(
        'Supabase Auth is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your .env file.'
      );
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      throw new Error(formatAuthError(error));
    }
    return data;
  }, []);

  const signUp = useCallback(async ({ email, password, fullName }) => {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error(
        'Supabase Auth is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your .env file.'
      );
    }
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          full_name: fullName.trim(),
        },
      },
    });
    if (error) {
      throw new Error(formatAuthError(error));
    }
    return data;
  }, []);

  const signOut = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) {
      throw new Error(formatAuthError(error));
    }
    setSession(null);
    setProfile(null);
    setProfileError(null);
  }, []);

  const updateProfile = useCallback(async (payload) => {
    setProfileLoading(true);
    setProfileError(null);
    try {
      const updated = await updateMyProfile(payload);
      setProfile(updated);
      return updated;
    } catch (err) {
      const message = err.message || 'Unable to update profile.';
      setProfileError(message);
      throw new Error(message);
    } finally {
      setProfileLoading(false);
    }
  }, []);

  const refreshProfile = useCallback(() => loadProfile(session), [loadProfile, session]);

  const value = {
    isConfigured: isSupabaseConfigured,
    session,
    authUser: session?.user || null,
    isAuthenticated: Boolean(session?.user),
    authLoading,
    profile,
    profileLoading,
    profileError,
    signIn,
    signUp,
    signOut,
    updateProfile,
    refreshProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }
  return ctx;
}
