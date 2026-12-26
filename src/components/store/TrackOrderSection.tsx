import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  MessageCircle,
  Package,
  Search,
  Truck,
} from 'lucide-react';
import type { CustomerProfile, OrderStatus, StoreSettings, TrackedOrder } from '../../types';
import { buildWhatsAppUrl, formatPKR, formatPKTDateTime } from '../../lib/format';
import { SmartImage } from '../SmartImage';

interface TrackOrderSectionProps {
  settings: StoreSettings;
  customer?: CustomerProfile | null;
  initialOrderNumber?: string;
}

const TIMELINE: OrderStatus[] = [
  'New',
  'Confirmed',
  'Packed',
  'Out for Delivery',
  'Delivered',
];

export function TrackOrderSection({
  settings,
  customer = null,
  initialOrderNumber = '',
}: TrackOrderSectionProps) {
  const [orderNumber, setOrderNumber] = useState(initialOrderNumber);
  const [phone, setPhone] = useState(customer?.phone || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tracked, setTracked] = useState<TrackedOrder | null>(null);
  const [copiedTrack, setCopiedTrack] = useState(false);

  useEffect(() => {
    if (initialOrderNumber) {
      setOrderNumber(initialOrderNumber);
    }
  }, [initialOrderNumber]);

  async function handleCopyTracking(num: string) {
    try {
      await navigator.clipboard.writeText(num);
      setCopiedTrack(true);
      window.setTimeout(() => setCopiedTrack(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  useEffect(() => {
    if (!customer) return;
    setPhone((prev) => prev || customer.phone);
  }, [customer]);

  async function handleLookup(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setTracked(null);
    setLoading(true);
    try {
      const res = await fetch('/api/orders/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderNumber: orderNumber.trim(), phone: phone.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Order not found.');
        return;
      }
      setTracked(data.order as TrackedOrder);
    } catch {
      setError('Network error while checking order status.');
    } finally {
      setLoading(false);
    }
  }

  const currentIdx = tracked ? TIMELINE.indexOf(tracked.status) : -1;

  return (
    <section className="max-w-3xl mx-auto px-4 md:px-8 py-10 md:py-16 animate-settle space-y-8">
      <div className="text-center space-y-2">
        <p className="text-xs font-semibold text-[#C2186A]">Live order updates</p>
        <h1 className="font-display text-3xl md:text-4xl font-bold text-[#280726]">
          Track Your Order
        </h1>
        <p className="text-sm md:text-[15px] text-[#3B0D38]/70 max-w-lg mx-auto">
          Enter your order number (for example <strong>TC-1001</strong>) and the mobile number used at checkout to check your parcel status.
        </p>
      </div>

      <form
        onSubmit={handleLookup}
        className="bg-white rounded-3xl border border-[#3B0D38]/10 p-5 md:p-7 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
      >
        <div className="sm:col-span-5">
          <label htmlFor="tr-num" className="block text-xs font-semibold text-[#3B0D38] mb-1">
            Order Number *
          </label>
          <input
            id="tr-num"
            type="text"
            required
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value)}
            placeholder="TC-1001"
            className="w-full h-11 px-3.5 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
          />
        </div>
        <div className="sm:col-span-4">
          <label htmlFor="tr-phone" className="block text-xs font-semibold text-[#3B0D38] mb-1">
            Mobile Number *
          </label>
          <input
            id="tr-phone"
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="03XX XXXXXXX"
            className="w-full h-11 px-3.5 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="sm:col-span-3 h-11 px-5 rounded-full bg-[#3B0D38] hover:bg-[#C2186A] text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          Check
        </button>
      </form>

      {error && (
        <div className="flex items-start gap-2 rounded-2xl bg-[#FCE6F0] text-[#9E1255] text-sm px-4 py-3.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {tracked && (
        <div className="bg-white rounded-3xl border border-[#3B0D38]/10 p-6 md:p-8 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#280726] tabular-nums">
                {tracked.orderNumber}
              </h2>
              <p className="text-xs text-[#3B0D38]/60 mt-0.5">
                {tracked.customerName} · {tracked.city} · Placed {formatPKTDateTime(tracked.createdAt)}
              </p>
            </div>
            <span className="px-3.5 py-1.5 rounded-full bg-[#FEF3D9] text-[#280726] text-xs font-semibold">
              {tracked.status}
            </span>
          </div>

          {tracked.status === 'Cancelled' ? (
            <div className="rounded-2xl bg-stone-100 text-stone-800 px-4 py-3 text-sm">
              This order was cancelled. If you believe this was a mistake, please message us on WhatsApp.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
              {TIMELINE.map((step, idx) => {
                const done = idx <= currentIdx;
                return (
                  <div
                    key={step}
                    className={`rounded-2xl p-3 text-center border text-xs font-semibold transition-colors ${
                      done
                        ? 'bg-[#3B0D38] text-white border-[#3B0D38]'
                        : 'bg-[#FAF5F8] text-[#3B0D38]/45 border-[#3B0D38]/10'
                    }`}
                  >
                    <div className="flex justify-center mb-1">
                      {idx === 4 ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : idx === 3 ? (
                        <Truck className="w-4 h-4" />
                      ) : (
                        <Package className="w-4 h-4" />
                      )}
                    </div>
                    {step}
                  </div>
                );
              })}
            </div>
          )}

          {(tracked.courierName || tracked.trackingNumber) && (
            <div className="rounded-2xl bg-[#FAF5F8] border border-[#3B0D38]/10 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="inline-flex items-center gap-2 text-[#3B0D38]">
                <Truck className="w-4 h-4 text-[#C97D06] shrink-0" />
                <span>
                  Courier: <strong className="text-[#280726]">{tracked.courierName || 'Assigned'}</strong>
                  {tracked.trackingNumber ? (
                    <>
                      {' · Tracking #: '}
                      <strong className="text-[#280726] tabular-nums">{tracked.trackingNumber}</strong>
                    </>
                  ) : null}
                </span>
              </div>
              {tracked.trackingNumber && (
                <button
                  type="button"
                  onClick={() => handleCopyTracking(tracked.trackingNumber || '')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[#3B0D38]/15 font-semibold text-[#3B0D38] hover:bg-[#FCE6F0] cursor-pointer"
                >
                  {copiedTrack ? <Check className="w-3 h-3 text-emerald-700" /> : <Copy className="w-3 h-3" />}
                  {copiedTrack ? 'Copied' : 'Copy'}
                </button>
              )}
            </div>
          )}

          <ul className="divide-y divide-[#3B0D38]/8">
            {tracked.items.map((it, i) => (
              <li key={`${it.productTitle}-${i}`} className="py-3 flex items-center gap-3">
                <SmartImage
                  src={it.productImage}
                  alt={it.productTitle}
                  className="w-12 h-12 rounded-xl shrink-0 bg-[#F6EFF3]"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-[#280726] truncate">{it.productTitle}</p>
                  <p className="text-xs text-[#3B0D38]/60 tabular-nums">
                    {it.quantity} × {formatPKR(it.unitPrice)}
                  </p>
                </div>
                <span className="text-sm font-semibold tabular-nums text-[#280726]">
                  {formatPKR(it.lineTotal)}
                </span>
              </li>
            ))}
          </ul>

          <div className="pt-3 border-t border-[#3B0D38]/10 flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm tabular-nums">
              <span className="text-[#3B0D38]/65">Total (Free COD): </span>
              <strong className="text-[#3B0D38] text-base">{formatPKR(tracked.total)}</strong>
            </div>
            <a
              href={buildWhatsAppUrl(
                settings.whatsappLink,
                `Assalam-o-Alaikum ${settings.storeName}, I need an update on my order ${tracked.orderNumber}.`
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="h-10 px-4 rounded-full bg-[#C2186A] hover:bg-[#9E1255] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <MessageCircle className="w-4 h-4" />
              Ask on WhatsApp
            </a>
          </div>
        </div>
      )}
    </section>
  );
}
