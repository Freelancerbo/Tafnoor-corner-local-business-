import { useEffect, useState } from 'react';
import { Check, Eye, Film, Heart, Plus } from 'lucide-react';
import type { Product } from '../types';
import { formatPKR } from '../lib/format';
import { SmartImage } from './SmartImage';

interface ProductCardProps {
  product: Product;
  onSelect: (product: Product) => void;
  onAddToCart: (product: Product) => void;
  isWishlisted?: boolean;
  onToggleWishlist?: (productId: number) => void;
}

export function ProductCard({
  product,
  onSelect,
  onAddToCart,
  isWishlisted = false,
  onToggleWishlist,
}: ProductCardProps) {
  const soldOut = product.stock <= 0;
  const lowStock = product.stock > 0 && product.stock <= 5;
  const [justAdded, setJustAdded] = useState(false);

  useEffect(() => {
    if (!justAdded) return;
    const t = window.setTimeout(() => setJustAdded(false), 1250);
    return () => window.clearTimeout(t);
  }, [justAdded]);

  const handleQuickAdd = () => {
    if (soldOut) return;
    onAddToCart(product);
    setJustAdded(true);
  };

  return (
    <article className="group flex flex-col bg-white arch-card border border-[#300B2E]/10 p-2.5 pb-4 transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-[#C2186A]/35 hover:shadow-[0_18px_36px_rgba(34,6,32,0.08)]">
      {/* Studio Arch Media Frame */}
      <div className="relative">
        <button
          type="button"
          onClick={() => onSelect(product)}
          className="card-sheen relative block w-full aspect-[4/4.45] overflow-hidden arch-frame bg-[#F6EFF3] cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-accent)] focus-visible:ring-offset-2"
        >
          <SmartImage
            src={product.images[0]}
            alt={product.title}
            fallbackLabel={product.title}
            className={`w-full h-full transition-transform duration-500 ease-out group-hover:scale-[1.045] ${soldOut ? 'opacity-55 grayscale-[40%]' : ''}`}
          />

          {/* Subtle bottom hover Quick View veil on desktop */}
          {!soldOut && (
            <span className="pointer-events-none hidden md:flex absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#220620]/70 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200 items-end justify-center pb-3">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-white">
                <Eye className="w-3.5 h-3.5" />
                Quick View
              </span>
            </span>
          )}

          {soldOut && (
            <div className="absolute inset-0 bg-[#220620]/45 flex items-center justify-center">
              <span className="px-3 py-1 rounded-full bg-white text-[#220620] text-xs font-semibold">
                Sold Out
              </span>
            </div>
          )}

          {/* Max 1 quiet text discount label */}
          {!soldOut && product.hasDiscount && product.discountPercent > 0 && (
            <span className="absolute bottom-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-[#C2186A] text-white text-[11px] font-semibold tabular-nums group-hover:opacity-0 md:transition-opacity">
              -{product.discountPercent}%
            </span>
          )}

          {product.videoUrl && (
            <span
              title="Includes How-to Video"
              className="absolute bottom-2.5 right-2.5 w-7 h-7 rounded-full bg-[#220620]/80 text-[#E7BF71] flex items-center justify-center"
            >
              <Film className="w-3.5 h-3.5" />
            </span>
          )}
        </button>

        {onToggleWishlist && (
          <button
            type="button"
            aria-label={isWishlisted ? `Remove ${product.title} from saved` : `Save ${product.title}`}
            onClick={(e) => {
              e.stopPropagation();
              onToggleWishlist(product.id);
            }}
            className={`absolute top-2.5 right-2.5 w-8 h-8 rounded-full flex items-center justify-center transition-all active:scale-90 cursor-pointer ${
              isWishlisted
                ? 'bg-[#C2186A] text-white shadow-sm'
                : 'bg-white/90 text-[#300B2E]/65 hover:text-[#C2186A] hover:bg-white'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${isWishlisted ? 'fill-current' : ''}`} />
          </button>
        )}
      </div>

      {/* Unboxed Editorial Metadata */}
      <div className="flex flex-col flex-1 pt-3.5 px-1.5">
        <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.06em] text-[#300B2E]/55 mb-1 truncate">
          <span className="truncate">{product.categoryName}</span>
          {lowStock && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#9E1255] font-semibold normal-case tracking-normal whitespace-nowrap">
                {product.stock} left
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => onSelect(product)}
          className="text-left font-display text-[15px] md:text-[16px] font-semibold leading-snug text-[#220620] hover:text-[#C2186A] transition-colors line-clamp-2 min-h-[2.6em] cursor-pointer"
        >
          {product.title}
        </button>

        {/* Price + Action Row (uniform baseline across grid) */}
        <div className="mt-auto pt-3 flex items-center justify-between gap-2 border-t border-[#300B2E]/8">
          <div className="flex flex-col leading-tight tabular-nums min-w-0">
            <span className={`text-[15px] font-bold ${product.hasDiscount ? 'text-[#C2186A]' : 'text-[#220620]'}`}>
              {formatPKR(product.effectivePrice)}
            </span>
            {product.hasDiscount ? (
              <span className="text-[11px] text-[#300B2E]/45 line-through mt-0.5">
                {formatPKR(product.price)}
              </span>
            ) : (
              <span className="text-[11px] text-[#300B2E]/50 mt-0.5">Free COD</span>
            )}
          </div>

          <button
            type="button"
            disabled={soldOut}
            onClick={handleQuickAdd}
            aria-label={soldOut ? 'Sold out' : `Add ${product.title} to cart`}
            className={`royal-btn-sheen inline-flex items-center gap-1 px-3 py-2 rounded-full text-xs font-semibold transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer active:scale-95 ${
              soldOut
                ? 'bg-[#300B2E]/8 text-[#300B2E]/40 cursor-not-allowed'
                : justAdded
                ? 'bg-[var(--brand-accent-hover)] text-white animate-bag-pop'
                : 'text-white hover:bg-[var(--brand-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-accent)]'
            }`}
            style={!soldOut && !justAdded ? { backgroundColor: 'var(--brand-deep)' } : undefined}
          >
            {justAdded ? (
              <>
                <Check className="w-3.5 h-3.5" strokeWidth={2.4} />
                Added
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" strokeWidth={2.2} />
                {soldOut ? 'Sold Out' : 'Add'}
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
}
