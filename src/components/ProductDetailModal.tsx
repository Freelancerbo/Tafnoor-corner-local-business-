import { useEffect, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Film,
  Heart,
  Image as ImageIcon,
  MessageCircle,
  Minus,
  Plus,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Truck,
  X,
} from 'lucide-react';
import type { Product, StoreSettings } from '../types';
import { buildWhatsAppUrl, formatPKR } from '../lib/format';
import { SmartImage } from './SmartImage';
import { CountdownTimer } from './CountdownTimer';

interface ProductDetailModalProps {
  product: Product | null;
  allProducts?: Product[];
  settings: StoreSettings;
  cartQty: number;
  isWishlisted?: boolean;
  onToggleWishlist?: (productId: number) => void;
  onSelectProduct?: (product: Product) => void;
  onClose: () => void;
  onAddToCart: (product: Product, quantity: number) => void;
  onBuyNow?: (product: Product, quantity: number) => void;
}

function addWorkingDays(start: Date, days: number): Date {
  const result = new Date(start.getTime());
  let added = 0;
  while (added < days) {
    result.setDate(result.getDate() + 1);
    if (result.getDay() !== 0) added += 1; // skip Sunday
  }
  return result;
}

function getEstimatedDeliveryWindow(): string {
  const nowPkt = new Date(Date.now() + 5 * 60 * 60 * 1000);
  const minDate = addWorkingDays(nowPkt, 2);
  const maxDate = addWorkingDays(nowPkt, 4);
  const fmt = new Intl.DateTimeFormat('en-PK', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  return `${fmt.format(minDate)} – ${fmt.format(maxDate)}`;
}

export function ProductDetailModal({
  product,
  allProducts = [],
  settings,
  cartQty,
  isWishlisted = false,
  onToggleWishlist,
  onSelectProduct,
  onClose,
  onAddToCart,
  onBuyNow,
}: ProductDetailModalProps) {
  const [activeImg, setActiveImg] = useState(0);
  const [viewMode, setViewMode] = useState<'photos' | 'video'>('photos');
  const [qty, setQty] = useState(1);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setActiveImg(0);
    setViewMode('photos');
    setQty(1);
    setCopied(false);
  }, [product?.id]);

  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [product, onClose]);

  if (!product) return null;

  const images = product.images.length > 0 ? product.images : [''];
  const remainingCanAdd = Math.max(0, product.stock - cartQty);
  const soldOut = product.stock <= 0;
  const lowStock = product.stock > 0 && product.stock <= 5;
  const deliveryWindow = getEstimatedDeliveryWindow();

  const relatedProducts = allProducts
    .filter((p) => p.id !== product.id && p.stock > 0)
    .sort((a, b) => {
      const aSame = a.categoryId === product.categoryId ? 1 : 0;
      const bSame = b.categoryId === product.categoryId ? 1 : 0;
      return bSame - aSame;
    })
    .slice(0, 4);

  const shareText = `Check out ${product.title} at ${settings.storeName} (${formatPKR(product.effectivePrice)} with Free Delivery): ${typeof window !== 'undefined' ? window.location.origin : ''}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors in restricted iframes
    }
  };

  const waUrl = buildWhatsAppUrl(
    settings.whatsappLink,
    `Assalam-o-Alaikum ${settings.storeName}, I want to order / ask about: ${product.title} (${formatPKR(product.effectivePrice)}).`
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-[#280726]/55 backdrop-blur-[2px] p-0 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={product.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-[#FCF9FA] rounded-t-3xl md:rounded-3xl shadow-2xl border border-[#3B0D38]/10 animate-settle">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close product details"
          className="absolute top-4 right-4 z-10 w-10 h-10 rounded-full bg-white/90 text-[#280726] shadow-sm flex items-center justify-center hover:bg-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2186A]"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8 p-5 md:p-8 items-start">
          {/* Gallery (Photos + Optional How-to-Use Video) */}
          <div className="space-y-3">
            {product.videoUrl && (
              <div className="flex items-center gap-1.5 p-1 rounded-full bg-[#F4E9F1] w-fit">
                <button
                  type="button"
                  onClick={() => setViewMode('photos')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                    viewMode === 'photos'
                      ? 'bg-[#3B0D38] text-white'
                      : 'text-[#3B0D38]/75 hover:text-[#280726]'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  Photos ({images.length})
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('video')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                    viewMode === 'video'
                      ? 'bg-[#C2186A] text-white'
                      : 'text-[#3B0D38]/75 hover:text-[#280726]'
                  }`}
                >
                  <Film className="w-3.5 h-3.5" />
                  How-to Video
                </button>
              </div>
            )}

            {viewMode === 'video' && product.videoUrl ? (
              <div className="space-y-2.5">
                <div className="relative aspect-[9/13] max-h-[440px] w-full overflow-hidden rounded-3xl bg-[#280726] border border-[#3B0D38]/15">
                  <video
                    src={product.videoUrl}
                    controls
                    playsInline
                    preload="metadata"
                    className="w-full h-full object-contain bg-[#280726]"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-[#3B0D38]/65">Quick guide: How to use this item</span>
                  <a
                    href={product.videoUrl}
                    download={`${product.slug || 'tafnoor-product'}-howto.${product.videoUrl.endsWith('.mp4') ? 'mp4' : 'webm'}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#3B0D38] hover:bg-[#C2186A] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Video
                  </a>
                </div>
              </div>
            ) : (
              <>
                <div className="relative aspect-[4/4.3] overflow-hidden arch-frame bg-[#F6EFF3]">
                  <SmartImage
                    src={images[activeImg]}
                    alt={product.title}
                    fallbackLabel={product.title}
                    className="w-full h-full"
                  />
                  {images.length > 1 && (
                    <>
                      <button
                        type="button"
                        aria-label="Previous image"
                        onClick={() => setActiveImg((prev) => (prev - 1 + images.length) % images.length)}
                        className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 text-[#280726] flex items-center justify-center shadow-sm hover:bg-white cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Next image"
                        onClick={() => setActiveImg((prev) => (prev + 1) % images.length)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 text-[#280726] flex items-center justify-center shadow-sm hover:bg-white cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </>
                  )}
                  {product.videoUrl && (
                    <button
                      type="button"
                      onClick={() => setViewMode('video')}
                      className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#280726]/85 hover:bg-[#C2186A] text-white text-xs font-semibold shadow-md cursor-pointer transition-colors"
                    >
                      <Film className="w-3.5 h-3.5 text-[#F5A623]" />
                      Watch How-to Video
                    </button>
                  )}
                </div>

                {images.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                    {images.map((img, i) => (
                      <button
                        key={`${img}-${i}`}
                        type="button"
                        onClick={() => setActiveImg(i)}
                        className={`w-16 h-16 shrink-0 rounded-xl overflow-hidden border-2 transition-colors cursor-pointer ${
                          i === activeImg ? 'border-[#C2186A]' : 'border-transparent opacity-70 hover:opacity-100'
                        }`}
                      >
                        <SmartImage src={img} alt={`${product.title} ${i + 1}`} className="w-full h-full" />
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Purchase Module */}
          <div className="flex flex-col pt-1 md:pt-4">
            <div className="flex items-center gap-2 text-xs text-[#3B0D38]/65 mb-2">
              <span>{product.categoryName}</span>
              <span aria-hidden="true">·</span>
              {soldOut ? (
                <span className="text-[#9E1255] font-semibold">Sold Out</span>
              ) : product.stock <= 5 ? (
                <span className="text-[#9E1255] font-semibold">Only {product.stock} left</span>
              ) : (
                <span className="text-[#3B0D38]/75">In stock ({product.stock} available)</span>
              )}
            </div>

            <h2 className="font-display text-2xl md:text-3xl font-bold text-[#280726] leading-tight">
              {product.title}
            </h2>

            <div className="mt-4 flex flex-wrap items-baseline gap-3 tabular-nums">
              <span className="text-2xl md:text-3xl font-bold text-[#C2186A]">
                {formatPKR(product.effectivePrice)}
              </span>
              {product.hasDiscount && (
                <>
                  <span className="text-base text-[#3B0D38]/45 line-through">
                    {formatPKR(product.price)}
                  </span>
                  <span className="text-xs font-semibold text-[#9E1255]">
                    Save {formatPKR(product.price - product.effectivePrice)}
                  </span>
                </>
              )}
            </div>

            {product.isLimitedOfferActive && product.offerEnd && (
              <div className="mt-4 p-3.5 rounded-2xl bg-[#3B0D38] text-white flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-semibold text-[#F5A623]">Limited Time Offer ends in</span>
                <CountdownTimer endIso={product.offerEnd} variant="dark" />
              </div>
            )}

            {lowStock && (
              <div className="mt-3.5 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#9E1255]">
                  <span>Hurry — only {product.stock} left in stock!</span>
                  <span className="tabular-nums">{product.stock}/5</span>
                </div>
                <div className="h-1.5 rounded-full bg-[#FCE6F0] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#C2186A] to-[#F5A623]"
                    style={{ width: `${Math.max(15, (product.stock / 5) * 100)}%` }}
                  />
                </div>
              </div>
            )}

            <div className="mt-5 space-y-2 py-3.5 border-y border-[#3B0D38]/10 text-xs sm:text-sm text-[#3B0D38]/85">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Truck className="w-4 h-4 text-[#C97D06]" strokeWidth={1.9} />
                  Free Delivery
                </span>
                <span aria-hidden="true" className="text-[#3B0D38]/25">·</span>
                <span>Cash on Delivery</span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-[#3B0D38]/70">
                <Calendar className="w-3.5 h-3.5 text-[#C2186A] shrink-0" />
                <span>
                  Est. delivery: <strong className="text-[#280726]">{deliveryWindow}</strong> (Gujrat 1–2 days)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-[#3B0D38]/70 pt-1">
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                  Quality Checked in Gujrat
                </span>
                <span aria-hidden="true" className="text-[#3B0D38]/25">·</span>
                <span>7-Day Damage Replacement</span>
              </div>
            </div>

            {product.description && (
              <p className="mt-5 text-[15px] leading-relaxed text-[#280726]/80 whitespace-pre-line">
                {product.description}
              </p>
            )}

            {/* Quantity & Add */}
            <div className="mt-6 space-y-3">
              {!soldOut && remainingCanAdd > 0 && (
                <div className="flex items-center gap-3">
                  <div className="inline-flex items-center rounded-full border border-[#3B0D38]/20 bg-white">
                    <button
                      type="button"
                      aria-label="Decrease quantity"
                      onClick={() => setQty((q) => Math.max(1, q - 1))}
                      className="w-11 h-11 flex items-center justify-center text-[#280726] hover:text-[#C2186A] cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-9 text-center text-sm font-semibold tabular-nums">{qty}</span>
                    <button
                      type="button"
                      aria-label="Increase quantity"
                      onClick={() => setQty((q) => Math.min(remainingCanAdd, q + 1))}
                      className="w-11 h-11 flex items-center justify-center text-[#280726] hover:text-[#C2186A] cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                  {cartQty > 0 && (
                    <span className="text-xs text-[#3B0D38]/65">
                      {cartQty} already in cart
                    </span>
                  )}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  disabled={soldOut || remainingCanAdd === 0}
                  onClick={() => {
                    onAddToCart(product, qty);
                    onClose();
                  }}
                  className={`flex-1 h-12 rounded-full inline-flex items-center justify-center gap-2 text-sm font-semibold transition-all active:scale-[0.98] cursor-pointer ${
                    soldOut || remainingCanAdd === 0
                      ? 'bg-[#3B0D38]/12 text-[#3B0D38]/45 cursor-not-allowed'
                      : 'theme-accent-btn'
                  }`}
                >
                  <ShoppingBag className="w-4 h-4" />
                  {soldOut
                    ? 'Sold Out'
                    : remainingCanAdd === 0
                    ? 'Max in Bag'
                    : `Add to Bag · ${formatPKR(product.effectivePrice * qty)}`}
                </button>
                {onBuyNow && !soldOut && remainingCanAdd > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onBuyNow(product, qty);
                      onClose();
                    }}
                    className="sm:px-6 h-12 rounded-full text-white text-sm font-semibold transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap"
                    style={{ backgroundColor: 'var(--brand-deep, #220620)' }}
                  >
                    Buy Now (COD)
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 min-w-[140px] h-11 px-4 rounded-full inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm font-semibold border border-[#3B0D38]/20 text-[#3B0D38] hover:bg-[#F4E9F1] transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4" />
                  Order on WhatsApp
                </a>
                {onToggleWishlist && (
                  <button
                    type="button"
                    aria-label={isWishlisted ? 'Remove from saved items' : 'Save for later'}
                    onClick={() => onToggleWishlist(product.id)}
                    className={`h-11 px-3.5 rounded-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                      isWishlisted
                        ? 'bg-[#FCE6F0] border-[#C2186A]/40 text-[#9E1255]'
                        : 'border-[#3B0D38]/20 text-[#3B0D38] hover:bg-[#F4E9F1]'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
                    {isWishlisted ? 'Saved' : 'Save'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCopyLink}
                  aria-label="Copy product link"
                  className="h-11 w-11 rounded-full inline-flex items-center justify-center border border-[#3B0D38]/20 text-[#3B0D38] hover:bg-[#FEF3D9] transition-colors cursor-pointer shrink-0"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Share with family"
                  className="h-11 w-11 rounded-full inline-flex items-center justify-center border border-[#3B0D38]/20 text-[#C2186A] hover:bg-[#FEF3D9] transition-colors shrink-0"
                >
                  <Share2 className="w-4 h-4" />
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* You May Also Like (Real Catalog Cross-Sell) */}
        {relatedProducts.length > 0 && onSelectProduct && (
          <div className="border-t border-[#3B0D38]/10 bg-[#FAF5F8] px-5 md:px-8 py-5 rounded-b-3xl">
            <p className="text-xs font-bold text-[#3B0D38] mb-3">You May Also Like</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {relatedProducts.map((rel) => (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => onSelectProduct(rel)}
                  className="text-left bg-white rounded-2xl border border-[#3B0D38]/10 p-2 hover:border-[#C2186A]/45 transition-colors cursor-pointer"
                >
                  <div className="aspect-square rounded-xl overflow-hidden bg-[#F6EFF3] mb-2">
                    <SmartImage
                      src={rel.images[0]}
                      alt={rel.title}
                      fallbackLabel={rel.title}
                      className="w-full h-full"
                    />
                  </div>
                  <p className="text-xs font-semibold text-[#280726] line-clamp-1">{rel.title}</p>
                  <p className="text-xs font-bold text-[#C2186A] tabular-nums mt-0.5">
                    {formatPKR(rel.effectivePrice)}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
