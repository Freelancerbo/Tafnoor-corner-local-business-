import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  Clock,
  Heart,
  Home,
  LayoutGrid,
  Loader2,
  MessageCircle,
  MessageSquarePlus,
  PackageCheck,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  Truck,
  User,
  X,
} from 'lucide-react';
import type {
  CartItem,
  Category,
  CustomerFeedback,
  CustomerProfile,
  OrderRecord,
  Product,
  StoreSettings,
} from '../types';
import { buildWhatsAppUrl, formatPKR, formatPKTDate } from '../lib/format';
import { fetchCloudApprovedFeedback, fetchCloudStorefront } from '../lib/cloudStore';
import { SmartImage } from '../components/SmartImage';
import { ProductCard } from '../components/ProductCard';
import { CountdownTimer } from '../components/CountdownTimer';
import { ProductDetailModal } from '../components/ProductDetailModal';
import { CartDrawer } from '../components/CartDrawer';
import { CommandSearchModal } from '../components/CommandSearchModal';
import { RequestProductSection } from '../components/store/RequestProductSection';
import { ReviewsSection } from '../components/store/ReviewsSection';
import { TrackOrderSection } from '../components/store/TrackOrderSection';
import { Guide2027Section } from '../components/store/Guide2027Section';
import { AboutSection } from '../components/store/AboutSection';
import { FaqSection } from '../components/store/FaqSection';
import { AiAssistantSection } from '../components/store/AiAssistantSection';
import { AnimatedPhraseBanner } from '../components/AnimatedPhraseBanner';
import { ScrollReveal } from '../components/ScrollReveal';
import { InteractiveMotionLayer } from '../components/InteractiveMotionLayer';
import { StoreMenuDrawer, type MenuDestination } from '../components/store/StoreMenuDrawer';
import {
  ContactAdminSection,
  DeliveryInfoSection,
  HistorySection,
  OwnerDetailsSection,
  PaymentInfoSection,
  type LocalOrderSummary,
} from '../components/store/StoreInfoPages';
import { STORE_THEMES, resolveThemeTemplate } from '../lib/storeThemes';
import type { StoreThemeTemplate } from '../types';

type StorePage =
  | 'home'
  | 'ai'
  | 'guide'
  | 'about'
  | 'faq'
  | 'request'
  | 'reviews'
  | 'track'
  | 'payment'
  | 'delivery'
  | 'history'
  | 'owner'
  | 'contact';

const PAGE_LABELS: Record<StorePage, string> = {
  home: 'Storefront',
  ai: 'AI Helper',
  guide: '2027 Home Guide',
  about: 'About Store',
  faq: 'FAQ & Help',
  request: 'Request an Item',
  reviews: 'Customer Reviews',
  track: 'Track Orders',
  payment: 'Payment & COD',
  delivery: 'Delivery & Shipping',
  history: 'Orders & History',
  owner: 'Owner Details',
  contact: 'Contact Store Admin',
};

const HERO_SIGNATURE_IMAGE = '/src/assets/images/hero_royal_atelier_1798048022268.jpg';
const ATELIER_UNBOXING_IMAGE = '/src/assets/images/atelier_unboxing_craft_1798048022168.jpg';
const HERO_FALLBACK_IMAGE = '/src/assets/images/hero_tafnoor_living_1797931062689.jpg';

const CART_STORAGE_KEY = 'tafnoor_cart_v1';
const WISHLIST_STORAGE_KEY = 'tafnoor_wishlist_v1';
const RECENT_STORAGE_KEY = 'tafnoor_recent_v1';
const ORDER_HISTORY_STORAGE_KEY = 'tafnoor_order_history_v1';

function loadOrderHistory(): LocalOrderSummary[] {
  try {
    const raw = window.localStorage.getItem(ORDER_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (it): it is LocalOrderSummary =>
          it &&
          typeof it.orderNumber === 'string' &&
          typeof it.total === 'number' &&
          typeof it.createdAt === 'string'
      )
      .slice(0, 30);
  } catch {
    return [];
  }
}

function loadIdList(key: string, max: number): number[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return Array.from(
      new Set(parsed.filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n > 0))
    ).slice(0, max);
  } catch {
    return [];
  }
}

const DEFAULT_SETTINGS: StoreSettings = {
  storeName: 'Tafnoor Corner',
  tagline: 'Ghar ki har zaroorat, ek jagah',
  logoUrl: '',
  whatsappDisplay: '03099709880',
  whatsappLink: '923099709880',
  deliveryText: 'Free Cash on Delivery across Pakistan',
  city: 'Gujrat, Punjab, Pakistan',
  lowStockThreshold: 5,
};

function loadInitialCart(): CartItem[] {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (it): it is CartItem =>
          it &&
          typeof it.productId === 'number' &&
          Number.isInteger(it.productId) &&
          it.productId > 0 &&
          typeof it.quantity === 'number' &&
          Number.isInteger(it.quantity) &&
          it.quantity > 0
      )
      .slice(0, 50);
  } catch {
    return [];
  }
}

interface StorefrontProps {
  customer?: CustomerProfile | null;
  onOpenLogin?: () => void;
  onLogoutCustomer?: () => Promise<void>;
}

