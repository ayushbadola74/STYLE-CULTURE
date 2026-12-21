import React, { useState, useEffect } from 'react';
import { X, AlertCircle, CheckCircle2, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function AuthModal({ isOpen, initialMode = 'login', onClose, onSuccess }) {
  const { isConfigured, signIn, signUp } = useAuth();
  const [mode, setMode] = useState(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    setMode(initialMode);
    setError('');
    setInfo('');
  }, [initialMode, isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');

    if (!email.trim() || !password) {
      setError('Email and password are required.');
      return;
    }
    if (mode === 'signup' && !fullName.trim()) {
      setError('Full name is required to create an account.');
      return;
    }
    if (mode === 'signup' && password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signIn({ email, password });
        setPassword('');
        if (onSuccess) onSuccess('Signed in successfully.');
        onClose();
      } else {
        const result = await signUp({ email, password, fullName });
        setPassword('');
        if (result?.session) {
          if (onSuccess) onSuccess('Account created and signed in.');
          onClose();
        } else {
          setInfo(
            'Account created. Please check your email to confirm your address before signing in.'
          );
        }
      }
    } catch (err) {
      setError(err.message || 'Authentication failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-[#000000]/70 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className="bg-[#F7F7F5] max-w-md w-full border border-[#D8D6D1] p-8 relative space-y-6"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-[#777777] hover:text-[#000000]"
          aria-label="Close authentication modal"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="space-y-2">
          <span className="text-[10px] uppercase tracking-[0.3em] text-[#777777] font-semibold flex items-center gap-2">
            <Lock className="w-3.5 h-3.5" />
            <span>STYLE CULTURE ACCOUNT</span>
          </span>
          <h2 id="auth-modal-title" className="font-serif-editorial text-3xl font-light text-[#000000]">
            {mode === 'login' ? 'Sign In' : 'Create Account'}
          </h2>
          <p className="text-xs text-[#777777]">
            {mode === 'login'
              ? 'Access your personal style profile powered by Supabase Auth.'
              : 'Create your profile to save personal styling preferences.'}
          </p>
        </div>

        {!isConfigured && (
          <div className="p-4 bg-[#EFEDE8] border-l-4 border-amber-600 text-xs text-[#181818] space-y-1">
            <div className="font-bold uppercase tracking-wider text-[10px] text-amber-700">
              Configuration Required
            </div>
            <p>
              Supabase credentials are not configured yet. Add <code>VITE_SUPABASE_URL</code> and{' '}
              <code>VITE_SUPABASE_ANON_KEY</code> to your <code>.env</code> file to enable login
              and signup.
            </p>
          </div>
        )}

        {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {info && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{info}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <div className="space-y-1.5">
              <label className="text-[10px] uppercase tracking-widest font-semibold text-[#333333]">
                Full Name
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your full name"
                autoComplete="name"
                className="w-full px-4 py-3 bg-[#EFEDE8] border border-[#D8D6D1] text-xs text-[#000000] focus:outline-none focus:border-[#000000]"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-[10px] uppercase tracking-widest font-semibold text-[#333333]">
              Email Address
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              className="w-full px-4 py-3 bg-[#EFEDE8] border border-[#D8D6D1] text-xs text-[#000000] focus:outline-none focus:border-[#000000]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[10px] uppercase tracking-widest font-semibold text-[#333333]">
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'signup' ? 'Minimum 6 characters' : 'Enter your password'}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              className="w-full px-4 py-3 bg-[#EFEDE8] border border-[#D8D6D1] text-xs text-[#000000] focus:outline-none focus:border-[#000000]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !isConfigured}
            className="w-full bg-[#000000] text-[#EFEDE8] py-3.5 text-xs uppercase tracking-[0.2em] font-bold hover:bg-[#333333] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submitting
              ? mode === 'login'
                ? 'SIGNING IN...'
                : 'CREATING ACCOUNT...'
              : mode === 'login'
              ? 'SIGN IN'
              : 'CREATE ACCOUNT'}
          </button>
        </form>

        <div className="pt-4 border-t border-[#D8D6D1] text-center text-xs text-[#777777]">
          {mode === 'login' ? (
            <>
              New to STYLE CULTURE?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError('');
                  setInfo('');
                }}
                className="text-[#000000] font-semibold uppercase tracking-wider hover:underline ml-1"
              >
                Create Account
              </button>
            </>
          ) : (
            <>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                  setInfo('');
                }}
                className="text-[#000000] font-semibold uppercase tracking-wider hover:underline ml-1"
              >
                Sign In
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
