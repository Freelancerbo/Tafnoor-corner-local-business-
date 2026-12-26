import { useState, type FormEvent } from 'react';
import { AlertCircle, Eye, EyeOff, Loader2, Lock, ShieldCheck } from 'lucide-react';
import type { AdminAuthStatus } from '../../types';

interface AdminAuthGateProps {
  status: AdminAuthStatus;
  onAuthenticated: (token: string, email: string) => void;
}

export function AdminAuthGate({ status, onAuthenticated }: AdminAuthGateProps) {
  const [email, setEmail] = useState(status.email);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSetup = status.setupRequired;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (isSetup && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = isSetup ? '/api/admin/auth/setup' : '/api/admin/auth/login';
      const body = isSetup
        ? { email: email.trim(), password, confirmPassword }
        : { email: email.trim(), password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Authentication failed.');
        return;
      }
      setPassword('');
      setConfirmPassword('');
      onAuthenticated(data.token as string, data.email as string);
    } catch {
      setError('Unable to reach server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#3B0D38] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#FCF9FA] rounded-3xl shadow-2xl border border-white/15 p-6 md:p-8">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-[#F4E9F1] text-[#3B0D38] flex items-center justify-center mb-3">
            {isSetup ? <ShieldCheck className="w-6 h-6" /> : <Lock className="w-6 h-6" />}
          </div>
          <h1 className="font-display text-2xl font-bold text-[#280726]">
            {isSetup ? 'Set Owner Password' : 'Tafnoor Corner Admin'}
          </h1>
          <p className="text-sm text-[#3B0D38]/70 mt-1">
            {isSetup
              ? 'First-time setup: create a strong password for the store owner account. Once saved, setup locks permanently.'
              : 'Sign in with the owner email and password to manage your store.'}
          </p>
        </div>

        {error && (
          <div className="mb-4 flex items-start gap-2 rounded-xl bg-[#FCE6F0] text-[#9E1255] text-xs px-3.5 py-3">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="admin-email" className="block text-xs font-semibold text-[#3B0D38] mb-1.5">
              Owner Email
            </label>
            <input
              id="admin-email"
              type="email"
              required
              readOnly={isSetup}
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={`w-full h-11 px-3.5 rounded-xl border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A] ${
                isSetup ? 'bg-[#F4E9F1] text-[#3B0D38]/80' : 'bg-white'
              }`}
            />
          </div>

          <div>
            <label htmlFor="admin-password" className="block text-xs font-semibold text-[#3B0D38] mb-1.5">
              {isSetup ? 'New Strong Password' : 'Password'}
            </label>
            <div className="relative">
              <input
                id="admin-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={isSetup ? 10 : 1}
                autoComplete={isSetup ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isSetup ? 'Min 10 chars (upper, lower, number/symbol)' : 'Enter your password'}
                className="w-full h-11 pl-3.5 pr-11 rounded-xl bg-white border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#3B0D38]/55 hover:text-[#280726] cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {isSetup && (
            <div>
              <label htmlFor="admin-confirm" className="block text-xs font-semibold text-[#3B0D38] mb-1.5">
                Confirm Password
              </label>
              <input
                id="admin-confirm"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={10}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
                className="w-full h-11 px-3.5 rounded-xl bg-white border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-12 rounded-full bg-[#C2186A] hover:bg-[#9E1255] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {isSetup ? 'Save Password & Enter Dashboard' : 'Sign In'}
          </button>
        </form>

        <div className="mt-6 text-center">
          <a
            href="/"
            className="text-xs font-medium text-[#3B0D38]/65 hover:text-[#C2186A] transition-colors"
          >
            Return to Storefront
          </a>
        </div>
      </div>
    </div>
  );
}
