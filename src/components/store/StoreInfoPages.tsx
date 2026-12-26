import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Banknote,
  Check,
  Clock,
  Copy,
  CreditCard,
  Headset,
  Heart,
  History,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquarePlus,
  PackageCheck,
  Phone,
  ShieldCheck,
  Tag,
  Trash2,
  Truck,
  UserCheck,
} from 'lucide-react';
import type { Product, StoreSettings } from '../../types';
import { buildWhatsAppUrl, formatPKR, formatPKTDateTime } from '../../lib/format';
import { SmartImage } from '../SmartImage';

export interface LocalOrderSummary {
  orderNumber: string;
  total: number;
  itemsCount: number;
  city: string;
  status: string;
  createdAt: string;
}

const OWNER_EMAIL = 'workerst6@gmail.com';
const OWNER_NAME = 'Tafseer Haider';

/* 1. PAYMENT & COD GUIDE */
export function PaymentInfoSection({
  settings,
  onStartShopping,
  onOpenCart,
}: {
  settings: StoreSettings;
  onStartShopping: () => void;
  onOpenCart: () => void;
}) {
  const waUrl = buildWhatsAppUrl(
    settings.whatsappLink,
    `Assalam-o-Alaikum ${settings.storeName}, I have a question about payment / Cash on Delivery.`
  );

  return (
    <section className="max-w-5xl mx-auto px-4 md:px-8 py-10 md:py-16 space-y-12 animate-settle">
      <div className="space-y-3 max-w-2xl">
        <p className="text-xs uppercase tracking-[0.09em] font-semibold theme-accent-text">
          Transparent Billing · PKR Only
        </p>
        <h1 className="font-display text-[clamp(2rem,4vw,3rem)] font-semibold leading-[1.1] text-[var(--brand-ink)] [text-wrap:balance]">
          Simple Cash on Delivery, zero advance needed.
        </h1>
        <p className="text-[15px] text-[var(--brand-ink)]/70 leading-relaxed">
          Every order at {settings.storeName} is billed transparently in Pakistani Rupees. You never need a credit card or advance bank transfer to place an order.
        </p>
      </div>

      {/* Primary Payment Card */}
      <div className="royal-hero-surface text-white rounded-3xl p-7 md:p-10 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
        <div className="md:col-span-8 space-y-3">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--brand-gold)]">
            <Banknote className="w-4 h-4" />
            <span>Active Payment Method</span>
          </div>
          <h2 className="font-display text-2xl md:text-3xl font-semibold text-white">
            Cash on Delivery (COD)
          </h2>
          <p className="text-sm md:text-[15px] text-white/78 leading-relaxed max-w-xl">
            Inspect your parcel confirmation with us on WhatsApp, receive delivery at your doorstep anywhere in Pakistan, and pay the exact PKR total directly to the courier rider.
          </p>
        </div>
        <div className="md:col-span-4 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onOpenCart}
            className="h-11 px-5 rounded-full theme-accent-btn text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            Open My Bag
            <ArrowRight className="w-4 h-4" />
          </button>
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="h-11 px-5 rounded-full border border-white/25 hover:border-[var(--brand-gold)] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
          >
            <MessageCircle className="w-4 h-4 text-[var(--brand-gold)]" />
            Ask on WhatsApp
          </a>
        </div>
      </div>

      {/* Clean 3-column Billing Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 border-t border-[var(--brand-border)] pt-8">
        <div className="space-y-2">
          <CreditCard className="w-5 h-5 theme-accent-text" />
          <h3 className="font-display text-lg font-semibold text-[var(--brand-ink)]">No Hidden Charges</h3>
          <p className="text-sm text-[var(--brand-ink)]/68 leading-relaxed">
            The PKR amount shown in your cart and checkout receipt is the exact price you pay — no extra tax or packing fee.
          </p>
        </div>
        <div className="space-y-2">
          <Tag className="w-5 h-5 text-[var(--brand-gold-dark)]" />
          <h3 className="font-display text-lg font-semibold text-[var(--brand-ink)]">Promo Coupons Supported</h3>
          <p className="text-sm text-[var(--brand-ink)]/68 leading-relaxed">
            Have a valid discount code from our store? Apply it inside the checkout bag to reduce your total before confirming.
          </p>
        </div>
        <div className="space-y-2">
          <ShieldCheck className="w-5 h-5 theme-accent-text" />
          <h3 className="font-display text-lg font-semibold text-[var(--brand-ink)]">Bank / Wallet Transfer</h3>
          <p className="text-sm text-[var(--brand-ink)]/68 leading-relaxed">
            Prefer EasyPaisa, JazzCash, or bank transfer for a gift order? Message us on WhatsApp and we will share verified details directly.
          </p>
        </div>
      </div>

      <div className="pt-2">
        <button
          type="button"
          onClick={onStartShopping}
          className="h-11 px-6 rounded-full text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          style={{ backgroundColor: 'var(--brand-deep)' }}
        >
          Browse Products
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </section>
  );
}

/* 2. DELIVERY & SHIPPING */
export function DeliveryInfoSection({
  settings,
  onTrackOrder,
  onOpenFaq,
}: {
  settings: StoreSettings;
  onTrackOrder: () => void;
  onOpenFaq: () => void;
}) {
  const timelines = [
    {
      num: '01.',
      zone: 'Gujrat & Nearby Areas',
      time: '1–2 Working Days',
      detail: 'Dispatched directly from our table in Gujrat after hand inspection.',
    },
    {
      num: '02.',
      zone: 'Lahore, Islamabad, Rawalpindi, Faisalabad',
      time: '2–3 Working Days',
      detail: 'Fast tracked courier delivery with SMS & WhatsApp updates.',
    },
    {
      num: '03.',
      zone: 'Karachi, Multan, Peshawar & All Pakistan',
      time: '3–4 Working Days',
      detail: 'Reliable nationwide parcel coverage with free Cash on Delivery.',
    },
  ];

  return (
    <section className="max-w-5xl mx-auto px-4 md:px-8 py-10 md:py-16 space-y-12 animate-settle">
      <div className="space-y-3 max-w-2xl">
        <p className="text-xs uppercase tracking-[0.09em] font-semibold theme-accent-text">
          Nationwide Shipping
        </p>
        <h1 className="font-display text-[clamp(2rem,4vw,3rem)] font-semibold leading-[1.1] text-[var(--brand-ink)] [text-wrap:balance]">
          {settings.deliveryText}.
        </h1>
        <p className="text-[15px] text-[var(--brand-ink)]/70 leading-relaxed">
          Every parcel leaves {settings.city} securely wrapped and checked before handoff to the courier.
        </p>
      </div>

      {/* Editorial Timeline Ledger */}
      <div className="bg-[var(--brand-surface)] rounded-3xl border border-[var(--brand-border)] divide-y divide-[var(--brand-border)] px-6 md:px-8">
        {timelines.map((row) => (
          <div
            key={row.num}
            className="py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-4">
              <span className="font-display text-xl italic text-[var(--brand-gold-dark)] tabular-nums shrink-0">
                {row.num}
              </span>
              <div>
                <h2 className="font-display text-lg font-semibold text-[var(--brand-ink)]">
                  {row.zone}
                </h2>
                <p className="text-sm text-[var(--brand-ink)]/65 mt-0.5">{row.detail}</p>
              </div>
            </div>
            <div className="inline-flex items-center gap-1.5 text-sm font-semibold theme-accent-text tabular-nums shrink-0 pl-9 sm:pl-0">
              <Clock className="w-4 h-4" />
              {row.time}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="space-y-2">
          <Truck className="w-5 h-5 theme-accent-text" />
          <h3 className="font-semibold text-[15px] text-[var(--brand-ink)]">Free Shipping Everywhere</h3>
          <p className="text-sm text-[var(--brand-ink)]/68 leading-relaxed">
            Zero shipping charges on standard Cash on Delivery orders across Pakistan.
          </p>
        </div>
        <div className="space-y-2">
          <ShieldCheck className="w-5 h-5 text-[var(--brand-gold-dark)]" />
          <h3 className="font-semibold text-[15px] text-[var(--brand-ink)]">24-Hour Damage Support</h3>
          <p className="text-sm text-[var(--brand-ink)]/68 leading-relaxed">
            If anything arrives damaged or incorrect, share a photo on WhatsApp within 24 hours for a fast resolution.
          </p>
        </div>
        <div className="space-y-2">
          <PackageCheck className="w-5 h-5 theme-accent-text" />
          <h3 className="font-semibold text-[15px] text-[var(--brand-ink)]">Live Parcel Tracking</h3>
          <p className="text-sm text-[var(--brand-ink)]/68 leading-relaxed">
            Use your order number and mobile number anytime to see live dispatch &amp; courier progress.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onTrackOrder}
          className="h-11 px-6 rounded-full theme-accent-btn text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
        >
          <PackageCheck className="w-4 h-4" />
          Track Your Order
        </button>
        <button
          type="button"
          onClick={onOpenFaq}
          className="h-11 px-6 rounded-full border border-[var(--brand-border)] hover:border-[var(--brand-accent)] text-[var(--brand-ink)] text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
        >
          Read Delivery FAQ
        </button>
      </div>
    </section>
  );
}

/* 3. REAL SHOPPING & ORDER HISTORY */
export function HistorySection({
  orderHistory,
  recentlyViewed,
  savedProducts,
  onTrackOrderNumber,
  onSelectProduct,
  onClearOrders,
  onClearRecent,
  onStartShopping,
}: {
  orderHistory: LocalOrderSummary[];
  recentlyViewed: Product[];
  savedProducts: Product[];
  onTrackOrderNumber: (orderNumber: string) => void;
  onSelectProduct: (product: Product) => void;
  onClearOrders: () => void;
  onClearRecent: () => void;
  onStartShopping: () => void;
}) {
  return (
    <section className="max-w-6xl mx-auto px-4 md:px-8 py-10 md:py-16 space-y-12 animate-settle">
      <div className="space-y-2 max-w-2xl">
        <p className="text-xs uppercase tracking-[0.09em] font-semibold theme-accent-text">
          Your Activity on This Device
        </p>
        <h1 className="font-display text-[clamp(2rem,4vw,3rem)] font-semibold leading-[1.1] text-[var(--brand-ink)]">
          Orders &amp; Browsing History
        </h1>
        <p className="text-sm md:text-[15px] text-[var(--brand-ink)]/68 leading-relaxed">
          Quickly revisit orders placed from this browser, items you viewed recently, and pieces saved for later.
        </p>
      </div>

      {/* Placed Orders on this device */}
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--brand-border)] pb-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 theme-accent-text" />
            <h2 className="font-display text-xl font-semibold text-[var(--brand-ink)]">
              Order History
            </h2>
            <span className="text-xs text-[var(--brand-ink)]/50 tabular-nums">
              ({orderHistory.length})
            </span>
          </div>
          {orderHistory.length > 0 && (
            <button
              type="button"
              onClick={onClearOrders}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--brand-ink)]/55 hover:text-red-600 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </button>
          )}
        </div>

        {orderHistory.length === 0 ? (
          <div className="py-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--brand-border)]">
            <p className="text-sm text-[var(--brand-ink)]/65">
              No orders placed from this browser yet. Once you place an order, its receipt number will appear here automatically.
            </p>
            <button
              type="button"
              onClick={onStartShopping}
              className="h-10 px-5 rounded-full text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              style={{ backgroundColor: 'var(--brand-deep)' }}
            >
              Shop Store
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[var(--brand-border)] bg-[var(--brand-surface)] border border-[var(--brand-border)] rounded-2xl px-5">
            {orderHistory.map((ord) => (
              <div
                key={ord.orderNumber}
                className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-mono font-bold text-[var(--brand-ink)] tabular-nums">
                      {ord.orderNumber}
                    </span>
                    <span aria-hidden="true" className="text-[var(--brand-ink)]/25">·</span>
                    <span className="font-semibold theme-accent-text">{ord.status}</span>
                    <span aria-hidden="true" className="text-[var(--brand-ink)]/25">·</span>
                    <span className="text-[var(--brand-ink)]/60">{ord.city}</span>
                  </div>
                  <p className="text-xs text-[var(--brand-ink)]/55 tabular-nums">
                    {formatPKTDateTime(ord.createdAt)} · {ord.itemsCount}{' '}
                    {ord.itemsCount === 1 ? 'item' : 'items'}
                  </p>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <span className="font-semibold text-[var(--brand-ink)] tabular-nums">
                    {formatPKR(ord.total)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onTrackOrderNumber(ord.orderNumber)}
                    className="h-9 px-4 rounded-full border border-[var(--brand-border)] hover:border-[var(--brand-accent)] text-xs font-semibold text-[var(--brand-ink)] hover:text-[var(--brand-accent)] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Track Live
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recently Viewed Products */}
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--brand-border)] pb-3">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[var(--brand-gold-dark)]" />
            <h2 className="font-display text-xl font-semibold text-[var(--brand-ink)]">
              Recently Viewed
            </h2>
            <span className="text-xs text-[var(--brand-ink)]/50 tabular-nums">
              ({recentlyViewed.length})
            </span>
          </div>
          {recentlyViewed.length > 0 && (
            <button
              type="button"
              onClick={onClearRecent}
              className="text-xs font-medium text-[var(--brand-ink)]/55 hover:text-[var(--brand-accent)] cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        {recentlyViewed.length === 0 ? (
          <p className="text-sm text-[var(--brand-ink)]/60 py-2">
            Products you open will appear here for quick access.
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
            {recentlyViewed.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectProduct(item)}
                className="group text-left bg-[var(--brand-surface)] rounded-2xl border border-[var(--brand-border)] p-2 hover:border-[var(--brand-accent)]/50 transition-all card-lift cursor-pointer"
              >
                <div className="aspect-square rounded-xl overflow-hidden bg-[var(--brand-soft)] mb-2">
                  <SmartImage
                    src={item.images[0]}
                    alt={item.title}
                    fallbackLabel={item.title}
                    className="w-full h-full group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <p className="text-xs font-semibold text-[var(--brand-ink)] line-clamp-1">
                  {item.title}
                </p>
                <p className="text-xs font-bold theme-accent-text tabular-nums mt-0.5">
                  {formatPKR(item.effectivePrice)}
                </p>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Saved / Wishlist Items */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 border-b border-[var(--brand-border)] pb-3">
          <Heart className="w-4 h-4 theme-accent-text" />
          <h2 className="font-display text-xl font-semibold text-[var(--brand-ink)]">
            Saved Items
          </h2>
          <span className="text-xs text-[var(--brand-ink)]/50 tabular-nums">
            ({savedProducts.length})
          </span>
        </div>
        {savedProducts.length === 0 ? (
          <p className="text-sm text-[var(--brand-ink)]/60 py-2">
            Tap the heart icon on any product to save it here for later.
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {savedProducts.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectProduct(item)}
                className="group text-left bg-[var(--brand-surface)] rounded-2xl border border-[var(--brand-border)] p-2.5 hover:border-[var(--brand-accent)]/50 transition-all card-lift cursor-pointer"
              >
                <div className="aspect-[4/3] rounded-xl overflow-hidden bg-[var(--brand-soft)] mb-2">
                  <SmartImage
                    src={item.images[0]}
                    alt={item.title}
                    fallbackLabel={item.title}
                    className="w-full h-full group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <p className="text-sm font-semibold text-[var(--brand-ink)] line-clamp-1">
                  {item.title}
                </p>
                <p className="text-xs font-bold theme-accent-text tabular-nums mt-0.5">
                  {formatPKR(item.effectivePrice)}
                </p>
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/* 4. OWNER DETAILS */
export function OwnerDetailsSection({
  settings,
  onContactAdmin,
  onAboutStore,
}: {
  settings: StoreSettings;
  onContactAdmin: () => void;
  onAboutStore: () => void;
}) {
  const waUrl = buildWhatsAppUrl(
    settings.whatsappLink,
    `Assalam-o-Alaikum ${OWNER_NAME}! I am reaching out regarding ${settings.storeName}.`
  );

  return (
    <section className="max-w-5xl mx-auto px-4 md:px-8 py-10 md:py-16 space-y-12 animate-settle">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
        <div className="lg:col-span-5 royal-hero-surface text-white rounded-3xl p-8 md:p-10 flex flex-col justify-between gap-8">
          <div className="space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-white/12 border border-[var(--brand-gold)]/40 flex items-center justify-center font-display text-2xl font-semibold text-[var(--brand-gold)]">
              TH
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.09em] text-[var(--brand-gold)] font-semibold">
                Founder &amp; Owner
              </p>
              <h1 className="font-display text-3xl md:text-4xl font-semibold text-white mt-1">
                {OWNER_NAME}
              </h1>
              <p className="text-sm text-white/75 mt-1">{settings.storeName}</p>
            </div>
          </div>

          <div className="space-y-2.5 text-xs text-white/80 border-t border-white/12 pt-5">
            <p className="flex items-center gap-2">
              <MapPin className="w-3.5 h-3.5 text-[var(--brand-gold)] shrink-0" />
              <span>{settings.city}</span>
            </p>
            <p className="flex items-center gap-2 tabular-nums">
              <Phone className="w-3.5 h-3.5 text-[var(--brand-gold)] shrink-0" />
              <span>{settings.whatsappDisplay}</span>
            </p>
            <p className="flex items-center gap-2 truncate">
              <Mail className="w-3.5 h-3.5 text-[var(--brand-gold)] shrink-0" />
              <span className="truncate">{OWNER_EMAIL}</span>
            </p>
          </div>
        </div>

        <div className="lg:col-span-7 flex flex-col justify-center space-y-6 py-2">
          <div className="space-y-3">
            <p className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.09em] font-semibold theme-accent-text">
              <UserCheck className="w-4 h-4" />
              Personal Promise
            </p>
            <h2 className="font-display text-2xl md:text-3xl font-semibold text-[var(--brand-ink)] leading-tight [text-wrap:balance]">
              Every order is verified personally before leaving Gujrat.
            </h2>
            <p className="text-[15px] text-[var(--brand-ink)]/72 leading-relaxed">
              {settings.storeName} is proudly managed by {OWNER_NAME} from Gujrat, Punjab. Our goal is to make online shopping trustworthy for families across Pakistan — real prices in PKR, hand-checked items, zero advance payment, and direct WhatsApp care.
            </p>
          </div>

          <div className="divide-y divide-[var(--brand-border)] border-y border-[var(--brand-border)] text-sm">
            <div className="py-3 flex items-center justify-between gap-4">
              <span className="text-[var(--brand-ink)]/60">Store Name</span>
              <span className="font-semibold text-[var(--brand-ink)]">{settings.storeName}</span>
            </div>
            <div className="py-3 flex items-center justify-between gap-4">
              <span className="text-[var(--brand-ink)]/60">Dispatch Base</span>
              <span className="font-semibold text-[var(--brand-ink)]">{settings.city}</span>
            </div>
            <div className="py-3 flex items-center justify-between gap-4">
              <span className="text-[var(--brand-ink)]/60">Payment Policy</span>
              <span className="font-semibold text-[var(--brand-ink)]">Free Cash on Delivery</span>
            </div>
            <div className="py-3 flex items-center justify-between gap-4">
              <span className="text-[var(--brand-ink)]/60">Direct Support</span>
              <span className="font-semibold text-[var(--brand-ink)] tabular-nums">
                {settings.whatsappDisplay}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="h-11 px-6 rounded-full theme-accent-btn text-sm font-semibold inline-flex items-center gap-2"
            >
              <MessageCircle className="w-4 h-4" />
              Message Owner
            </a>
            <button
              type="button"
              onClick={onContactAdmin}
              className="h-11 px-5 rounded-full border border-[var(--brand-border)] hover:border-[var(--brand-accent)] text-[var(--brand-ink)] text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              Contact Admin
            </button>
            <button
              type="button"
              onClick={onAboutStore}
              className="h-11 px-4 text-sm font-semibold theme-accent-text hover:opacity-80 inline-flex items-center gap-1 cursor-pointer"
            >
              About Store
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

/* 5. CONTACT STORE ADMIN */
export function ContactAdminSection({
  settings,
  onRequestItem,
  onTrackOrder,
}: {
  settings: StoreSettings;
  onRequestItem: () => void;
  onTrackOrder: () => void;
}) {
  const [name, setName] = useState('');
  const [topic, setTopic] = useState('Order Inquiry');
  const [message, setMessage] = useState('');
  const [copiedPhone, setCopiedPhone] = useState(false);

  async function handleCopyPhone() {
    try {
      await navigator.clipboard.writeText(settings.whatsappDisplay);
      setCopiedPhone(true);
      window.setTimeout(() => setCopiedPhone(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  function handleSendWhatsApp(e: FormEvent) {
    e.preventDefault();
    const lines = [
      `Assalam-o-Alaikum ${settings.storeName} Admin!`,
      `Topic: ${topic}`,
      name.trim() ? `Name: ${name.trim()}` : '',
      message.trim() ? `Message: ${message.trim()}` : 'Please guide me regarding your store.',
    ].filter(Boolean);
    const url = buildWhatsAppUrl(settings.whatsappLink, lines.join('\n'));
    window.location.href = url;
  }

  return (
    <section className="max-w-5xl mx-auto px-4 md:px-8 py-10 md:py-16 space-y-10 animate-settle">
      <div className="space-y-2 max-w-2xl">
        <p className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.09em] font-semibold theme-accent-text">
          <Headset className="w-4 h-4" />
          Direct Store Support
        </p>
        <h1 className="font-display text-[clamp(2rem,4vw,3rem)] font-semibold leading-[1.1] text-[var(--brand-ink)]">
          Contact Store Admin
        </h1>
        <p className="text-sm md:text-[15px] text-[var(--brand-ink)]/70 leading-relaxed">
          Reach our Gujrat team directly on WhatsApp or email for order help, product questions, bulk requests, or delivery support.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Direct Channels */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-[var(--brand-surface)] rounded-2xl border border-[var(--brand-border)] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <MessageCircle className="w-5 h-5 theme-accent-text" />
                <div>
                  <p className="text-xs text-[var(--brand-ink)]/55">WhatsApp &amp; Phone</p>
                  <p className="text-base font-semibold text-[var(--brand-ink)] tabular-nums">
                    {settings.whatsappDisplay}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyPhone}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--brand-soft)] hover:opacity-85 text-xs font-medium text-[var(--brand-ink)] cursor-pointer"
              >
                {copiedPhone ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedPhone ? 'Copied' : 'Copy'}
              </button>
            </div>
            <div className="flex gap-2 pt-1">
              <a
                href={buildWhatsAppUrl(
                  settings.whatsappLink,
                  `Assalam-o-Alaikum ${settings.storeName} Admin, I need help.`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 h-10 rounded-full theme-accent-btn text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                Chat Now
              </a>
              <a
                href={`tel:${settings.whatsappDisplay}`}
                className="h-10 px-4 rounded-full border border-[var(--brand-border)] hover:border-[var(--brand-accent)] text-xs font-semibold text-[var(--brand-ink)] inline-flex items-center justify-center gap-1.5"
              >
                <Phone className="w-3.5 h-3.5" />
                Call
              </a>
            </div>
          </div>

          <a
            href={`mailto:${OWNER_EMAIL}?subject=${encodeURIComponent(`Inquiry for ${settings.storeName}`)}`}
            className="block bg-[var(--brand-surface)] rounded-2xl border border-[var(--brand-border)] hover:border-[var(--brand-accent)] p-5 transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <Mail className="w-5 h-5 text-[var(--brand-gold-dark)]" />
              <div className="min-w-0">
                <p className="text-xs text-[var(--brand-ink)]/55">Email Store Admin</p>
                <p className="text-sm font-semibold text-[var(--brand-ink)] truncate">
                  {OWNER_EMAIL}
                </p>
              </div>
            </div>
          </a>

          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              onClick={onRequestItem}
              className="inline-flex items-center gap-1.5 text-xs font-semibold theme-accent-text hover:opacity-80 cursor-pointer"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              Request a Product
            </button>
            <span aria-hidden="true" className="text-[var(--brand-ink)]/25">·</span>
            <button
              type="button"
              onClick={onTrackOrder}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-ink)]/75 hover:text-[var(--brand-accent)] cursor-pointer"
            >
              <PackageCheck className="w-3.5 h-3.5" />
              Track an Order
            </button>
          </div>
        </div>

        {/* Instant WhatsApp Message Composer */}
        <form
          onSubmit={handleSendWhatsApp}
          className="lg:col-span-7 bg-[var(--brand-surface)] rounded-3xl border border-[var(--brand-border)] p-6 md:p-7 space-y-4"
        >
          <h2 className="font-display text-xl font-semibold text-[var(--brand-ink)]">
            Send a Quick Message on WhatsApp
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="ca-name" className="block text-xs font-semibold text-[var(--brand-ink)] mb-1">
                Your Name
              </label>
              <input
                id="ca-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Ali Raza"
                className="w-full h-11 px-4 rounded-xl bg-[var(--brand-canvas)] border border-[var(--brand-border)] text-sm text-[var(--brand-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]"
              />
            </div>
            <div>
              <label htmlFor="ca-topic" className="block text-xs font-semibold text-[var(--brand-ink)] mb-1">
                Topic
              </label>
              <select
                id="ca-topic"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full h-11 px-4 rounded-xl bg-[var(--brand-canvas)] border border-[var(--brand-border)] text-sm text-[var(--brand-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)] cursor-pointer"
              >
                <option>Order Inquiry</option>
                <option>Product Availability</option>
                <option>Delivery &amp; Tracking</option>
                <option>Return / Damaged Item</option>
                <option>Bulk / Wholesale Order</option>
                <option>General Question</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="ca-msg" className="block text-xs font-semibold text-[var(--brand-ink)] mb-1">
              Message
            </label>
            <textarea
              id="ca-msg"
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write your order number or question here..."
              className="w-full p-4 rounded-xl bg-[var(--brand-canvas)] border border-[var(--brand-border)] text-sm text-[var(--brand-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)] resize-y"
            />
          </div>

          <button
            type="submit"
            className="h-11 px-6 rounded-full theme-accent-btn text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" />
            Open in WhatsApp
            <ArrowRight className="w-4 h-4" />
          </button>
          <p className="text-[11px] text-[var(--brand-ink)]/50">
            This opens your WhatsApp app directly with your pre-filled message to {settings.whatsappDisplay}.
          </p>
        </form>
      </div>
    </section>
  );
}
