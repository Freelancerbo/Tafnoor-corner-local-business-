import { useEffect } from 'react';
import {
  ArrowRight,
  CreditCard,
  Headset,
  History,
  Info,
  MessageCircle,
  PackageCheck,
  Search,
  ShoppingBag,
  Sparkles,
  Store,
  Truck,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import type { Category, CustomerProfile, StoreSettings } from '../../types';
import { buildWhatsAppUrl } from '../../lib/format';

export type MenuDestination =
  | 'products'
  | 'orders'
  | 'payment'
  | 'cart'
  | 'delivery'
  | 'history'
  | 'owner'
  | 'about'
  | 'contact'
  | 'ai'
  | 'guide'
  | 'reviews'
  | 'faq'
  | 'request';

interface StoreMenuDrawerProps {
  open: boolean;
  activePage: string;
  settings: StoreSettings;
  categories: Category[];
  productsCount: number;
  cartCount: number;
  historyCount: number;
  savedCount: number;
  customer: CustomerProfile | null;
  onClose: () => void;
  onNavigate: (dest: MenuDestination) => void;
  onSelectCategory: (slug: string) => void;
  onOpenSearch: () => void;
  onOpenLogin?: () => void;
}

export function StoreMenuDrawer({
  open,
  activePage,
  settings,
  categories,
  productsCount,
  cartCount,
  historyCount,
  savedCount,
  customer,
  onClose,
  onNavigate,
  onSelectCategory,
  onOpenSearch,
  onOpenLogin,
}: StoreMenuDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const primaryItems: Array<{
    id: MenuDestination;
    num: string;
    label: string;
    sub: string;
    icon: typeof Store;
    activeMatch: string[];
    meta?: string;
  }> = [
    {
      id: 'products',
      num: '01',
      label: 'Products',
      sub: 'Browse all departments',
      icon: Store,
      activeMatch: ['home'],
      meta: productsCount > 0 ? `${productsCount}` : `${categories.length} depts`,
    },
    {
      id: 'orders',
      num: '02',
      label: 'Orders',
      sub: 'Track live parcel status',
      icon: PackageCheck,
      activeMatch: ['track'],
    },
    {
      id: 'payment',
      num: '03',
      label: 'Payment',
      sub: 'Cash on Delivery & PKR billing',
      icon: CreditCard,
      activeMatch: ['payment'],
    },
    {
      id: 'cart',
      num: '04',
      label: 'Cart / Bag',
      sub: 'Review selected items',
      icon: ShoppingBag,
      activeMatch: [],
      meta: `${cartCount}`,
    },
    {
      id: 'delivery',
      num: '05',
      label: 'Delivery',
      sub: 'Free nationwide shipping info',
      icon: Truck,
      activeMatch: ['delivery'],
    },
    {
      id: 'history',
      num: '06',
      label: 'History',
      sub: 'Recent orders, viewed & saved',
      icon: History,
      activeMatch: ['history'],
      meta: historyCount + savedCount > 0 ? `${historyCount + savedCount}` : undefined,
    },
    {
      id: 'owner',
      num: '07',
      label: 'Owner Details',
      sub: 'Meet founder & store info',
      icon: UserCheck,
      activeMatch: ['owner'],
    },
    {
      id: 'about',
      num: '08',
      label: 'About Store',
      sub: 'Our story & quality promise',
      icon: Info,
      activeMatch: ['about'],
    },
    {
      id: 'contact',
      num: '09',
      label: 'Contact Store Admin',
      sub: `WhatsApp & email care`,
      icon: Headset,
      activeMatch: ['contact'],
    },
  ];

  const secondaryItems: Array<{ id: MenuDestination; label: string }> = [
    { id: 'ai', label: 'AI Helper' },
    { id: 'guide', label: '2027 Guide' },
    { id: 'request', label: 'Request Item' },
    { id: 'reviews', label: 'Reviews' },
    { id: 'faq', label: 'FAQ' },
  ];

  const waUrl = buildWhatsAppUrl(
    settings.whatsappLink,
    `Assalam-o-Alaikum ${settings.storeName}! I need help from the store menu.`
  );

  return (
    <div
      id="tafnoor-nav-drawer"
      className="fixed inset-0 z-50 flex"
      role="dialog"
      aria-modal="true"
      aria-label="Store navigation menu"
    >
      {/* Dimmed Backdrop */}
      <button
        type="button"
        aria-label="Close navigation menu"
        onClick={onClose}
        className="fixed inset-0 bg-black/50 backdrop-blur-[2px] animate-backdrop-fade cursor-pointer"
      />

      {/* Slide-out Luxury Navigation Panel */}
      <aside className="relative z-10 w-[86vw] max-w-[390px] h-full flex flex-col bg-[var(--brand-surface)] text-[var(--brand-ink)] shadow-2xl animate-drawer-left border-r border-[var(--brand-border)]">
        {/* Theme-Matched Deep Header */}
        <div className="royal-hero-surface text-white px-5 pt-5 pb-4 border-b border-white/10 shrink-0">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="font-display text-2xl font-semibold tracking-tight leading-none text-white truncate">
                {settings.storeName}
              </p>
              <p className="text-xs text-[var(--brand-gold)] mt-1.5 truncate">
                {settings.tagline}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close menu"
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSearch();
              }}
              className="flex-1 h-9 px-3 rounded-lg bg-white/10 hover:bg-white/18 text-white/85 text-xs flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 text-[var(--brand-gold)] shrink-0" />
              <span className="truncate">Search store...</span>
            </button>
            {onOpenLogin && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenLogin();
                }}
                className="h-9 px-3 rounded-lg bg-white/10 hover:bg-white/18 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                <User className="w-3.5 h-3.5 text-[var(--brand-gold)]" />
                <span className="max-w-[78px] truncate">
                  {customer ? customer.name.split(/\s+/)[0] : 'Sign In'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Matching Top-Left Animated Toggle Bar to Close Menu */}
        <div className="px-4 h-9 border-b border-[var(--brand-border)] bg-[var(--brand-canvas)] flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="inline-flex items-center gap-2.5 h-7 px-2 -ml-2 rounded-lg bg-[var(--brand-accent)] text-white transition-opacity hover:opacity-90 cursor-pointer whitespace-nowrap"
          >
            <span className="flex flex-col justify-center items-center w-[18px] h-[14px] relative" aria-hidden="true">
              <span className="hamburger-bar absolute translate-y-0 rotate-45" />
              <span className="hamburger-bar absolute opacity-0 scale-x-50" />
              <span className="hamburger-bar absolute translate-y-0 -rotate-45" />
            </span>
            <span className="text-xs font-semibold tracking-wide">Close Menu</span>
          </button>
          <span className="text-[11px] text-[var(--brand-ink)]/50">Esc to close</span>
        </div>

        {/* Scrollable Editorial Menu List */}
        <div className="flex-1 overflow-y-auto px-4 py-4">
          <p className="px-2 pb-2 text-[11px] font-semibold tracking-[0.06em] uppercase text-[var(--brand-ink)]/45">
            Store Menu
          </p>

          <nav aria-label="Main store menu" className="divide-y divide-[var(--brand-border)]">
            {primaryItems.map((item) => {
              const Icon = item.icon;
              const isActive = item.activeMatch.includes(activePage);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigate(item.id);
                  }}
                  className={`group w-full px-2.5 py-3 flex items-center gap-3.5 text-left transition-colors rounded-lg cursor-pointer ${
                    isActive
                      ? 'bg-[var(--brand-accent-soft)]/70 text-[var(--brand-accent)]'
                      : 'hover:bg-[var(--brand-soft)]/80 text-[var(--brand-ink)]'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                      isActive
                        ? 'bg-[var(--brand-accent)] text-white'
                        : 'bg-[var(--brand-soft)] text-[var(--brand-ink)]/75 group-hover:bg-[var(--brand-deep)] group-hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4" strokeWidth={1.9} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-[11px] tabular-nums opacity-50 font-medium">
                        {item.num}.
                      </span>
                      <span className="text-[14px] font-semibold truncate">{item.label}</span>
                    </div>
                    <p
                      className={`text-[12px] truncate ${
                        isActive ? 'text-[var(--brand-accent)]/80' : 'text-[var(--brand-ink)]/55'
                      }`}
                    >
                      {item.sub}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {item.meta && (
                      <span className="text-xs font-semibold tabular-nums text-[var(--brand-ink)]/60">
                        {item.meta}
                      </span>
                    )}
                    <ArrowRight className="w-3.5 h-3.5 opacity-40 transition-transform group-hover:translate-x-0.5 group-hover:opacity-80" />
                  </div>
                </button>
              );
            })}
          </nav>

          {/* Quick Departments Jump */}
          {categories.length > 0 && (
            <div className="mt-6 pt-5 border-t border-[var(--brand-border)]">
              <p className="px-2 pb-2.5 text-[11px] font-semibold tracking-[0.06em] uppercase text-[var(--brand-ink)]/45">
                Departments
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {categories.slice(0, 6).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectCategory(cat.slug);
                    }}
                    className="px-2.5 py-2 text-left text-xs font-medium text-[var(--brand-ink)]/80 hover:text-[var(--brand-accent)] hover:bg-[var(--brand-soft)]/70 rounded-lg transition-colors truncate cursor-pointer"
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Secondary Discover Links */}
          <div className="mt-5 pt-4 border-t border-[var(--brand-border)]">
            <p className="px-2 pb-2 text-[11px] font-semibold tracking-[0.06em] uppercase text-[var(--brand-ink)]/45">
              More
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-2 px-2">
              {secondaryItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigate(item.id);
                  }}
                  className="text-xs font-medium text-[var(--brand-ink)]/70 hover:text-[var(--brand-accent)] transition-colors cursor-pointer inline-flex items-center gap-1"
                >
                  {item.id === 'ai' && <Sparkles className="w-3 h-3 text-[var(--brand-gold-dark)]" />}
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Sticky Bottom Care Bar */}
        <div className="shrink-0 p-4 border-t border-[var(--brand-border)] bg-[var(--brand-canvas)]">
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full h-11 rounded-full theme-accent-btn text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <MessageCircle className="w-4 h-4" />
            <span className="tabular-nums">WhatsApp Store · {settings.whatsappDisplay}</span>
          </a>
          <p className="text-center text-[11px] text-[var(--brand-ink)]/50 mt-2">
            {settings.city} · Free Cash on Delivery
          </p>
        </div>
      </aside>
    </div>
  );
}
