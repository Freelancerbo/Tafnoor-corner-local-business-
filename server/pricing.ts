import type { DbProduct } from './db.ts';

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'item';
}

export function normalizePakistanPhone(raw: string): { display: string; normalized: string; waNumber: string } | null {
  const digits = raw.replace(/\D/g, '');
  let normalized = '';
  if (digits.startsWith('92') && digits.length === 12 && digits[2] === '3') {
    normalized = '0' + digits.slice(2);
  } else if (digits.startsWith('0092') && digits.length === 14 && digits[4] === '3') {
    normalized = '0' + digits.slice(4);
  } else if (digits.startsWith('03') && digits.length === 11) {
    normalized = digits;
  } else if (digits.startsWith('3') && digits.length === 10) {
    normalized = '0' + digits;
  } else {
    return null;
  }
  return {
    display: normalized,
    normalized,
    waNumber: '92' + normalized.slice(1),
  };
}

export function safeImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/api/uploads/') || trimmed.startsWith('/src/assets/')) {
    return !trimmed.includes('..');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function parseImagesJson(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string' && safeImageUrl(item)).slice(0, 8);
  } catch {
    return [];
  }
}

export function isLimitedOfferActive(product: DbProduct, nowMs: number = Date.now()): boolean {
  if (!product.limited_offer_enabled) return false;
  if (product.discount_price === null || product.discount_price >= product.price) return false;
  if (product.offer_start) {
    const startMs = Date.parse(product.offer_start);
    if (Number.isNaN(startMs) || nowMs < startMs) return false;
  }
  if (product.offer_end) {
    const endMs = Date.parse(product.offer_end);
    if (Number.isNaN(endMs) || nowMs > endMs) return false;
  }
  return true;
}

export function getEffectivePrice(product: DbProduct, nowMs: number = Date.now()): {
  originalPrice: number;
  effectivePrice: number;
  discountPerUnit: number;
  hasDiscount: boolean;
  isLimitedOfferActive: boolean;
} {
  const limitedActive = isLimitedOfferActive(product, nowMs);
  const regularDiscount =
    !product.limited_offer_enabled &&
    product.discount_price !== null &&
    product.discount_price > 0 &&
    product.discount_price < product.price;

  const hasDiscount = limitedActive || regularDiscount;
  const effectivePrice = hasDiscount && product.discount_price !== null ? product.discount_price : product.price;
  return {
    originalPrice: product.price,
    effectivePrice,
    discountPerUnit: product.price - effectivePrice,
    hasDiscount,
    isLimitedOfferActive: limitedActive,
  };
}

export const ORDER_STATUSES = [
  'New',
  'Confirmed',
  'Packed',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const STOCK_COMMITTED_STATUSES = new Set<string>([
  'Confirmed',
  'Packed',
  'Out for Delivery',
  'Delivered',
]);

export const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  New: ['Confirmed', 'Cancelled'],
  Confirmed: ['Packed', 'Out for Delivery', 'Delivered', 'Cancelled'],
  Packed: ['Out for Delivery', 'Delivered', 'Cancelled'],
  'Out for Delivery': ['Delivered', 'Cancelled'],
  Delivered: ['Cancelled'],
  Cancelled: ['Confirmed'],
};
