import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  Loader2,
  Mail,
  MessageCircle,
  Minus,
  Plus,
  Printer,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import type { CartItem, CartQuote, CustomerProfile, OrderRecord, StoreSettings } from '../types';
import { buildWhatsAppUrl, formatPKR, generateIdempotencyKey } from '../lib/format';
import { SmartImage } from './SmartImage';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  settings: StoreSettings;
  customer?: CustomerProfile | null;
  initialStep?: 'cart' | 'checkout';
  onClose: () => void;
  onUpdateQty: (productId: number, quantity: number) => void;
  onRemoveItem: (productId: number) => void;
  onOrderSuccess: (order: OrderRecord) => void;
}

type DrawerStep = 'cart' | 'checkout' | 'confirmed';
type EmailDeliveryStatus = 'sent' | 'not_configured' | 'skipped' | 'failed';

const CONFETTI_SPECS = [
  { cx: '-74px', cy: '76px', bg: '#E7BF71', delay: '0ms', left: '48%', top: '34%' },
  { cx: '78px', cy: '68px', bg: '#C2186A', delay: '40ms', left: '52%', top: '34%' },
  { cx: '-52px', cy: '112px', bg: '#136B56', delay: '80ms', left: '46%', top: '38%' },
  { cx: '58px', cy: '110px', bg: '#E7BF71', delay: '60ms', left: '54%', top: '38%' },
  { cx: '-96px', cy: '28px', bg: '#D9267B', delay: '100ms', left: '48%', top: '32%' },
  { cx: '96px', cy: '24px', bg: '#B88835', delay: '110ms', left: '52%', top: '32%' },
  { cx: '-28px', cy: '94px', bg: '#E2C17A', delay: '140ms', left: '50%', top: '36%' },
  { cx: '30px', cy: '92px', bg: '#C2186A', delay: '120ms', left: '50%', top: '36%' },
  { cx: '-64px', cy: '-18px', bg: '#E6B85C', delay: '70ms', left: '48%', top: '30%' },
  { cx: '66px', cy: '-16px', bg: '#136B56', delay: '90ms', left: '52%', top: '30%' },
];

