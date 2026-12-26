import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Heart,
  Loader2,
  LogOut,
  Phone,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  User,
} from 'lucide-react';
import type { CustomerProfile } from '../types';

interface CustomerLoginPageProps {
  customer: CustomerProfile | null;
  storeName?: string;
  onLoginSuccess: (customer: CustomerProfile, token: string) => void;
  onLogout: () => Promise<void>;
  onNavigateHome: () => void;
}

export function CustomerLoginPage({
  customer,
  storeName = 'Tafnoor Corner',
  onLoginSuccess,
  onLogout,
  onNavigateHome,
}: CustomerLoginPageProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setError('Please enter your name (at least 2 letters).');
      return;
    }
    if (phone.replace(/\D/g, '').length < 10) {
      setError('Please enter a valid Pakistani mobile number (e.g., 03099709880).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/customer/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.customer) {
        setError(data.error || 'Could not sign you in right now. Please try again.');
        return;
      }
      onLoginSuccess(data.customer as CustomerProfile, String(data.token || ''));
    } catch {
      setError('Network error. Please check your internet and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSignOut() {
    setLoggingOut(true);
    try {
      await onLogout();
    } finally {
      setLoggingOut(false);
    }
  }

  const initial = customer?.name?.trim().charAt(0).toUpperCase() || 'T';

  return (
    <div className="min-h-screen flex flex-col bg-[#FCF9FA] text-[#280726] relative overflow-hidden">
      {/* Soft warm decorative glow behind card */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-[540px] h-[340px] rounded-full bg-gradient-to-br from-[#C2186A]/18 via-[#F5A623]/15 to-transparent blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 right-1/4 w-[420px] h-[320px] rounded-full bg-[#3B0D38]/10 blur-3xl"
      />

      {/* Minimal Top Bar */}
      <header className="relative z-10 max-w-5xl w-full mx-auto px-4 md:px-8 h-16 flex items-center justify-between">
        <button
          type="button"
          onClick={onNavigateHome}
          className="inline-flex items-center gap-2 text-xs md:text-sm font-semibold text-[#3B0D38] hover:text-[#C2186A] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Store
        </button>

        <span className="font-display text-lg font-bold text-[#3B0D38]">{storeName}</span>
      </header>

      {/* Main Centered Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-8 md:py-12">
        <div className="w-full max-w-md rounded-3xl bg-white border border-[#3B0D38]/10 shadow-xl shadow-[#3B0D38]/8 overflow-hidden animate-settle">
          {/* Deep Plum Arched Welcome Header */}
          <div className="bg-[#3B0D38] text-white px-7 pt-8 pb-7 text-center relative overflow-hidden">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-12 -right-12 w-36 h-36 rounded-full bg-[#C2186A]/35 blur-2xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-10 -left-10 w-32 h-32 rounded-full bg-[#F5A623]/25 blur-2xl"
            />

            <div className="relative w-14 h-14 mx-auto mb-3.5 rounded-full bg-[#F5A623] text-[#280726] flex items-center justify-center shadow-lg">
              {customer ? (
                <span className="font-display text-2xl font-bold">{initial}</span>
              ) : (
                <ShoppingBag className="w-7 h-7" strokeWidth={2} />
              )}
            </div>

            {customer ? (
              <>
                <p className="relative inline-flex items-center gap-1.5 text-xs font-semibold text-[#F5A623]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Signed In
                </p>
                <h1 className="relative font-display text-2xl md:text-3xl font-bold mt-1">
                  Salam, {customer.name}!
                </h1>
                <p className="relative text-sm text-white/75 mt-1 tabular-nums">
                  {customer.phone}
                </p>
              </>
            ) : (
              <>
                <p className="relative inline-flex items-center gap-1.5 text-xs font-semibold text-[#F5A623]">
                  <Sparkles className="w-3.5 h-3.5" />
                  Assalam-o-Alaikum
                </p>
                <h1 className="relative font-display text-2xl md:text-3xl font-bold mt-1">
                  Welcome to {storeName}
                </h1>
                <p className="relative text-xs md:text-sm text-white/80 mt-1.5">
                  Bas apna <strong>Name</strong> aur <strong>Phone Number</strong> likhein aur shopping enjoy karein
                </p>
              </>
            )}
          </div>

          {/* Card Body */}
          <div className="p-6 md:p-8">
            {customer ? (
              <div className="space-y-4">
                <p className="text-sm text-center text-[#3B0D38]/75 leading-relaxed">
                  Aapka Name aur Phone Number ab checkout, order tracking aur item request mein khud fill ho jaye ga.
                </p>

                <button
                  type="button"
                  onClick={onNavigateHome}
                  className="w-full h-12 rounded-full bg-[#C2186A] hover:bg-[#9E1255] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
                >
                  Start Shopping
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  disabled={loggingOut}
                  onClick={handleSignOut}
                  className="w-full h-11 rounded-full border border-[#3B0D38]/20 text-[#3B0D38] hover:bg-[#FAF5F8] text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {loggingOut ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <LogOut className="w-4 h-4" />
                  )}
                  Switch Name / Sign Out
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {error && (
                  <div className="flex items-start gap-2 rounded-2xl bg-[#FCE6F0] text-[#9E1255] text-xs px-3.5 py-3">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="cust-name"
                    className="block text-xs font-semibold text-[#3B0D38] mb-1.5"
                  >
                    Aapka Naam (Full Name) *
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#3B0D38]/45 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="cust-name"
                      type="text"
                      required
                      maxLength={80}
                      autoComplete="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g., Ali Hassan"
                      className="w-full h-12 pl-10 pr-4 rounded-2xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm text-[#280726] placeholder:text-[#3B0D38]/40 focus:outline-none focus:ring-2 focus:ring-[#C2186A] focus:border-transparent transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="cust-phone"
                    className="block text-xs font-semibold text-[#3B0D38] mb-1.5"
                  >
                    Phone / WhatsApp Number *
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-[#3B0D38]/45 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="cust-phone"
                      type="tel"
                      required
                      maxLength={24}
                      autoComplete="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="03XX XXXXXXX"
                      className="w-full h-12 pl-10 pr-4 rounded-2xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm text-[#280726] tabular-nums placeholder:text-[#3B0D38]/40 focus:outline-none focus:ring-2 focus:ring-[#C2186A] focus:border-transparent transition-all"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-12 mt-1 rounded-full bg-[#C2186A] hover:bg-[#9E1255] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-md shadow-[#C2186A]/20 transition-all active:scale-[0.98] cursor-pointer disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Heart className="w-4 h-4" />
                  )}
                  {submitting ? 'Signing in...' : 'Continue to Store'}
                </button>

                <div className="pt-3 border-t border-[#3B0D38]/10 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-[#3B0D38]/60">
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#C97D06]" />
                    No password needed
                  </span>
                  <span>Fast checkout</span>
                  <span>Free COD</span>
                </div>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
