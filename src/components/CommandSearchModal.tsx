import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  HelpCircle,
  MessageSquarePlus,
  PackageCheck,
  Search,
  Sparkles,
  Star,
  User,
  X,
} from 'lucide-react';
import type { Category, CustomerProfile, Product } from '../types';
import { formatPKR } from '../lib/format';
import { SmartImage } from './SmartImage';

type NavDestination = 'home' | 'ai' | 'guide' | 'about' | 'faq' | 'request' | 'reviews' | 'track';

interface CommandSearchModalProps {
  open: boolean;
  products: Product[];
  categories: Category[];
  customer?: CustomerProfile | null;
  onClose: () => void;
  onSelectProduct: (product: Product) => void;
  onSelectCategory: (slug: string) => void;
  onNavigate: (page: NavDestination) => void;
  onOpenLogin?: () => void;
}

export function CommandSearchModal({
  open,
  products,
  categories,
  customer = null,
  onClose,
  onSelectProduct,
  onSelectCategory,
  onNavigate,
  onOpenLogin,
}: CommandSearchModalProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const trimmed = query.trim().toLowerCase();

  const matchingProducts = useMemo(() => {
    if (!trimmed) return products.slice(0, 4);
    return products
      .filter(
        (p) =>
          p.title.toLowerCase().includes(trimmed) ||
          p.description.toLowerCase().includes(trimmed) ||
          p.categoryName.toLowerCase().includes(trimmed)
      )
      .slice(0, 6);
  }, [products, trimmed]);

  const matchingCategories = useMemo(() => {
    if (!trimmed) return categories;
    return categories.filter((c) => c.name.toLowerCase().includes(trimmed));
  }, [categories, trimmed]);

  const quickActions = useMemo(() => {
    const actions: Array<{
      id: string;
      label: string;
      detail: string;
      icon: typeof Sparkles;
      onRun: () => void;
    }> = [
      {
        id: 'ai',
        label: 'AI Shopping Helper',
        detail: 'Ask for product recommendations',
        icon: Sparkles,
        onRun: () => onNavigate('ai'),
      },
      {
        id: 'track',
        label: 'Track Your Order',
        detail: 'Check dispatch & courier tracking #',
        icon: PackageCheck,
        onRun: () => onNavigate('track'),
      },
      {
        id: 'request',
        label: 'Request an Item',
        detail: 'Ask us to source something from Gujrat',
        icon: MessageSquarePlus,
        onRun: () => onNavigate('request'),
      },
      {
        id: 'guide',
        label: '2027 Home Guide',
        detail: 'Seasonal & problem-solver picks',
        icon: BookOpen,
        onRun: () => onNavigate('guide'),
      },
      {
        id: 'reviews',
        label: 'Customer Reviews',
        detail: 'Real shopper feedback',
        icon: Star,
        onRun: () => onNavigate('reviews'),
      },
      {
        id: 'faq',
        label: 'FAQ & Delivery Info',
        detail: 'COD, shipping times & replacement',
        icon: HelpCircle,
        onRun: () => onNavigate('faq'),
      },
    ];
    if (onOpenLogin) {
      actions.push({
        id: 'login',
        label: customer ? `Account: ${customer.name}` : 'Customer Login',
        detail: 'Name & phone quick sign-in',
        icon: User,
        onRun: onOpenLogin,
      });
    }
    if (!trimmed) return actions.slice(0, 5);
    return actions.filter(
      (a) => a.label.toLowerCase().includes(trimmed) || a.detail.toLowerCase().includes(trimmed)
    );
  }, [trimmed, onNavigate, onOpenLogin, customer]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Search store"
      className="fixed inset-0 z-50 flex items-start justify-center pt-[8vh] px-4 bg-[#1E051C]/65 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-[#FBF8F9] rounded-2xl border border-[#300B2E]/15 shadow-2xl overflow-hidden animate-modal-pop"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input Row */}
        <div className="flex items-center gap-3 px-4 md:px-5 h-14 border-b border-[#300B2E]/10 bg-white">
          <Search className="w-4 h-4 text-[#C2186A] shrink-0" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search products, categories, Track Order, AI Helper..."
            className="flex-1 bg-transparent text-sm md:text-[15px] text-[#220620] placeholder:text-[#300B2E]/45 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="text-xs font-medium text-[#300B2E]/55 hover:text-[#220620] px-2 py-1 cursor-pointer"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            aria-label="Close search"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#300B2E]/60 hover:bg-[#F3E9F0] hover:text-[#220620] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[68vh] overflow-y-auto divide-y divide-[#300B2E]/8">
          {/* Categories */}
          {matchingCategories.length > 0 && (
            <div className="p-4 md:px-5">
              <p className="text-[11px] font-semibold tracking-wider uppercase text-[#300B2E]/50 mb-2.5">
                Collections
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {matchingCategories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      onSelectCategory(cat.slug);
                      onClose();
                    }}
                    className="group flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-white border border-[#300B2E]/10 hover:border-[#C2186A]/50 text-left transition-colors cursor-pointer"
                  >
                    <span className="text-xs font-semibold text-[#220620] group-hover:text-[#C2186A] truncate">
                      {cat.name}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#300B2E]/35 group-hover:text-[#C2186A] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Products */}
          {matchingProducts.length > 0 && (
            <div className="p-4 md:px-5">
              <p className="text-[11px] font-semibold tracking-wider uppercase text-[#300B2E]/50 mb-2.5">
                {trimmed ? 'Matching Products' : 'Recently Listed'}
              </p>
              <div className="space-y-1.5">
                {matchingProducts.map((product) => (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => {
                      onSelectProduct(product);
                      onClose();
                    }}
                    className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-white transition-colors text-left cursor-pointer border border-transparent hover:border-[#300B2E]/10"
                  >
                    <div className="w-12 h-12 rounded-lg overflow-hidden bg-[#F3E9F0] shrink-0">
                      <SmartImage
                        src={product.images[0]}
                        alt={product.title}
                        fallbackLabel={product.title}
                        className="w-full h-full"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-[#220620] truncate">
                        {product.title}
                      </p>
                      <p className="text-xs text-[#300B2E]/55 truncate">
                        {product.categoryName}
                        {product.stock > 0 ? ' · In stock' : ' · Sold out'}
                      </p>
                    </div>
                    <span className="text-sm font-bold text-[#C2186A] tabular-nums shrink-0">
                      {formatPKR(product.effectivePrice)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Honest empty message when searching with zero hits */}
          {trimmed && matchingProducts.length === 0 && matchingCategories.length === 0 && quickActions.length === 0 && (
            <div className="px-5 py-10 text-center">
              <p className="font-display text-lg font-semibold text-[#220620]">
                No matches for "{query.trim()}"
              </p>
              <p className="text-xs text-[#300B2E]/60 mt-1">
                Try requesting this item and we will try to source it from Gujrat.
              </p>
              <button
                type="button"
                onClick={() => {
                  onNavigate('request');
                  onClose();
                }}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#300B2E] text-white text-xs font-semibold hover:bg-[#C2186A] transition-colors cursor-pointer"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
                Request This Item
              </button>
            </div>
          )}

          {/* Quick Store Navigation */}
          {quickActions.length > 0 && (
            <div className="p-4 md:px-5">
              <p className="text-[11px] font-semibold tracking-wider uppercase text-[#300B2E]/50 mb-2">
                Quick Links
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {quickActions.map((act) => {
                  const Icon = act.icon;
                  return (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => {
                        act.onRun();
                        onClose();
                      }}
                      className="group flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white border border-transparent hover:border-[#300B2E]/10 text-left transition-colors cursor-pointer"
                    >
                      <Icon className="w-4 h-4 text-[#C2186A] shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[#220620] group-hover:text-[#C2186A] truncate">
                          {act.label}
                        </p>
                        <p className="text-[11px] text-[#300B2E]/55 truncate">{act.detail}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Quiet Footer Hint */}
        <div className="hidden sm:flex items-center justify-between px-5 py-2.5 bg-[#F6EFF3] border-t border-[#300B2E]/8 text-[11px] text-[#300B2E]/55">
          <span>Press Escape to close</span>
          <span>Shortcut: Ctrl + K or /</span>
        </div>
      </div>
    </div>
  );
}