export function Storefront({
  customer = null,
  onOpenLogin,
}: StorefrontProps) {
  const [page, setPage] = useState<StorePage>('home');
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [seasonalPicks, setSeasonalPicks] = useState<Product[]>([]);
  const [limitedOffers, setLimitedOffers] = useState<Product[]>([]);
  const [feedback, setFeedback] = useState<CustomerFeedback[]>([]);
  const [avgRating, setAvgRating] = useState(0);
  const [reviewCount, setReviewCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'price_asc' | 'price_desc' | 'discount'>('newest');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [showTop, setShowTop] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [cartInitialStep, setCartInitialStep] = useState<'cart' | 'checkout'>('cart');
  const [trackPrefillOrder, setTrackPrefillOrder] = useState('');
  const [commandOpen, setCommandOpen] = useState(false);
  const [heroShowcaseSlug, setHeroShowcaseSlug] = useState<string>('signature');
  const [heroPaused, setHeroPaused] = useState(false);
  const [bagPulseKey, setBagPulseKey] = useState(0);
  const [previewTheme, setPreviewTheme] = useState<StoreThemeTemplate | null>(null);
  const [cart, setCart] = useState<CartItem[]>(loadInitialCart);
  const [wishlistIds, setWishlistIds] = useState<number[]>(() => loadIdList(WISHLIST_STORAGE_KEY, 40));
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<number[]>(() => loadIdList(RECENT_STORAGE_KEY, 6));
  const [orderHistory, setOrderHistory] = useState<LocalOrderSummary[]>(loadOrderHistory);
  const [toast, setToast] = useState<string | null>(null);

  const activeTheme = previewTheme || resolveThemeTemplate(settings.themeTemplate);

  // Scroll listener for progress hairline & back-to-top button
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setShowTop(y > 520);
      const docHeight = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      setScrollProgress(Math.min(1, Math.max(0, y / docHeight)));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Keyboard shortcuts: Ctrl/Cmd+K or "/" opens instant search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const inInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((v) => !v);
      } else if (e.key === '/' && !inInput && !selectedProduct && !cartOpen) {
        e.preventDefault();
        setCommandOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedProduct, cartOpen]);

  // Persist cart, wishlist, recently viewed IDs in localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage errors
    }
  }, [cart]);

  useEffect(() => {
    try {
      window.localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(wishlistIds));
    } catch {
      // ignore storage errors
    }
  }, [wishlistIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(recentlyViewedIds));
    } catch {
      // ignore storage errors
    }
  }, [recentlyViewedIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(ORDER_HISTORY_STORAGE_KEY, JSON.stringify(orderHistory));
    } catch {
      // ignore storage errors
    }
  }, [orderHistory]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  const fetchStorefront = useCallback(async () => {
    try {
      setLoadError(null);
      const res = await fetch('/api/storefront');
      if (!res.ok) throw new Error('Unable to load store catalog.');
      const data = await res.json();
      const localProducts = Array.isArray(data.products) ? (data.products as Product[]) : [];

      if (localProducts.length > 0) {
        setSettings(data.settings || DEFAULT_SETTINGS);
        setCategories(data.categories || []);
        setProducts(localProducts);
        setSeasonalPicks(data.seasonalPicks || []);
        setLimitedOffers(data.limitedOffers || []);
      } else {
        // Container may have restarted with fresh SQLite; load permanent catalog from Cloud Firestore
        const cloud = await fetchCloudStorefront();
        if (cloud && cloud.products.length > 0) {
          setSettings(cloud.settings || data.settings || DEFAULT_SETTINGS);
          setCategories(cloud.categories.length > 0 ? cloud.categories : data.categories || []);
          setProducts(cloud.products);
          setSeasonalPicks(cloud.products.filter((p) => p.isSeasonalPick).slice(0, 8));
          const nowMs = Date.now();
          setLimitedOffers(
            cloud.products.filter((p) => {
              if (!p.limitedOfferEnabled || !p.hasDiscount) return false;
              if (p.offerEnd && Date.parse(p.offerEnd) <= nowMs) return false;
              return true;
            })
          );
        } else {
          setSettings(data.settings || DEFAULT_SETTINGS);
          setCategories(data.categories || []);
          setProducts([]);
          setSeasonalPicks([]);
          setLimitedOffers([]);
        }
      }
    } catch (err) {
      const cloud = await fetchCloudStorefront();
      if (cloud && cloud.products.length > 0) {
        setSettings(cloud.settings || DEFAULT_SETTINGS);
        setCategories(cloud.categories);
        setProducts(cloud.products);
        setSeasonalPicks(cloud.products.filter((p) => p.isSeasonalPick).slice(0, 8));
        setLimitedOffers([]);
      } else {
        setLoadError(err instanceof Error ? err.message : 'Unable to load store.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchFeedback = useCallback(async () => {
    try {
      const res = await fetch('/api/feedback');
      if (!res.ok) return;
      const data = await res.json();
      const localFeedback = Array.isArray(data.feedback) ? (data.feedback as CustomerFeedback[]) : [];
      if (localFeedback.length > 0) {
        setFeedback(localFeedback);
        setAvgRating(Number(data.averageRating) || 0);
        setReviewCount(Number(data.totalCount) || 0);
      } else {
        const cloudFeedback = await fetchCloudApprovedFeedback();
        if (cloudFeedback.length > 0) {
          const sum = cloudFeedback.reduce((acc, f) => acc + f.rating, 0);
          setFeedback(cloudFeedback);
          setAvgRating(Math.round((sum / cloudFeedback.length) * 10) / 10);
          setReviewCount(cloudFeedback.length);
        } else {
          setFeedback([]);
          setAvgRating(0);
          setReviewCount(0);
        }
      }
    } catch {
      const cloudFeedback = await fetchCloudApprovedFeedback();
      if (cloudFeedback.length > 0) {
        const sum = cloudFeedback.reduce((acc, f) => acc + f.rating, 0);
        setFeedback(cloudFeedback);
        setAvgRating(Math.round((sum / cloudFeedback.length) * 10) / 10);
        setReviewCount(cloudFeedback.length);
      }
    }
  }, []);

  useEffect(() => {
    fetchStorefront();
    fetchFeedback();
  }, [fetchStorefront, fetchFeedback]);

  const totalCartCount = useMemo(
    () => cart.reduce((sum, it) => sum + it.quantity, 0),
    [cart]
  );

  const cartQtyById = useMemo(() => {
    const map = new Map<number, number>();
    for (const it of cart) map.set(it.productId, it.quantity);
    return map;
  }, [cart]);

  const handleToggleWishlist = useCallback(
    (productId: number) => {
      setWishlistIds((prev) => {
        const exists = prev.includes(productId);
        showToast(exists ? 'Removed from saved items' : 'Saved for later');
        return exists ? prev.filter((id) => id !== productId) : [productId, ...prev].slice(0, 40);
      });
    },
    [showToast]
  );

  const handleSelectProduct = useCallback((product: Product) => {
    setSelectedProduct(product);
    setRecentlyViewedIds((prev) => [product.id, ...prev.filter((id) => id !== product.id)].slice(0, 6));
  }, []);

  const recentlyViewedProducts = useMemo(() => {
    if (recentlyViewedIds.length === 0 || products.length === 0) return [];
    const byId = new Map(products.map((p) => [p.id, p]));
    return recentlyViewedIds.map((id) => byId.get(id)).filter((p): p is Product => Boolean(p));
  }, [recentlyViewedIds, products]);

  const savedProducts = useMemo(
    () => products.filter((p) => wishlistIds.includes(p.id)),
    [products, wishlistIds]
  );

  const savedCount = savedProducts.length;

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      if (showSavedOnly && !wishlistIds.includes(p.id)) return false;
      if (inStockOnly && p.stock <= 0) return false;
      if (activeCategory !== 'all' && p.categorySlug !== activeCategory) return false;
      if (q) {
        return (
          p.title.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.categoryName.toLowerCase().includes(q)
        );
      }
      return true;
    });
    if (sortBy === 'price_asc') return [...list].sort((a, b) => a.effectivePrice - b.effectivePrice);
    if (sortBy === 'price_desc') return [...list].sort((a, b) => b.effectivePrice - a.effectivePrice);
    if (sortBy === 'discount') return [...list].sort((a, b) => b.discountPercent - a.discountPercent);
    return list;
  }, [products, activeCategory, searchQuery, sortBy, inStockOnly, showSavedOnly, wishlistIds]);

  const handleAddToCart = useCallback(
    (product: Product, quantity = 1) => {
      if (product.stock <= 0) {
        showToast('This product is currently sold out.');
        return;
      }
      setCart((prev) => {
        const existing = prev.find((it) => it.productId === product.id);
        const currentQty = existing ? existing.quantity : 0;
        const allowedAdd = Math.min(quantity, product.stock - currentQty);
        if (allowedAdd <= 0) {
          showToast(`Maximum stock (${product.stock}) already in cart.`);
          return prev;
        }
        setBagPulseKey((k) => k + 1);
        showToast(`Added "${product.title}" to bag`);
        if (existing) {
          return prev.map((it) =>
            it.productId === product.id ? { ...it, quantity: currentQty + allowedAdd } : it
          );
        }
        return [...prev, { productId: product.id, quantity: allowedAdd }];
      });
    },
    [showToast]
  );

  const handleBuyNow = useCallback(
    (product: Product, quantity = 1) => {
      if (product.stock <= 0) {
        showToast('This product is currently sold out.');
        return;
      }
      setCart((prev) => {
        const existing = prev.find((it) => it.productId === product.id);
        const currentQty = existing ? existing.quantity : 0;
        const targetQty = Math.min(product.stock, currentQty + quantity);
        if (existing) {
          return prev.map((it) => (it.productId === product.id ? { ...it, quantity: targetQty } : it));
        }
        return [...prev, { productId: product.id, quantity: targetQty }];
      });
      setBagPulseKey((k) => k + 1);
      setCartInitialStep('checkout');
      setCartOpen(true);
    },
    [showToast]
  );

  const handleUpdateQty = useCallback(
    (productId: number, quantity: number) => {
      const prod = products.find((p) => p.id === productId);
      const maxQty = prod ? prod.stock : 99;
      const clamped = Math.max(1, Math.min(maxQty, quantity));
      setCart((prev) =>
        prev.map((it) => (it.productId === productId ? { ...it, quantity: clamped } : it))
      );
    },
    [products]
  );

  const handleRemoveItem = useCallback((productId: number) => {
    setCart((prev) => prev.filter((it) => it.productId !== productId));
  }, []);

  const handleOrderSuccess = useCallback(
    (order: OrderRecord) => {
      const itemsCount = Array.isArray(order.items)
        ? order.items.reduce((sum, it) => sum + (it.quantity || 1), 0)
        : 1;
      setOrderHistory((prev) => [
        {
          orderNumber: order.orderNumber,
          total: order.total,
          itemsCount,
          city: order.city,
          status: order.status || 'New',
          createdAt: order.createdAt || new Date().toISOString(),
        },
        ...prev.filter((o) => o.orderNumber !== order.orderNumber),
      ].slice(0, 30));
      setCart([]);
      fetchStorefront();
    },
    [fetchStorefront]
  );

  const navigatePage = useCallback((nextPage: StorePage, scrollTargetId?: string) => {
    setPage(nextPage);
    if (nextPage === 'home' && scrollTargetId) {
      window.setTimeout(() => {
        const el = document.getElementById(scrollTargetId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const scrollToShop = useCallback(
    (categorySlug?: string) => {
      if (categorySlug) {
        setActiveCategory(categorySlug);
        setShowSavedOnly(false);
      }
      if (page !== 'home') {
        navigatePage('home', 'shop');
        return;
      }
      const el = document.getElementById('shop');
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    [page, navigatePage]
  );

  const handleMenuNavigate = useCallback(
    (dest: MenuDestination) => {
      if (dest === 'products') {
        scrollToShop('all');
        return;
      }
      if (dest === 'orders') {
        navigatePage('track');
        return;
      }
      if (dest === 'cart') {
        setCartInitialStep('cart');
        setCartOpen(true);
        return;
      }
      navigatePage(dest);
    },
    [scrollToShop, navigatePage]
  );

  // Interactive Hero Showcase items (real generated photography + featured flagship departments)
  const heroSlides = useMemo(() => {
    const base = [
      {
        slug: 'signature',
        label: 'Signature',
        title: 'Curated Flagship Atelier',
        caption: 'Electronics, accessories, home usage & gifting essentials delivered free from Gujrat.',
        image: HERO_SIGNATURE_IMAGE,
      },
    ];
    const preferredOrder = ['electronics-gadgets', 'accessories', 'kitchen-dining', 'gift-sets'];
    const preferred = preferredOrder
      .map((s) => categories.find((c) => c.slug === s))
      .filter((c): c is Category => Boolean(c));
    const fallback = categories.filter((c) => !preferredOrder.includes(c.slug));
    for (const cat of [...preferred, ...fallback].slice(0, 3)) {
      base.push({
        slug: cat.slug,
        label: cat.name.split(' & ')[0],
        title: cat.name,
        caption: `${cat.productCount || 0} ${(cat.productCount || 0) === 1 ? 'item' : 'items'} · Quality checked before dispatch.`,
        image: cat.imageUrl || HERO_FALLBACK_IMAGE,
      });
    }
    return base;
  }, [categories]);

  // Smooth auto-advancing hero showcase (pauses on hover & off-home tabs)
  useEffect(() => {
    if (page !== 'home' || heroPaused || heroSlides.length < 2) return;
    const timer = window.setInterval(() => {
      setHeroShowcaseSlug((prev) => {
        const idx = heroSlides.findIndex((s) => s.slug === prev);
        return heroSlides[(idx + 1) % heroSlides.length]?.slug || 'signature';
      });
    }, 5500);
    return () => window.clearInterval(timer);
  }, [page, heroPaused, heroSlides]);

  const activeHeroSlide = useMemo(
    () => heroSlides.find((s) => s.slug === heroShowcaseSlug) || heroSlides[0],
    [heroSlides, heroShowcaseSlug]
  );

  const whatsappGeneralUrl = buildWhatsAppUrl(
    settings.whatsappLink,
    `Assalam-o-Alaikum ${settings.storeName}! I would like to inquire about your products.`
  );

  return (
    <div
      data-store-theme={activeTheme}
      className="min-h-screen flex flex-col theme-canvas pb-16 md:pb-0"
    >
      <InteractiveMotionLayer />
      {/* Slim Non-Sticky Announcement Ribbon */}
      <div
        className="text-[#FBF8F9]/90 text-[11px] tracking-[0.04em] h-8 flex items-center overflow-hidden marquee-container border-b border-white/10"
        style={{ backgroundColor: 'var(--brand-deep)' }}
      >
        <div className="marquee-track items-center">
          {[0, 1].map((dup) => (
            <div key={dup} className="flex items-center gap-7 shrink-0 pr-7">
              <span className="whitespace-nowrap">{settings.deliveryText}</span>
              <span className="theme-gold-text" aria-hidden="true">·</span>
              <span className="whitespace-nowrap">Quality checked before every dispatch</span>
              <span className="theme-gold-text" aria-hidden="true">·</span>
              <span className="whitespace-nowrap">Zero advance payment needed</span>
              <span className="theme-gold-text" aria-hidden="true">·</span>
              <span className="whitespace-nowrap tabular-nums">WhatsApp care: {settings.whatsappDisplay}</span>
              <span className="theme-gold-text" aria-hidden="true">·</span>
              <span className="whitespace-nowrap">Gujrat, Punjab to all of Pakistan</span>
              <span className="theme-gold-text" aria-hidden="true">·</span>
            </div>
          ))}
        </div>
      </div>

      {/* Top Navigation Bar + Top-Left 3-Line Menu Bar directly below store title */}
      <header className="sticky top-0 z-30 bg-[var(--brand-canvas)]/95 backdrop-blur-md border-b border-[var(--brand-border)]">
        <div className="max-w-7xl mx-auto px-4 md:px-8 h-12 md:h-15 flex items-center justify-between gap-6 md:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigatePage('home')}
            className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-accent)] rounded-md"
          >
            {settings.logoUrl ? (
              <SmartImage
                src={settings.logoUrl}
                alt={settings.storeName}
                className="w-7 h-7 rounded-full border border-[var(--brand-border)]"
              />
            ) : null}
            <span className="font-display text-lg md:text-[21px] font-semibold tracking-tight text-[var(--brand-ink)]">
              {settings.storeName}
            </span>
          </button>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-7 text-[13px] font-medium text-[var(--brand-ink)]/78">
            {(
              [
                { id: 'home', label: 'Home' },
                { id: 'ai', label: 'AI Helper' },
                { id: 'guide', label: '2027 Guide' },
                { id: 'request', label: 'Request' },
                { id: 'track', label: 'Track Order' },
              ] as const
            ).map((navItem) => (
              <button
                key={navItem.id}
                type="button"
                data-active={page === navItem.id}
                onClick={() => navigatePage(navItem.id)}
                className={`nav-link-underline hover:text-[var(--brand-accent)] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  page === navItem.id ? 'theme-accent-text font-semibold' : ''
                }`}
              >
                {navItem.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Search trigger + Login + Primary Bag Action */}
          <div className="flex items-center gap-1.5 md:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Search store"
              title="Search (Ctrl+K or /)"
              className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--brand-ink)]/75 hover:text-[var(--brand-accent)] hover:bg-[var(--brand-soft)] transition-colors cursor-pointer shrink-0"
            >
              <Search className="w-[17px] h-[17px]" strokeWidth={1.9} />
            </button>

            {onOpenLogin && (
              <button
                type="button"
                onClick={onOpenLogin}
                aria-label={customer ? `Account: ${customer.name}` : 'Customer sign in'}
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium text-[var(--brand-ink)]/80 hover:text-[var(--brand-accent)] hover:bg-[var(--brand-soft)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <User className="w-3.5 h-3.5 theme-accent-text" />
                <span className="max-w-[82px] truncate">
                  {customer ? customer.name.split(/\s+/)[0] : 'Login'}
                </span>
              </button>
            )}

            <button
              key={bagPulseKey}
              type="button"
              onClick={() => {
                setCartInitialStep('cart');
                setCartOpen(true);
              }}
              aria-label={`Open shopping bag with ${totalCartCount} items`}
              className={`inline-flex items-center gap-1.5 md:gap-2 px-3.5 md:px-4 h-9 rounded-full text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-accent)] ${
                bagPulseKey > 0 ? 'animate-bag-pop' : ''
              }`}
              style={{ backgroundColor: 'var(--brand-deep)' }}
            >
              <ShoppingBag className="w-3.5 h-3.5" strokeWidth={2} />
              <span className="tabular-nums">Bag ({totalCartCount})</span>
            </button>
          </div>
        </div>

        {/* Dedicated 3-Line Menu Strip directly beneath Store Title (Top Left) */}
        <div className="border-t border-[var(--brand-border)] bg-[var(--brand-surface)]/92">
          <div className="max-w-7xl mx-auto px-4 md:px-8 h-9 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-expanded={menuOpen}
                aria-controls="tafnoor-nav-drawer"
                aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                className={`inline-flex items-center gap-2.5 h-7 px-2 -ml-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-accent)] ${
                  menuOpen
                    ? 'bg-[var(--brand-accent)] text-white'
                    : 'text-[var(--brand-ink)] hover:bg-[var(--brand-soft)]'
                }`}
              >
                <span className="flex flex-col justify-center items-center w-[18px] h-[14px] relative" aria-hidden="true">
                  <span
                    className={`hamburger-bar absolute ${
                      menuOpen ? 'translate-y-0 rotate-45' : '-translate-y-[5px]'
                    }`}
                  />
                  <span
                    className={`hamburger-bar absolute ${
                      menuOpen ? 'opacity-0 scale-x-50' : 'opacity-100'
                    }`}
                  />
                  <span
                    className={`hamburger-bar absolute ${
                      menuOpen ? 'translate-y-0 -rotate-45' : 'translate-y-[5px]'
                    }`}
                  />
                </span>
                <span className="text-xs font-semibold tracking-wide">
                  {menuOpen ? 'Close Menu' : 'Menu'}
                </span>
              </button>

              <span aria-hidden="true" className="text-[var(--brand-border)] select-none">|</span>
              <span className="text-[11px] font-medium text-[var(--brand-ink)]/60 truncate">
                {PAGE_LABELS[page]}
              </span>
            </div>

            <div className="hidden sm:flex items-center gap-4 text-[11px] text-[var(--brand-ink)]/55 shrink-0">
              <button
                type="button"
                onClick={() => navigatePage('delivery')}
                className="hover:text-[var(--brand-accent)] transition-colors cursor-pointer whitespace-nowrap"
              >
                Free Delivery
              </button>
              <span aria-hidden="true" className="opacity-40">·</span>
              <button
                type="button"
                onClick={() => navigatePage('contact')}
                className="hover:text-[var(--brand-accent)] transition-colors cursor-pointer whitespace-nowrap tabular-nums"
              >
                Care: {settings.whatsappDisplay}
              </button>
            </div>
          </div>
        </div>

        {/* Scroll-linked Progress Hairline */}
        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-transparent overflow-hidden"
        >
          <div
            className="h-full scroll-progress-bar"
            style={{
              background: `linear-gradient(90deg, var(--brand-accent), var(--brand-gold), var(--brand-accent))`,
              transform: `scaleX(${scrollProgress})`,
            }}
          />
        </div>
      </header>

      <main id="home" className="flex-1">
        <div key={page} className="animate-page-enter">
          {page === 'ai' && (
            <AiAssistantSection
              settings={settings}
              onSelectProduct={handleSelectProduct}
              onAddToCart={handleAddToCart}
              onRequestItem={() => navigatePage('request')}
            />
          )}

          {page === 'guide' && (
            <Guide2027Section
              categories={categories}
              products={products}
              onBrowseCategory={(slug) => scrollToShop(slug)}
              onRequestItem={() => navigatePage('request')}
              onSelectProduct={handleSelectProduct}
              onAddToCart={handleAddToCart}
            />
          )}

          {page === 'about' && (
            <AboutSection
              settings={settings}
              onStartShopping={() => scrollToShop('all')}
              onRequestItem={() => navigatePage('request')}
            />
          )}

          {page === 'faq' && (
            <FaqSection
              settings={settings}
              onRequestItem={() => navigatePage('request')}
              onTrackOrder={() => navigatePage('track')}
            />
          )}

          {page === 'request' && (
            <RequestProductSection categories={categories} settings={settings} customer={customer} />
          )}

          {page === 'reviews' && (
            <ReviewsSection
              feedback={feedback}
              averageRating={avgRating}
              totalCount={reviewCount}
            />
          )}

          {page === 'track' && (
            <TrackOrderSection
              settings={settings}
              customer={customer}
              initialOrderNumber={trackPrefillOrder}
            />
          )}

          {page === 'payment' && (
            <PaymentInfoSection
              settings={settings}
              onStartShopping={() => scrollToShop('all')}
              onOpenCart={() => {
                setCartInitialStep('cart');
                setCartOpen(true);
              }}
            />
          )}

          {page === 'delivery' && (
            <DeliveryInfoSection
              settings={settings}
              onTrackOrder={() => navigatePage('track')}
              onOpenFaq={() => navigatePage('faq')}
            />
          )}

          {page === 'history' && (
            <HistorySection
              orderHistory={orderHistory}
              recentlyViewed={recentlyViewedProducts}
              savedProducts={savedProducts}
              onTrackOrderNumber={(num) => {
                setTrackPrefillOrder(num);
                navigatePage('track');
              }}
              onSelectProduct={handleSelectProduct}
              onClearOrders={() => {
                setOrderHistory([]);
                showToast('Order history cleared');
              }}
              onClearRecent={() => {
                setRecentlyViewedIds([]);
                showToast('Recently viewed cleared');
              }}
              onStartShopping={() => scrollToShop('all')}
            />
          )}

          {page === 'owner' && (
            <OwnerDetailsSection
              settings={settings}
              onContactAdmin={() => navigatePage('contact')}
              onAboutStore={() => navigatePage('about')}
            />
          )}

          {page === 'contact' && (
            <ContactAdminSection
              settings={settings}
              onRequestItem={() => navigatePage('request')}
              onTrackOrder={() => navigatePage('track')}
            />
          )}

          {page === 'home' && (
            <>
              {/* ROYAL ATELIER HERO — Architectural Split with Interactive Category Showcase */}
              <section className="relative royal-hero-surface text-white overflow-hidden">
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 atelier-grain opacity-45" />
                <div
                  aria-hidden="true"
                  className="pointer-events-none hero-orb-a absolute -top-24 right-[8%] w-[360px] h-[360px] rounded-full blur-3xl opacity-35"
                  style={{ background: 'radial-gradient(circle, var(--brand-accent), transparent 70%)' }}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none hero-orb-b absolute -bottom-28 left-[4%] w-[320px] h-[320px] rounded-full blur-3xl opacity-30"
                  style={{ background: 'radial-gradient(circle, var(--brand-gold), transparent 72%)' }}
                />

                <div className="relative max-w-7xl mx-auto px-4 md:px-8 pt-9 pb-12 md:pt-14 md:pb-16 lg:pt-16 lg:pb-20">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
                    {/* Left Editorial Narrative */}
                    <div className="lg:col-span-6 space-y-5 animate-settle">
                      <p className="text-xs tracking-[0.08em] uppercase text-[#E7BF71]/90 font-medium">
                        {customer
                          ? `Salam, ${customer.name.split(/\s+/)[0]} · Gujrat, Pakistan`
                          : 'Gujrat, Punjab · Cash on Delivery'}
                      </p>

                      {/* Beloved word-by-word animated welcome calligraphy */}
                      <AnimatedPhraseBanner
                        variant="hero"
                        phrases={[
                          'Welcome to the universe of shopping 🛍️',
                          'Everything at one place for you 💓',
                        ]}
                      />

                      <h1 className="font-display text-[clamp(2.25rem,4.4vw,3.85rem)] font-semibold leading-[1.06] tracking-[-0.02em] text-[#FFFBF8] [text-wrap:balance]">
                        Ghar ki har zaroorat,{' '}
                        <span className="italic font-normal text-[#E7BF71]">ek jagah.</span>
                      </h1>

                      <p className="text-[15px] md:text-[16px] text-white/78 leading-[1.68] max-w-lg">
                        Thoughtfully selected home pieces, daily-use essentials, clever household problem solvers, and seasonal finds — inspected by hand and delivered free across Pakistan.
                      </p>

                      {/* 1 Dominant Primary CTA + Quiet Secondary Link */}
                      <div className="pt-2 flex flex-wrap items-center gap-4">
                        <button
                          type="button"
                          onClick={() => scrollToShop('all')}
                          className="royal-btn-sheen h-12 px-7 rounded-full theme-accent-btn text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap active:scale-[0.98]"
                        >
                          Explore Collection
                          <ArrowRight className="w-4 h-4" />
                        </button>

                        <a
                          href={whatsappGeneralUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-12 px-5 rounded-full border border-[var(--brand-gold)]/45 hover:border-[var(--brand-gold)] hover:bg-white/5 text-[#FBF8F9] text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                        >
                          <MessageCircle className="w-4 h-4 theme-gold-text" />
                          WhatsApp Us
                        </a>
                      </div>

                      <div className="pt-1 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-white/70">
                        <button
                          type="button"
                          onClick={() => navigatePage('ai')}
                          className="inline-flex items-center gap-1.5 text-[#E7BF71] hover:text-white transition-colors cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          Ask AI Shopping Helper
                        </button>
                        <span aria-hidden="true" className="text-white/25">·</span>
                        <button
                          type="button"
                          onClick={() => setCommandOpen(true)}
                          className="inline-flex items-center gap-1.5 hover:text-white transition-colors cursor-pointer"
                        >
                          <Search className="w-3.5 h-3.5" />
                          Quick Search
                        </button>
                        {onOpenLogin && !customer && (
                          <>
                            <span aria-hidden="true" className="text-white/25 sm:hidden">·</span>
                            <button
                              type="button"
                              onClick={onOpenLogin}
                              className="inline-flex sm:hidden items-center gap-1.5 hover:text-white transition-colors cursor-pointer"
                            >
                              <User className="w-3.5 h-3.5" />
                              Customer Login
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Right Interactive Flagship Arch Showcase */}
                    <div
                      className="lg:col-span-6"
                      onMouseEnter={() => setHeroPaused(true)}
                      onMouseLeave={() => setHeroPaused(false)}
                    >
                      <div className="relative mx-auto max-w-lg lg:max-w-none">
                        {/* Delicate Mughal-inspired outer double hairline */}
                        <div className="royal-arch-outline p-2.5 md:p-3 animate-float-gentle">
                          <div className="relative aspect-[4/3.45] md:aspect-[4/3.2] overflow-hidden hero-arch bg-[#1A0418]">
                            <img
                              key={activeHeroSlide.slug}
                              src={activeHeroSlide.image}
                              alt={activeHeroSlide.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover animate-showcase-fade animate-ken-burns"
                            />
                            {/* Measured bottom contrast scrim */}
                            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#180316]/90 via-[#180316]/45 to-transparent" />
                            <div className="absolute inset-x-0 bottom-0 p-5 md:p-6 flex items-end justify-between gap-4">
                              <div className="min-w-0">
                                <p className="font-display text-lg md:text-xl font-medium text-white truncate">
                                  {activeHeroSlide.title}
                                </p>
                                <p className="text-xs text-white/78 mt-0.5 line-clamp-1">
                                  {activeHeroSlide.caption}
                                </p>
                              </div>
                              {activeHeroSlide.slug !== 'signature' && (
                                <button
                                  type="button"
                                  onClick={() => scrollToShop(activeHeroSlide.slug)}
                                  className="px-3.5 py-1.5 rounded-full bg-white/15 hover:bg-white text-white hover:text-[#220620] text-xs font-semibold backdrop-blur-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  View
                                </button>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Interactive Hero Spotlight Switcher with animated progress bar */}
                        <div
                          className="mt-4 flex items-center justify-center lg:justify-between gap-1 overflow-x-auto no-scrollbar border-t border-white/12 pt-3"
                          role="tablist"
                          aria-label="Preview featured collections"
                        >
                          {heroSlides.map((slide, idx) => {
                            const active = slide.slug === activeHeroSlide.slug;
                            return (
                              <button
                                key={slide.slug}
                                type="button"
                                role="tab"
                                aria-selected={active}
                                onClick={() => setHeroShowcaseSlug(slide.slug)}
                                className={`relative px-3 py-1.5 text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                  active
                                    ? 'text-[var(--brand-gold)] font-semibold'
                                    : 'text-white/60 hover:text-white'
                                }`}
                              >
                                <span className="tabular-nums mr-1 opacity-70">0{idx + 1}.</span>
                                {slide.label}
                                {active && (
                                  <span
                                    key={activeHeroSlide.slug + (heroPaused ? '-p' : '-r')}
                                    className={`block h-[2px] w-full mt-1 rounded-full ${
                                      heroPaused ? '' : 'animate-hero-progress'
                                    }`}
                                    style={{ backgroundColor: 'var(--brand-gold)' }}
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* Refined 4-Column Promise Ledger (clean typography + hairline dividers, zero bubble clutter) */}
              <ScrollReveal delayMs={60}>
                <section className="bg-[var(--brand-surface)] border-b border-[var(--brand-border)]">
                  <div className="max-w-7xl mx-auto px-4 md:px-8 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--brand-border)]">
                    {[
                      { title: 'Free Delivery', detail: 'Nationwide across Pakistan' },
                      { title: 'Cash on Delivery', detail: 'Pay when your parcel arrives' },
                      { title: 'Quality Checked', detail: 'Inspected by hand in Gujrat' },
                      { title: 'WhatsApp Care', detail: settings.whatsappDisplay },
                    ].map((promise, i) => (
                      <div
                        key={promise.title}
                        className={`py-5 md:py-6 transition-transform duration-200 hover:-translate-y-0.5 ${i % 2 === 1 ? 'pl-5 border-l lg:border-l-0 border-[var(--brand-border)]' : ''} ${
                          i > 0 ? 'lg:pl-7' : ''
                        } ${i < 3 ? 'lg:pr-6' : ''}`}
                      >
                        <p className="font-display text-[15px] md:text-base font-semibold text-[var(--brand-ink)]">
                          {promise.title}
                        </p>
                        <p className="text-xs text-[var(--brand-ink)]/62 mt-0.5 tabular-nums">
                          {promise.detail}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              </ScrollReveal>

              {/* ALL 10 FLAGSHIP DEPARTMENTS — Editorial Mosaic + Complete Horizontal Gallery */}
              <ScrollReveal>
                <section id="categories" className="max-w-7xl mx-auto px-4 md:px-8 pt-14 md:pt-20 pb-8 md:pb-12">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-9 md:mb-11">
                    <div>
                      <p className="text-xs uppercase tracking-[0.09em] theme-accent-text font-semibold mb-2">
                        {categories.length} Curated Departments
                      </p>
                      <h2 className="font-display text-[clamp(1.75rem,3vw,2.65rem)] font-semibold tracking-[-0.015em] text-[var(--brand-ink)] [text-wrap:balance]">
                        Explore by Collection
                      </h2>
                    </div>
                    <p className="text-sm text-[var(--brand-ink)]/65 max-w-sm leading-relaxed">
                      From electronics &amp; accessories to kitchenware, daily essentials &amp; gift sets — all quality-checked in Gujrat.
                    </p>
                  </div>

                  {/* Staggered 12-column editorial spotlight for top 4 departments */}
                  <div className="grid grid-cols-2 lg:grid-cols-12 gap-4 md:gap-6 items-start">
                    {categories.slice(0, 4).map((cat, idx) => {
                      const isSelected = activeCategory === cat.slug;
                      const spanClass =
                        idx === 0
                          ? 'lg:col-span-4'
                          : idx === 1
                          ? 'lg:col-span-3 lg:mt-8'
                          : idx === 2
                          ? 'lg:col-span-2 lg:mt-3'
                          : 'lg:col-span-3';
                      const aspectClass =
                        idx === 0
                          ? 'aspect-[4/4.6]'
                          : idx === 1
                          ? 'aspect-[4/4.4]'
                          : idx === 2
                          ? 'aspect-[4/5]'
                          : 'aspect-[4/4.3]';

                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => scrollToShop(cat.slug)}
                          className={`group text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-accent)] rounded-2xl ${spanClass}`}
                        >
                          <div
                            className={`card-sheen relative w-full overflow-hidden arch-frame bg-[var(--brand-soft)] border transition-all card-lift ${aspectClass} ${
                              isSelected
                                ? 'border-[var(--brand-accent)]'
                                : 'border-[var(--brand-border)] hover:border-[var(--brand-accent)]/50'
                            }`}
                          >
                            <SmartImage
                              src={cat.imageUrl}
                              alt={cat.name}
                              fallbackLabel={cat.name}
                              className="w-full h-full transition-transform duration-700 ease-out group-hover:scale-[1.06]"
                            />
                            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />
                            <div className="absolute inset-x-0 bottom-0 p-3.5 md:p-4 flex items-end justify-between gap-2 text-white">
                              <div className="min-w-0">
                                <p className="text-[11px] theme-gold-text font-medium tabular-nums">
                                  0{idx + 1}.
                                </p>
                                <p className="font-display text-base md:text-lg font-medium leading-tight truncate">
                                  {cat.name}
                                </p>
                                <p className="text-[11px] text-white/75 mt-0.5 tabular-nums">
                                  {cat.productCount || 0} {(cat.productCount || 0) === 1 ? 'item' : 'items'}
                                </p>
                              </div>
                              <ArrowRight className="w-4 h-4 theme-gold-text shrink-0 transition-transform duration-200 group-hover:translate-x-1" />
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* More Famous Departments Grid (Electronics, Accessories, Kitchen, Personal Care, Home Usage, Gift Sets) */}
                  {categories.length > 4 && (
                    <div className="mt-8 md:mt-11">
                      <div className="flex items-center justify-between mb-4">
                        <p className="text-xs uppercase tracking-[0.09em] font-semibold text-[var(--brand-ink)]/65">
                          More Popular Departments
                        </p>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5 md:gap-4">
                        {categories.slice(4).map((cat) => {
                          const isSelected = activeCategory === cat.slug;
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => scrollToShop(cat.slug)}
                              className={`group text-left rounded-2xl bg-white border p-2 transition-all card-lift cursor-pointer ${
                                isSelected
                                  ? 'border-[var(--brand-accent)]'
                                  : 'border-[var(--brand-border)] hover:border-[var(--brand-accent)]/50'
                              }`}
                            >
                              <div className="aspect-[4/3] rounded-xl overflow-hidden bg-[var(--brand-soft)] mb-2">
                                <SmartImage
                                  src={cat.imageUrl}
                                  alt={cat.name}
                                  fallbackLabel={cat.name}
                                  className="w-full h-full transition-transform duration-500 ease-out group-hover:scale-[1.07]"
                                />
                              </div>
                              <p className="text-xs font-semibold text-[var(--brand-ink)] truncate px-1">
                                {cat.name}
                              </p>
                              <p className="text-[11px] text-[var(--brand-ink)]/55 px-1 pb-0.5 tabular-nums">
                                {cat.productCount || 0} {(cat.productCount || 0) === 1 ? 'item' : 'items'}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </section>
              </ScrollReveal>

              {/* Limited Time Offers (only when real active offers exist) */}
              {limitedOffers.length > 0 && (
                <section id="offers" className="max-w-7xl mx-auto px-4 md:px-8 py-10 md:py-14">
                  <div className="rounded-3xl royal-hero-surface text-white p-6 md:p-10">
                    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
                      <div>
                        <p className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.08em] font-semibold text-[#E7BF71] mb-1.5">
                          <Clock className="w-3.5 h-3.5" />
                          Limited Run
                        </p>
                        <h2 className="font-display text-2xl md:text-4xl font-semibold text-white">
                          Ending Soon Deals
                        </h2>
                      </div>
                      {limitedOffers[0]?.offerEnd && (
                        <div className="flex items-center gap-3">
                          <span className="text-xs text-white/75">Ends in</span>
                          <CountdownTimer endIso={limitedOffers[0].offerEnd} variant="dark" />
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                      {limitedOffers.map((product) => {
                        const soldOut = product.stock <= 0;
                        return (
                          <article
                            key={product.id}
                            className="flex flex-col bg-[#FBF8F9] text-[#220620] arch-card p-3 pb-4"
                          >
                            <button
                              type="button"
                              onClick={() => handleSelectProduct(product)}
                              className="relative aspect-[4/3.6] overflow-hidden arch-frame bg-[#F3E9F0] cursor-pointer"
                            >
                              <SmartImage
                                src={product.images[0]}
                                alt={product.title}
                                fallbackLabel={product.title}
                                className="w-full h-full"
                              />
                              {product.discountPercent > 0 && (
                                <span className="absolute bottom-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-[#C2186A] text-white text-xs font-semibold tabular-nums">
                                  Save {product.discountPercent}%
                                </span>
                              )}
                            </button>

                            <div className="pt-3.5 px-1.5 flex flex-col flex-1">
                              <div className="flex items-center justify-between gap-2 text-xs mb-1">
                                <span className="text-[#9E1255] font-semibold">
                                  {soldOut ? 'Sold Out' : `Only ${product.stock} left`}
                                </span>
                                <span className="inline-flex items-center gap-1 text-[#300B2E]/65">
                                  <Truck className="w-3 h-3 text-[#B88628]" />
                                  Free Delivery
                                </span>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleSelectProduct(product)}
                                className="text-left font-display font-semibold text-base text-[#220620] hover:text-[#C2186A] line-clamp-2 cursor-pointer"
                              >
                                {product.title}
                              </button>

                              <div className="mt-2 flex items-baseline gap-2.5 tabular-nums">
                                <span className="text-xl font-bold text-[#C2186A]">
                                  {formatPKR(product.effectivePrice)}
                                </span>
                                <span className="text-sm text-[#300B2E]/45 line-through">
                                  {formatPKR(product.price)}
                                </span>
                              </div>

                              <div className="mt-auto pt-3 border-t border-[#300B2E]/10 flex items-center justify-between gap-2">
                                <CountdownTimer endIso={product.offerEnd} variant="light" />
                                <button
                                  type="button"
                                  disabled={soldOut}
                                  onClick={() => handleAddToCart(product)}
                                  className="px-4 py-2 rounded-full bg-[#C2186A] hover:bg-[#9E1255] disabled:bg-[#300B2E]/15 text-white disabled:text-[#300B2E]/40 text-xs font-semibold cursor-pointer whitespace-nowrap"
                                >
                                  {soldOut ? 'Sold Out' : 'Add to Bag'}
                                </button>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </div>
                </section>
              )}

              {/* Seasonal Picks (only when real items exist) */}
              {seasonalPicks.length > 0 && (
                <section id="seasonal" className="max-w-7xl mx-auto px-4 md:px-8 py-10 md:py-14">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-8">
                    <div>
                      <p className="text-xs uppercase tracking-[0.09em] font-semibold text-[#B88628] mb-1.5">
                        Curated for the Season
                      </p>
                      <h2 className="font-display text-2xl md:text-4xl font-semibold text-[#220620]">
                        Seasonal Picks
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => scrollToShop('seasonal')}
                      className="text-sm font-semibold text-[#C2186A] hover:text-[#9E1255] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      View all seasonal
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
                    {seasonalPicks.map((product) => (
                      <ProductCard
                        key={product.id}
                        product={product}
                        onSelect={handleSelectProduct}
                        onAddToCart={(p) => handleAddToCart(p, 1)}
                        isWishlisted={wishlistIds.includes(product.id)}
                        onToggleWishlist={handleToggleWishlist}
                      />
                    ))}
                  </div>
                </section>
              )}

              {/* MAIN SHOP CATALOG — Calm Boutique Controls */}
              <section id="shop" className="max-w-7xl mx-auto px-4 md:px-8 py-12 md:py-16">
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-7">
                  <div>
                    <p className="text-xs uppercase tracking-[0.09em] font-semibold text-[#9E1255] mb-1.5">
                      The Collection
                    </p>
                    <h2 className="font-display text-[clamp(1.75rem,3vw,2.65rem)] font-semibold tracking-[-0.015em] text-[#220620]">
                      Shop Store
                    </h2>
                  </div>

                  {/* Calm Search & Sort Controls */}
                  <div className="flex flex-col sm:flex-row gap-2.5 w-full lg:max-w-lg">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-[#300B2E]/45 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search items..."
                        aria-label="Search products"
                        className="w-full h-11 pl-10 pr-10 rounded-full bg-white border border-[#300B2E]/15 text-sm text-[#220620] placeholder:text-[#300B2E]/45 focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          aria-label="Clear search"
                          onClick={() => setSearchQuery('')}
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#300B2E]/50 hover:text-[#220620] cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    <select
                      aria-label="Sort products"
                      value={sortBy}
                      onChange={(e) =>
                        setSortBy(e.target.value as 'newest' | 'price_asc' | 'price_desc' | 'discount')
                      }
                      className="h-11 px-4 rounded-full bg-white border border-[#300B2E]/15 text-xs md:text-sm font-medium text-[#300B2E] focus:outline-none focus:ring-2 focus:ring-[#C2186A] cursor-pointer shrink-0"
                    >
                      <option value="newest">Sort: Newest</option>
                      <option value="price_asc">Price: Low to High</option>
                      <option value="price_desc">Price: High to Low</option>
                      <option value="discount">Biggest Discount</option>
                    </select>
                  </div>
                </div>

                {/* Interactive Segmented Filter Bar (clean hairline underline style) */}
                <div className="flex items-center justify-between gap-4 border-b border-[#300B2E]/10 pb-0 mb-8 overflow-x-auto no-scrollbar">
                  <div className="flex items-center gap-5 md:gap-7 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveCategory('all');
                        setShowSavedOnly(false);
                      }}
                      className={`pb-3 text-sm whitespace-nowrap cursor-pointer border-b-2 transition-colors ${
                        activeCategory === 'all' && !showSavedOnly
                          ? 'border-[#C2186A] text-[#220620] font-semibold'
                          : 'border-transparent text-[#300B2E]/60 hover:text-[#220620]'
                      }`}
                    >
                      All Items
                    </button>
                    {categories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setActiveCategory(cat.slug);
                          setShowSavedOnly(false);
                        }}
                        className={`pb-3 text-sm whitespace-nowrap cursor-pointer border-b-2 transition-colors ${
                          activeCategory === cat.slug && !showSavedOnly
                            ? 'border-[#C2186A] text-[#220620] font-semibold'
                            : 'border-transparent text-[#300B2E]/60 hover:text-[#220620]'
                        }`}
                      >
                        {cat.name}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-3 pb-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setInStockOnly((v) => !v)}
                      className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap cursor-pointer border transition-colors ${
                        inStockOnly
                          ? 'bg-[#FAF0DB] border-[#B88628]/60 text-[#220620]'
                          : 'bg-transparent border-[#300B2E]/15 text-[#300B2E]/70 hover:border-[#C2186A]/45'
                      }`}
                    >
                      In Stock
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSavedOnly((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap cursor-pointer border transition-colors ${
                        showSavedOnly
                          ? 'bg-[#C2186A] border-[#C2186A] text-white'
                          : 'bg-transparent border-[#300B2E]/15 text-[#300B2E]/70 hover:border-[#C2186A]/45'
                      }`}
                    >
                      <Heart className={`w-3 h-3 ${showSavedOnly ? 'fill-current' : 'text-[#C2186A]'}`} />
                      Saved{savedCount > 0 ? ` (${savedCount})` : ''}
                    </button>
                  </div>
                </div>

                {loading ? (
                  <div className="py-20 flex items-center justify-center gap-2 text-sm text-[#300B2E]/70">
                    <Loader2 className="w-5 h-5 animate-spin text-[#C2186A]" />
                    Loading storefront...
                  </div>
                ) : loadError ? (
                  <div className="py-16 text-center rounded-3xl bg-white border border-[#300B2E]/10 px-6">
                    <p className="font-display text-xl font-semibold text-[#220620]">Could not load products</p>
                    <p className="text-sm text-[#300B2E]/65 mt-1">{loadError}</p>
                    <button
                      type="button"
                      onClick={fetchStorefront}
                      className="mt-4 px-5 py-2.5 rounded-full bg-[#220620] text-white text-sm font-semibold hover:bg-[#C2186A] cursor-pointer"
                    >
                      Try Again
                    </button>
                  </div>
                ) : filteredProducts.length === 0 ? (
                  products.length === 0 ? (
                    /* Honest Luxury "Opening Shelf" Atelier Showcase (zero fake products) */
                    <div className="rounded-3xl overflow-hidden border border-[#300B2E]/10 bg-white grid grid-cols-1 lg:grid-cols-12 items-stretch">
                      <div className="lg:col-span-6 relative min-h-[260px] lg:min-h-[360px] bg-[#220620]">
                        <img
                          src={ATELIER_UNBOXING_IMAGE}
                          alt="Tafnoor Corner hand-packed parcel preparation in Gujrat"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1E051C]/55 via-transparent to-transparent" />
                      </div>
                      <div className="lg:col-span-6 p-7 md:p-11 flex flex-col justify-center space-y-5">
                        <p className="text-xs uppercase tracking-[0.09em] text-[#B88628] font-semibold">
                          Fresh Dispatch in Preparation
                        </p>
                        <h3 className="font-display text-2xl md:text-4xl font-semibold leading-tight text-[#220620] [text-wrap:balance]">
                          New arrivals are being carefully curated right now.
                        </h3>
                        <p className="text-sm md:text-[15px] text-[#300B2E]/72 leading-relaxed max-w-md">
                          Every piece we list is checked by hand in Gujrat before it goes online. Looking for a specific kitchen tool, organizer, or seasonal item? Tell us what you need and we will prioritize sourcing it.
                        </p>
                        <div className="pt-1 flex flex-wrap items-center gap-3">
                          <button
                            type="button"
                            onClick={() => navigatePage('request')}
                            className="h-11 px-6 rounded-full bg-[#220620] hover:bg-[#C2186A] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <MessageSquarePlus className="w-4 h-4" />
                            Request an Item
                          </button>
                          <a
                            href={whatsappGeneralUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="h-11 px-5 rounded-full border border-[#300B2E]/20 hover:border-[#C2186A] text-[#220620] text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                          >
                            <MessageCircle className="w-4 h-4 text-[#C2186A]" />
                            WhatsApp Us
                          </a>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="py-16 md:py-20 text-center rounded-3xl bg-white border border-[#300B2E]/10 px-6">
                      <h3 className="font-display text-2xl font-semibold text-[#220620]">
                        No matching products found
                      </h3>
                      <p className="text-sm text-[#300B2E]/68 mt-2 max-w-md mx-auto">
                        Try a different keyword or switch back to All Items.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveCategory('all');
                          setSearchQuery('');
                          setInStockOnly(false);
                          setShowSavedOnly(false);
                        }}
                        className="mt-6 h-11 px-6 rounded-full bg-[#220620] text-white text-sm font-semibold hover:bg-[#C2186A] cursor-pointer"
                      >
                        Show All Items
                      </button>
                    </div>
                  )
                ) : (
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
                    {filteredProducts.map((product) => (
                      <ProductCard
                        key={product.id}
                        product={product}
                        onSelect={handleSelectProduct}
                        onAddToCart={(p) => handleAddToCart(p, 1)}
                        isWishlisted={wishlistIds.includes(product.id)}
                        onToggleWishlist={handleToggleWishlist}
                      />
                    ))}
                  </div>
                )}
              </section>

              {/* Recently Viewed Shelf */}
              {recentlyViewedProducts.length > 0 && (
                <section className="max-w-7xl mx-auto px-4 md:px-8 pb-12">
                  <div className="flex items-end justify-between gap-3 mb-5">
                    <div>
                      <p className="text-xs uppercase tracking-[0.08em] font-semibold text-[#9E1255] mb-1">
                        Pick Up Where You Left Off
                      </p>
                      <h2 className="font-display text-2xl md:text-3xl font-semibold text-[#220620]">
                        Recently Viewed
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRecentlyViewedIds([])}
                      className="text-xs font-medium text-[#300B2E]/55 hover:text-[#9E1255] cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
                    {recentlyViewedProducts.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectProduct(item)}
                        className="group text-left bg-white rounded-2xl border border-[#300B2E]/10 p-2 hover:border-[#C2186A]/45 transition-all cursor-pointer card-lift"
                      >
                        <div className="aspect-square rounded-xl overflow-hidden bg-[#F3E9F0] mb-2">
                          <SmartImage
                            src={item.images[0]}
                            alt={item.title}
                            fallbackLabel={item.title}
                            className="w-full h-full group-hover:scale-105 transition-transform duration-300"
                          />
                        </div>
                        <p className="text-xs font-semibold text-[#220620] line-clamp-1">{item.title}</p>
                        <p className="text-xs font-bold text-[#C2186A] tabular-nums mt-0.5">
                          {formatPKR(item.effectivePrice)}
                        </p>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* EDITORIAL 3-STEP COD JOURNEY — Stress-free Shopping Explained Visually */}
              <ScrollReveal>
                <section className="bg-[var(--brand-soft)]/75 border-y border-[var(--brand-border)]">
                  <div className="max-w-7xl mx-auto px-4 md:px-8 py-14 md:py-20">
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
                      <div className="lg:col-span-5 space-y-6">
                        <div>
                          <p className="text-xs uppercase tracking-[0.09em] font-semibold theme-accent-text mb-2">
                            Effortless Ordering
                          </p>
                          <h2 className="font-display text-2xl md:text-4xl font-semibold text-[var(--brand-ink)] leading-tight [text-wrap:balance]">
                            From our table in Gujrat to your doorstep
                          </h2>
                        </div>

                        <div className="divide-y divide-[var(--brand-border)]">
                          {[
                            {
                              num: '01.',
                              title: 'Pick & Watch How-to Demos',
                              desc: 'Browse clearly priced PKR essentials and watch short real-use videos where available.',
                            },
                            {
                              num: '02.',
                              title: 'Quick WhatsApp Verification',
                              desc: 'Place your order in seconds with just your name, phone, and city — we confirm before dispatch.',
                            },
                            {
                              num: '03.',
                              title: 'Inspect & Pay Cash on Delivery',
                              desc: 'Track your courier from Gujrat and pay zero advance until the parcel reaches your home.',
                            },
                          ].map((step) => (
                            <div key={step.num} className="py-4 first:pt-2 last:pb-0 flex items-start gap-4 transition-transform duration-200 hover:translate-x-1">
                              <span className="font-display text-xl italic text-[var(--brand-gold-dark)] shrink-0 tabular-nums">
                                {step.num}
                              </span>
                              <div>
                                <h3 className="font-semibold text-[15px] text-[var(--brand-ink)]">{step.title}</h3>
                                <p className="text-sm text-[var(--brand-ink)]/70 mt-0.5 leading-relaxed">{step.desc}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="lg:col-span-7">
                        <div className="card-sheen aspect-[16/10] overflow-hidden rounded-3xl border border-[var(--brand-border)] bg-[var(--brand-deep)]">
                          <img
                            src={ATELIER_UNBOXING_IMAGE}
                            alt="Carefully wrapped parcel ready for Pakistan-wide dispatch"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover transition-transform duration-700 ease-out hover:scale-[1.04]"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </section>
              </ScrollReveal>

              {/* Real Customer Feedback Preview (zero fake reviews) */}
              <section className="max-w-7xl mx-auto px-4 md:px-8 py-14 md:py-16">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-7">
                  <div>
                    <p className="text-xs uppercase tracking-[0.09em] font-semibold text-[#9E1255] mb-1.5">
                      Honest Voices
                    </p>
                    <h2 className="font-display text-2xl md:text-3xl font-semibold text-[#220620]">
                      Customer Feedback
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigatePage('reviews')}
                    className="text-sm font-semibold text-[#C2186A] hover:text-[#9E1255] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    {feedback.length > 0 ? 'See all reviews' : 'Write the first review'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>

                {feedback.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                    {feedback.slice(0, 3).map((item) => (
                      <article
                        key={item.id}
                        className="bg-white rounded-2xl border border-[#300B2E]/10 p-6 flex flex-col gap-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div
                            className="inline-flex items-center gap-0.5 text-[#D4A24E]"
                            aria-label={`${item.rating} out of 5 stars`}
                          >
                            {Array.from({ length: 5 }).map((_, i) => (
                              <Star
                                key={i}
                                className={`w-4 h-4 ${i < item.rating ? 'fill-current' : 'text-[#300B2E]/15'}`}
                              />
                            ))}
                          </div>
                          <span className="text-[11px] text-[#300B2E]/50">{formatPKTDate(item.createdAt)}</span>
                        </div>
                        <p className="text-sm leading-relaxed text-[#220620]/85 line-clamp-4 flex-1">
                          {item.message}
                        </p>
                        <p className="text-xs font-semibold text-[#300B2E]">
                          {item.customerName}
                          {item.city ? ` · ${item.city}` : ''}
                        </p>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="border-t border-b border-[#300B2E]/12 py-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <h3 className="font-display text-xl font-semibold text-[#220620]">
                        Real reviews only — never fake ratings
                      </h3>
                      <p className="text-sm text-[#300B2E]/68 max-w-xl">
                        Ordered from Tafnoor Corner? Share your honest experience to help families across Pakistan shop with confidence.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigatePage('reviews')}
                      className="h-11 px-6 rounded-full bg-[#220620] hover:bg-[#C2186A] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Star className="w-4 h-4" />
                      Leave Feedback
                    </button>
                  </div>
                )}
              </section>

              {/* Closing Editorial Band: Direct Sourcing + 2027 Guide */}
              <ScrollReveal delayMs={80}>
                <section className="max-w-7xl mx-auto px-4 md:px-8 pb-16 md:pb-24">
                  <div className="relative overflow-hidden rounded-3xl royal-hero-surface text-white p-7 md:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none hero-orb-b absolute -top-20 -right-16 w-[280px] h-[280px] rounded-full blur-3xl opacity-30"
                      style={{ background: 'radial-gradient(circle, var(--brand-gold), transparent 72%)' }}
                    />
                    <div className="relative lg:col-span-7 space-y-3">
                      <p className="text-xs uppercase tracking-[0.09em] font-semibold theme-gold-text">
                        Direct Sourcing from Gujrat
                      </p>
                      <h2 className="font-display text-2xl md:text-4xl font-semibold leading-tight text-white [text-wrap:balance]">
                        Koi cheez nahi mil rahi? Apni zaroorat batayein.
                      </h2>
                      <p className="text-sm md:text-[15px] text-white/78 max-w-xl leading-relaxed">
                        Tell us what kitchen gadget, home organizer, or seasonal pick you are searching for, or browse our 2027 Home Guide.
                      </p>
                    </div>
                    <div className="relative lg:col-span-5 flex flex-wrap lg:justify-end gap-3">
                      <button
                        type="button"
                        onClick={() => navigatePage('request')}
                        className="royal-btn-sheen h-12 px-6 rounded-full theme-accent-btn text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <MessageSquarePlus className="w-4 h-4" />
                        Request an Item
                      </button>
                      <button
                        type="button"
                        onClick={() => navigatePage('guide')}
                        className="h-12 px-5 rounded-full border border-[var(--brand-gold)]/45 hover:border-[var(--brand-gold)] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        2027 Guide
                        <ArrowRight className="w-4 h-4 theme-gold-text" />
                      </button>
                    </div>
                  </div>
                </section>
              </ScrollReveal>
            </>
          )}
        </div>
      </main>

      {/* Serene Public Storefront Footer (zero admin links) */}
      <footer className="text-white mt-auto" style={{ backgroundColor: 'var(--brand-deep)' }}>
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
          <div>
            <p className="font-display text-2xl font-semibold text-white">
              {settings.storeName}
            </p>
            <p className="text-xs theme-gold-text mt-1">Gujrat, Punjab, Pakistan</p>
            <p className="text-sm text-white/70 mt-3 max-w-xs leading-relaxed">
              {settings.tagline}. Practical home essentials, daily-use tools, problem solvers, and seasonal collections.
            </p>
          </div>

          <div className="space-y-2.5 text-sm">
            <p className="text-xs uppercase tracking-[0.09em] font-semibold theme-gold-text mb-3">
              Customer Corner
            </p>
            <div className="flex flex-col items-start gap-2 text-white/78">
              <button
                type="button"
                onClick={() => navigatePage('ai')}
                className="hover:text-[var(--brand-gold)] transition-colors cursor-pointer"
              >
                AI Shopping Helper
              </button>
              <button
                type="button"
                onClick={() => navigatePage('guide')}
                className="hover:text-[var(--brand-gold)] transition-colors cursor-pointer"
              >
                2027 Home Guide
              </button>
              <button
                type="button"
                onClick={() => navigatePage('about')}
                className="hover:text-[var(--brand-gold)] transition-colors cursor-pointer"
              >
                About Store
              </button>
              <button
                type="button"
                onClick={() => navigatePage('owner')}
                className="hover:text-[var(--brand-gold)] transition-colors cursor-pointer"
              >
                Owner Details
              </button>
              <button
                type="button"
                onClick={() => navigatePage('faq')}
                className="hover:text-[var(--brand-gold)] transition-colors cursor-pointer"
              >
                FAQ &amp; Delivery Info
              </button>
            </div>
          </div>

          <div className="space-y-2.5 text-sm">
            <p className="text-xs uppercase tracking-[0.09em] font-semibold theme-gold-text mb-3">
              Shop &amp; Orders
            </p>
            <div className="flex flex-col items-start gap-2 text-white/78">
              <button
                type="button"
                onClick={() => navigatePage('request')}
                className="hover:text-[var(--brand-gold)] transition-colors cursor-pointer"
              >
                Request an Item
              </button>
              <button
                type="button"
                onClick={() => navigatePage('reviews')}
                className="hover:text-[var(--brand-gold)] transition-colors cursor-pointer"
              >
                Customer Reviews
              </button>
              <button
                type="button"
                onClick={() => navigatePage('track')}
                className="hover:text-[var(--brand-gold)] transition-colors cursor-pointer"
              >
                Track Your Order
              </button>
              <button
                type="button"
                onClick={() => navigatePage('history')}
                className="hover:text-[var(--brand-gold)] transition-colors cursor-pointer"
              >
                Orders &amp; History
              </button>
              <button
                type="button"
                onClick={() => navigatePage('payment')}
                className="hover:text-[var(--brand-gold)] transition-colors cursor-pointer"
              >
                Payment &amp; COD
              </button>
              {onOpenLogin && (
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="hover:text-[var(--brand-gold)] transition-colors cursor-pointer"
                >
                  {customer ? `Signed in: ${customer.name}` : 'Customer Login'}
                </button>
              )}
            </div>
          </div>

          <div className="space-y-3 text-sm">
            <p className="text-xs uppercase tracking-[0.09em] font-semibold theme-gold-text mb-3">
              Contact &amp; Delivery
            </p>
            <p className="text-white/78">{settings.deliveryText}</p>
            <a
              href={whatsappGeneralUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-white hover:text-[var(--brand-gold)] transition-colors font-medium tabular-nums"
            >
              <MessageCircle className="w-4 h-4 theme-gold-text" />
              {settings.whatsappDisplay}
            </a>
            <div>
              <button
                type="button"
                onClick={() => navigatePage('contact')}
                className="text-xs font-semibold theme-gold-text hover:text-white transition-colors cursor-pointer"
              >
                Contact Store Admin →
              </button>
            </div>
            <p className="text-xs text-white/55">
              Dispatching directly from {settings.city}.
            </p>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="max-w-7xl mx-auto px-4 md:px-8 py-4 text-xs text-white/60 flex flex-col md:flex-row items-center justify-between gap-3">
            <span>© {new Date().getFullYear()} {settings.storeName}, Gujrat. All rights reserved.</span>

            {/* Calm Interactive Flagship Template Preview Switcher */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className="text-white/45 mr-1">Template:</span>
              {STORE_THEMES.map((tpl) => {
                const isSelected = activeTheme === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      setPreviewTheme(tpl.id);
                      showToast(`Previewing ${tpl.name} theme`);
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-white/18 text-white'
                        : 'text-white/55 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: tpl.previewAccent }}
                      aria-hidden="true"
                    />
                    {tpl.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </footer>

      {/* App-Grade Mobile Bottom Dock (compact h-13 so total sticky height stays crisp) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 h-13 bg-[var(--brand-canvas)]/95 backdrop-blur-md border-t border-[var(--brand-border)] grid grid-cols-5 items-center"
      >
        <button
          type="button"
          onClick={() => navigatePage('home')}
          className={`flex flex-col items-center justify-center gap-0.5 h-full text-[10px] font-medium cursor-pointer ${
            page === 'home' ? 'theme-accent-text' : 'text-[var(--brand-ink)]/65'
          }`}
        >
          <Home className="w-[18px] h-[18px]" strokeWidth={page === 'home' ? 2.2 : 1.7} />
          <span>Home</span>
        </button>
        <button
          type="button"
          onClick={() => scrollToShop('all')}
          className="flex flex-col items-center justify-center gap-0.5 h-full text-[10px] font-medium text-[var(--brand-ink)]/65 cursor-pointer"
        >
          <LayoutGrid className="w-[18px] h-[18px]" strokeWidth={1.7} />
          <span>Shop</span>
        </button>
        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 h-full text-[10px] font-medium text-[var(--brand-ink)]/65 cursor-pointer"
        >
          <Search className="w-[18px] h-[18px]" strokeWidth={1.7} />
          <span>Search</span>
        </button>
        <button
          type="button"
          onClick={() => navigatePage('track')}
          className={`flex flex-col items-center justify-center gap-0.5 h-full text-[10px] font-medium cursor-pointer ${
            page === 'track' ? 'theme-accent-text' : 'text-[var(--brand-ink)]/65'
          }`}
        >
          <PackageCheck className="w-[18px] h-[18px]" strokeWidth={page === 'track' ? 2.2 : 1.7} />
          <span>Orders</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setCartInitialStep('cart');
            setCartOpen(true);
          }}
          className="relative flex flex-col items-center justify-center gap-0.5 h-full text-[10px] font-medium text-[var(--brand-ink)]/65 cursor-pointer"
        >
          <ShoppingBag className="w-[18px] h-[18px]" strokeWidth={1.7} />
          <span>Bag{totalCartCount > 0 ? ` (${totalCartCount})` : ''}</span>
        </button>
      </nav>

      {/* Left Slide-Out Customer Navigation Menu */}
      <StoreMenuDrawer
        open={menuOpen}
        activePage={page}
        settings={settings}
        categories={categories}
        productsCount={products.length}
        cartCount={totalCartCount}
        historyCount={orderHistory.length}
        savedCount={savedCount}
        customer={customer}
        onClose={() => setMenuOpen(false)}
        onNavigate={handleMenuNavigate}
        onSelectCategory={(slug) => scrollToShop(slug)}
        onOpenSearch={() => setCommandOpen(true)}
        onOpenLogin={onOpenLogin}
      />

      {/* Instant Command Search Modal */}
      <CommandSearchModal
        open={commandOpen}
        products={products}
        categories={categories}
        customer={customer}
        onClose={() => setCommandOpen(false)}
        onSelectProduct={handleSelectProduct}
        onSelectCategory={(slug) => scrollToShop(slug)}
        onNavigate={(dest) => navigatePage(dest)}
        onOpenLogin={onOpenLogin}
      />

      {/* Product Detail Modal */}
      <ProductDetailModal
        product={selectedProduct}
        allProducts={products}
        settings={settings}
        cartQty={selectedProduct ? cartQtyById.get(selectedProduct.id) || 0 : 0}
        isWishlisted={selectedProduct ? wishlistIds.includes(selectedProduct.id) : false}
        onToggleWishlist={handleToggleWishlist}
        onSelectProduct={handleSelectProduct}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={handleAddToCart}
        onBuyNow={handleBuyNow}
      />

      {/* Slide-Over Cart & Checkout Drawer */}
      <CartDrawer
        open={cartOpen}
        items={cart}
        settings={settings}
        customer={customer}
        initialStep={cartInitialStep}
        onClose={() => {
          setCartOpen(false);
          setCartInitialStep('cart');
        }}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onOrderSuccess={handleOrderSuccess}
      />

      {/* Floating Back-to-Top Button */}
      {showTop && (
        <button
          type="button"
          aria-label="Scroll to top"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="fixed bottom-16 md:bottom-6 right-5 z-20 w-10 h-10 rounded-full text-white shadow-lg flex items-center justify-center transition-all active:scale-95 cursor-pointer animate-settle hover:opacity-90"
          style={{ backgroundColor: 'var(--brand-deep)' }}
        >
          <ArrowUp className="w-4 h-4" />
        </button>
      )}

      {/* Lightweight Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-16 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-full text-white text-xs md:text-sm font-medium shadow-xl whitespace-nowrap animate-settle"
          style={{ backgroundColor: 'var(--brand-deep)' }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