export function CartDrawer({
  open,
  items,
  settings,
  customer = null,
  initialStep = 'cart',
  onClose,
  onUpdateQty,
  onRemoveItem,
  onOrderSuccess,
}: CartDrawerProps) {
  const [step, setStep] = useState<DrawerStep>(initialStep);
  const [quote, setQuote] = useState<CartQuote | null>(null);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  // Checkout form fields
  const [customerName, setCustomerName] = useState(customer?.name || '');
  const [customerEmail, setCustomerEmail] = useState('');
  const [phone, setPhone] = useState(customer?.phone || '');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() => generateIdempotencyKey());
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);
  const [emailStatus, setEmailStatus] = useState<EmailDeliveryStatus>('skipped');
  const [sentToEmail, setSentToEmail] = useState('');

  const PK_CITIES = ['Gujrat', 'Lahore', 'Karachi', 'Islamabad', 'Rawalpindi', 'Faisalabad', 'Multan', 'Sialkot'];

  useEffect(() => {
    if (open && items.length > 0 && step !== 'confirmed') {
      setStep(initialStep);
    }
  }, [open, initialStep]);

  // Refresh server-side quote whenever drawer opens, items change, or promo code updates
  useEffect(() => {
    if (!open) return;
    if (step === 'confirmed') return;
    if (items.length === 0) {
      setQuote({ items: [], subtotal: 0, discount: 0, deliveryFee: 0, total: 0, hasIssues: false });
      setQuoteError(null);
      return;
    }

    let active = true;
    setLoadingQuote(true);
    setQuoteError(null);
    fetch('/api/cart/quote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items, couponCode: appliedCoupon }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not calculate cart totals.');
        if (active) setQuote(data as CartQuote);
      })
      .catch((err) => {
        if (active) setQuoteError(err instanceof Error ? err.message : 'Unable to reach server.');
      })
      .finally(() => {
        if (active) setLoadingQuote(false);
      });

    return () => {
      active = false;
    };
  }, [open, items, step, appliedCoupon]);

  // Pre-fill customer Name & Phone when signed in
  useEffect(() => {
    if (!customer) return;
    setCustomerName((prev) => prev || customer.name);
    setPhone((prev) => prev || customer.phone);
  }, [customer, open]);

  // Reset confirmation screen only after drawer closes
  useEffect(() => {
    if (!open && step === 'confirmed') {
      setStep('cart');
      setConfirmedOrder(null);
      setEmailStatus('skipped');
      setSentToEmail('');
      setIdempotencyKey(generateIdempotencyKey());
    }
  }, [open, step]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  async function handleCheckoutSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);

    const trimmedEmail = customerEmail.trim();
    if (!customerName.trim() || !phone.trim() || !address.trim() || !city.trim()) {
      setFormError('Please fill in your name, phone, address, and city.');
      return;
    }
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setFormError('Please enter a valid email address or leave email empty.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: customerName.trim(),
          customerEmail: trimmedEmail,
          phone: phone.trim(),
          address: address.trim(),
          city: city.trim(),
          note: note.trim(),
          couponCode: appliedCoupon,
          idempotencyKey,
          items,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || 'Could not place your order. Please try again.');
        return;
      }
      const order = data.order as OrderRecord;
      setConfirmedOrder(order);
      setSentToEmail(trimmedEmail);
      setEmailStatus((data.emailStatus as EmailDeliveryStatus) || (trimmedEmail ? 'not_configured' : 'skipped'));
      setStep('confirmed');
      setCustomerName('');
      setCustomerEmail('');
      setPhone('');
      setAddress('');
      setCity('');
      setNote('');
      setCouponInput('');
      setAppliedCoupon('');
      setIdempotencyKey(generateIdempotencyKey());
      onOrderSuccess(order);
    } catch {
      setFormError('Network error while placing order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  const orderWaMessage = confirmedOrder
    ? `Assalam-o-Alaikum ${settings.storeName}! I just placed order ${confirmedOrder.orderNumber} (${formatPKR(
        confirmedOrder.total
      )}, Cash on Delivery). Name: ${confirmedOrder.customerName}, City: ${confirmedOrder.city}.`
    : '';

  const stepIndex = step === 'cart' ? 1 : step === 'checkout' ? 2 : 3;
  const giftReadyThreshold = 3000;
  const subtotalValue = quote?.subtotal || 0;
  const giftProgressPct = Math.min(100, Math.round((subtotalValue / giftReadyThreshold) * 100));

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Bag"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-md h-full bg-[var(--brand-canvas)] shadow-2xl flex flex-col animate-drawer">
        {/* Drawer Header */}
        <div className="px-5 pt-4 pb-3 border-b border-[var(--brand-border)] bg-white space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <ShoppingBag className="w-5 h-5 text-[var(--brand-ink)]" strokeWidth={1.9} />
              <h2 className="font-display text-xl font-bold text-[var(--brand-ink)]">
                {step === 'cart'
                  ? 'Your Shopping Bag'
                  : step === 'checkout'
                  ? 'Checkout · COD'
                  : 'Order Confirmed'}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close bag"
              className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--brand-ink)] hover:bg-[var(--brand-soft)] cursor-pointer transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Animated 3-Step Checkout Stepper */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-semibold">
              {[
                { idx: 1, label: '01. Bag' },
                { idx: 2, label: '02. Details' },
                { idx: 3, label: '03. Confirmed' },
              ].map((s) => (
                <span
                  key={s.idx}
                  className={
                    stepIndex >= s.idx ? 'text-[var(--brand-accent)]' : 'text-[var(--brand-ink)]/40'
                  }
                >
                  {s.label}
                </span>
              ))}
            </div>
            <div className="h-1 w-full rounded-full bg-[var(--brand-soft)] overflow-hidden">
              <div
                className="h-full rounded-full transition-transform duration-500 ease-out origin-left"
                style={{
                  backgroundColor: 'var(--brand-accent)',
                  transform: `scaleX(${stepIndex / 3})`,
                }}
              />
            </div>
          </div>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5">
          {step === 'confirmed' && confirmedOrder ? (
            <div className="relative text-center py-4 space-y-5 animate-page-enter">
              {/* Subtle Celebratory Confetti Burst (CSS compositor-only, reduced-motion safe) */}
              <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-44 overflow-hidden">
                {CONFETTI_SPECS.map((c, idx) => (
                  <span
                    key={idx}
                    className="confetti-piece"
                    style={
                      {
                        left: c.left,
                        top: c.top,
                        backgroundColor: c.bg,
                        animationDelay: c.delay,
                        '--cx': c.cx,
                        '--cy': c.cy,
                      } as React.CSSProperties
                    }
                  />
                ))}
              </div>

              {/* Animated SVG Checkmark Draw */}
              <div
                className="relative z-10 w-18 h-18 mx-auto rounded-full flex items-center justify-center animate-success-ring"
                style={{ backgroundColor: 'var(--brand-accent-soft)', color: 'var(--brand-accent)' }}
              >
                <svg className="w-10 h-10" viewBox="0 0 48 48" fill="none" aria-hidden="true">
                  <path
                    d="M12 25L20.5 33.5L36 16"
                    stroke="currentColor"
                    strokeWidth="4.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="checkmark-draw"
                  />
                </svg>
              </div>

              <div className="relative z-10">
                <p className="text-xs font-semibold text-[var(--brand-accent)] mb-1">
                  Shukriya for shopping with {settings.storeName}
                </p>
                <h3 className="font-display text-2xl font-bold text-[var(--brand-ink)] tabular-nums">
                  Order {confirmedOrder.orderNumber}
                </h3>
                <p className="text-sm text-[var(--brand-ink)]/70 mt-1.5 leading-relaxed">
                  Aapka Cash on Delivery order save ho chuka hai. Gujrat se quality check ke baad dispatch se pehle call/WhatsApp verification hogi.
                </p>
              </div>

              {/* Honest Email Confirmation Status Box */}
              {sentToEmail && (
                <div
                  className={`text-left rounded-2xl px-4 py-3 text-xs flex items-start gap-2.5 border ${
                    emailStatus === 'sent'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-[var(--brand-soft)] border-[var(--brand-border)] text-[var(--brand-ink)]'
                  }`}
                >
                  <Mail className="w-4 h-4 shrink-0 mt-0.5 text-[var(--brand-accent)]" />
                  <span>
                    {emailStatus === 'sent' ? (
                      <>
                        Receipt email sent to <strong>{sentToEmail}</strong>! Check your inbox or spam folder.
                      </>
                    ) : emailStatus === 'not_configured' ? (
                      <>
                        Email <strong>{sentToEmail}</strong> saved with your order. Live email sending activates once the store owner enables email keys — tap WhatsApp below for an instant copy.
                      </>
                    ) : (
                      <>
                        Order confirmed safely! We couldn&apos;t deliver the email copy right now — tap WhatsApp below for your instant receipt.
                      </>
                    )}
                  </span>
                </div>
              )}

              {/* Printable Receipt Summary */}
              <div
                id="tafnoor-print-slip"
                className="text-left bg-white rounded-2xl border border-[var(--brand-border)] p-4 space-y-2.5 text-sm"
              >
                <div className="flex items-center justify-between pb-2 border-b border-[var(--brand-border)]">
                  <span className="font-display font-bold text-[var(--brand-ink)]">{settings.storeName}</span>
                  <span className="text-xs font-semibold tabular-nums text-[var(--brand-accent)]">
                    {confirmedOrder.orderNumber}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--brand-ink)]/65">Customer</span>
                  <span className="font-medium text-[var(--brand-ink)]">{confirmedOrder.customerName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--brand-ink)]/65">Phone</span>
                  <span className="font-medium text-[var(--brand-ink)] tabular-nums">{confirmedOrder.phone}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--brand-ink)]/65">City</span>
                  <span className="font-medium text-[var(--brand-ink)]">{confirmedOrder.city}</span>
                </div>
                {confirmedOrder.items.length > 0 && (
                  <div className="pt-2 border-t border-[var(--brand-border)] space-y-1">
                    {confirmedOrder.items.map((it) => (
                      <div key={it.id} className="flex justify-between text-xs gap-2">
                        <span className="text-[var(--brand-ink)]/75 truncate">
                          {it.quantity} × {it.productTitle}
                        </span>
                        <span className="font-semibold tabular-nums shrink-0">{formatPKR(it.lineTotal)}</span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex justify-between pt-2 border-t border-[var(--brand-border)]">
                  <span className="text-[var(--brand-ink)]/65">Delivery</span>
                  <span className="font-semibold text-[var(--brand-gold-dark)]">Free Nationwide</span>
                </div>
                <div className="flex justify-between font-bold text-[var(--brand-ink)] tabular-nums text-base">
                  <span>Total (COD)</span>
                  <span className="text-[var(--brand-accent)]">{formatPKR(confirmedOrder.total)}</span>
                </div>
              </div>

              <div className="space-y-2.5 no-print">
                <a
                  href={buildWhatsAppUrl(settings.whatsappLink, orderWaMessage)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full h-12 rounded-full text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-opacity hover:opacity-92"
                  style={{ backgroundColor: 'var(--brand-deep)' }}
                >
                  <MessageCircle className="w-4 h-4 text-[var(--brand-gold)]" />
                  Confirm on WhatsApp
                </a>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="h-10 rounded-full border border-[var(--brand-border)] bg-white text-xs font-semibold text-[var(--brand-ink)] hover:bg-[var(--brand-soft)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print Receipt
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="h-10 rounded-full border border-[var(--brand-border)] text-xs font-semibold text-[var(--brand-ink)] hover:bg-[var(--brand-soft)] cursor-pointer"
                  >
                    Continue Shopping
                  </button>
                </div>
              </div>
            </div>
          ) : step === 'checkout' ? (
            <form id="tafnoor-checkout-form" onSubmit={handleCheckoutSubmit} className="space-y-4 animate-page-enter">
              <div className="flex items-start gap-2.5 text-xs font-medium text-[var(--brand-ink)] bg-[#FEF3D9] rounded-2xl px-3.5 py-2.5">
                <Truck className="w-4 h-4 text-[#B88628] shrink-0 mt-0.5" />
                <span>Free Delivery across Pakistan · Zero advance payment · Pay Cash on Delivery.</span>
              </div>

              {formError && (
                <div className="flex items-start gap-2 text-xs text-[#9E1255] bg-[#FCE6F0] rounded-xl px-3.5 py-3">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label htmlFor="co-name" className="block text-xs font-semibold text-[var(--brand-ink)] mb-1.5">
                  Full Name *
                </label>
                <input
                  id="co-name"
                  type="text"
                  required
                  maxLength={100}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g., Ali Raza"
                  className="w-full h-11 px-3.5 rounded-xl bg-white border border-[var(--brand-border)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="co-phone" className="block text-xs font-semibold text-[var(--brand-ink)] mb-1.5">
                    Mobile / WhatsApp *
                  </label>
                  <input
                    id="co-phone"
                    type="tel"
                    required
                    maxLength={24}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="03XX XXXXXXX"
                    className="w-full h-11 px-3.5 rounded-xl bg-white border border-[var(--brand-border)] text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]"
                  />
                </div>
                <div>
                  <label htmlFor="co-email" className="block text-xs font-semibold text-[var(--brand-ink)] mb-1.5">
                    Email (for receipt)
                  </label>
                  <input
                    id="co-email"
                    type="email"
                    maxLength={160}
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-11 px-3.5 rounded-xl bg-white border border-[var(--brand-border)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label htmlFor="co-city" className="block text-xs font-semibold text-[var(--brand-ink)]">
                  City *
                </label>
                <input
                  id="co-city"
                  type="text"
                  required
                  maxLength={80}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g., Gujrat, Lahore, Islamabad"
                  className="w-full h-11 px-3.5 rounded-xl bg-white border border-[var(--brand-border)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]"
                />
                <div className="flex flex-wrap gap-1.5">
                  {PK_CITIES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCity(c)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition-colors ${
                        city.trim().toLowerCase() === c.toLowerCase()
                          ? 'bg-[var(--brand-deep)] text-white'
                          : 'bg-[var(--brand-soft)] text-[var(--brand-ink)]/80 hover:opacity-85'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="co-address" className="block text-xs font-semibold text-[var(--brand-ink)] mb-1.5">
                  Full Delivery Address *
                </label>
                <textarea
                  id="co-address"
                  required
                  rows={3}
                  maxLength={300}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="House / Street / Sector / Nearby landmark"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[var(--brand-border)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]"
                />
              </div>

              <div>
                <label htmlFor="co-note" className="block text-xs font-semibold text-[var(--brand-ink)] mb-1.5">
                  Order Note / Gift Message (optional)
                </label>
                <input
                  id="co-note"
                  type="text"
                  maxLength={300}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Preferred call time or gift note"
                  className="w-full h-11 px-3.5 rounded-xl bg-white border border-[var(--brand-border)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]"
                />
              </div>

              <div className="flex items-center gap-2 text-[11px] text-[var(--brand-ink)]/65 pt-1">
                <ShieldCheck className="w-4 h-4 text-[var(--brand-gold-dark)] shrink-0" />
                <span>Quality checked in Gujrat · 7-day damage replacement promise.</span>
              </div>
            </form>
          ) : items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-16">
              <div className="w-16 h-16 rounded-full bg-[var(--brand-soft)] flex items-center justify-center text-[var(--brand-ink)]/55 mb-4">
                <ShoppingBag className="w-7 h-7" strokeWidth={1.6} />
              </div>
              <p className="font-display text-xl font-bold text-[var(--brand-ink)]">Your bag is empty</p>
              <p className="text-sm text-[var(--brand-ink)]/65 mt-1.5 max-w-[250px]">
                Explore electronics, accessories, kitchen tools &amp; home essentials with free COD nationwide.
              </p>
            </div>
          ) : loadingQuote && !quote ? (
            <div className="flex items-center justify-center py-16 text-[var(--brand-ink)]/65 gap-2 text-sm">
              <Loader2 className="w-4 h-4 animate-spin" />
              Calculating prices...
            </div>
          ) : (
            <div className="space-y-3 animate-page-enter">
              {/* Animated Free Delivery & Priority Dispatch Meter */}
              <div className="rounded-2xl bg-white border border-[var(--brand-border)] p-3 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-semibold">
                  <span className="inline-flex items-center gap-1.5 text-[var(--brand-ink)]">
                    <Truck className="w-3.5 h-3.5 text-[var(--brand-gold-dark)]" />
                    {subtotalValue >= giftReadyThreshold
                      ? 'Free Delivery + Priority Packing unlocked'
                      : 'Free Delivery active across Pakistan'}
                  </span>
                  <span className="tabular-nums text-[var(--brand-accent)]">
                    {subtotalValue >= giftReadyThreshold ? '100%' : `${giftProgressPct}%`}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[var(--brand-soft)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-transform duration-500 ease-out origin-left"
                    style={{
                      background: `linear-gradient(90deg, var(--brand-gold-dark), var(--brand-accent))`,
                      transform: `scaleX(${Math.max(0.18, giftProgressPct / 100)})`,
                    }}
                  />
                </div>
              </div>

              {quoteError && (
                <div className="flex items-start gap-2 text-xs text-[#9E1255] bg-[#FCE6F0] rounded-xl px-3.5 py-3">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{quoteError}</span>
                </div>
              )}

              {(quote?.items || []).map((it) => (
                <div
                  key={it.productId}
                  className="flex gap-3 p-3 rounded-2xl bg-white border border-[var(--brand-border)] card-lift"
                >
                  <SmartImage
                    src={it.image}
                    alt={it.title}
                    className="w-20 h-20 rounded-xl shrink-0 bg-[var(--brand-soft)]"
                  />
                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-[var(--brand-ink)] line-clamp-2 leading-snug">
                          {it.title}
                        </p>
                        <button
                          type="button"
                          aria-label={`Remove ${it.title}`}
                          onClick={() => onRemoveItem(it.productId)}
                          className="text-[var(--brand-ink)]/40 hover:text-[var(--brand-accent)] p-1 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-xs tabular-nums">
                        <span className="font-semibold text-[var(--brand-ink)]">{formatPKR(it.unitPrice)}</span>
                        {it.hasDiscount && (
                          <span className="text-[var(--brand-ink)]/40 line-through">
                            {formatPKR(it.originalPrice)}
                          </span>
                        )}
                      </div>
                      {!it.available && it.error && (
                        <p className="text-[11px] font-medium text-[#9E1255] mt-1">{it.error}</p>
                      )}
                    </div>

                    <div className="mt-2 flex items-center justify-between">
                      <div className="inline-flex items-center rounded-full border border-[var(--brand-border)] bg-[var(--brand-canvas)]">
                        <button
                          type="button"
                          aria-label="Decrease quantity"
                          onClick={() => {
                            if (it.quantity <= 1) onRemoveItem(it.productId);
                            else onUpdateQty(it.productId, it.quantity - 1);
                          }}
                          className="w-8 h-8 flex items-center justify-center text-[var(--brand-ink)] hover:text-[var(--brand-accent)] cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-7 text-center text-xs font-semibold tabular-nums">
                          {it.quantity}
                        </span>
                        <button
                          type="button"
                          aria-label="Increase quantity"
                          disabled={it.stock > 0 && it.quantity >= it.stock}
                          onClick={() => onUpdateQty(it.productId, it.quantity + 1)}
                          className="w-8 h-8 flex items-center justify-center text-[var(--brand-ink)] hover:text-[var(--brand-accent)] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <span className="text-sm font-bold text-[var(--brand-ink)] tabular-nums">
                        {formatPKR(it.lineTotal)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Drawer Footer with Promo Code & Server-Calculated Totals */}
        {step !== 'confirmed' && items.length > 0 && (
          <div className="px-5 py-4 bg-white border-t border-[var(--brand-border)] space-y-3">
            {/* Promo Coupon Input */}
            <div className="space-y-1">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Tag className="w-3.5 h-3.5 text-[var(--brand-ink)]/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    maxLength={30}
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
                    placeholder="Promo code (optional)"
                    className="w-full h-9 pl-8 pr-3 rounded-xl bg-[var(--brand-canvas)] border border-[var(--brand-border)] text-xs font-semibold uppercase tracking-wide focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]"
                  />
                </div>
                {appliedCoupon ? (
                  <button
                    type="button"
                    onClick={() => {
                      setAppliedCoupon('');
                      setCouponInput('');
                    }}
                    className="h-9 px-3 rounded-xl border border-[var(--brand-border)] text-xs font-semibold text-[#9E1255] hover:bg-[#FCE6F0] cursor-pointer"
                  >
                    Remove
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!couponInput.trim() || loadingQuote}
                    onClick={() => setAppliedCoupon(couponInput.trim().toUpperCase())}
                    className="h-9 px-3.5 rounded-xl text-white text-xs font-semibold cursor-pointer disabled:opacity-45"
                    style={{ backgroundColor: 'var(--brand-deep)' }}
                  >
                    Apply
                  </button>
                )}
              </div>
              {appliedCoupon && quote?.couponError && (
                <p className="text-[11px] font-medium text-[#9E1255]">{quote.couponError}</p>
              )}
              {quote?.couponCode && (quote.couponDiscount || 0) > 0 && (
                <p className="text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-1">
                  <Check className="w-3 h-3" />
                  {quote.couponCode} applied — saved {formatPKR(quote.couponDiscount || 0)}!
                </p>
              )}
            </div>

            {quote && (
              <div className="space-y-1.5 text-sm tabular-nums">
                <div className="flex justify-between text-[var(--brand-ink)]/75">
                  <span>Subtotal</span>
                  <span>{formatPKR(quote.subtotal)}</span>
                </div>
                {quote.discount > 0 && (
                  <div className="flex justify-between text-[var(--brand-accent)] font-medium">
                    <span>
                      Discount{quote.couponCode ? ` (${quote.couponCode})` : ''}
                    </span>
                    <span>-{formatPKR(quote.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-[var(--brand-ink)]/80">
                  <span className="inline-flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 text-[var(--brand-gold-dark)]" />
                    Delivery
                  </span>
                  <span className="font-semibold text-[var(--brand-gold-dark)]">Free</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-[var(--brand-border)] text-base font-bold text-[var(--brand-ink)]">
                  <span>Total (COD)</span>
                  <span>{formatPKR(quote.total)}</span>
                </div>
              </div>
            )}

            {step === 'cart' ? (
              <button
                type="button"
                disabled={loadingQuote || !quote || quote.hasIssues || quote.items.length === 0}
                onClick={() => setStep('checkout')}
                className="w-full h-12 rounded-full theme-accent-btn disabled:opacity-45 font-semibold text-sm transition-all active:scale-[0.98] cursor-pointer disabled:cursor-not-allowed"
              >
                {loadingQuote ? 'Updating totals...' : 'Proceed to Checkout'}
              </button>
            ) : (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setFormError(null);
                    setStep('cart');
                  }}
                  className="h-12 px-5 rounded-full border border-[var(--brand-border)] text-sm font-semibold text-[var(--brand-ink)] hover:bg-[var(--brand-soft)] cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  form="tafnoor-checkout-form"
                  disabled={submitting || !quote || quote.hasIssues}
                  className="flex-1 h-12 rounded-full theme-accent-btn disabled:opacity-45 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer disabled:cursor-not-allowed"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  {submitting ? 'Placing Order...' : 'Place Order (COD)'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
