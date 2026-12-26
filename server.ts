import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response, type NextFunction } from 'express';
import multer from 'multer';
import { z } from 'zod';
import {
  db,
  initDatabase,
  runInTransaction,
  UPLOADS_DIR,
  type DbCategory,
  type DbCoupon,
  type DbDemand,
  type DbFeedback,
  type DbOrder,
  type DbOrderItem,
  type DbProduct,
  type DbSettings,
  type DbSupplier,
} from './server/db.ts';
import {
  getEmailServiceStatus,
  sendOrderConfirmationEmails,
  sendTestEmail,
} from './server/email.ts';
import {
  OWNER_EMAIL,
  checkLoginRateLimit,
  clearFailedLogins,
  createSession,
  extractBearerToken,
  hasEnvPassword,
  isSetupRequired,
  isStrongPassword,
  recordFailedLogin,
  requireAdminAuth,
  revokeAllSessions,
  revokeSession,
  saveOwnerPassword,
  verifyOwnerLogin,
  type AuthedRequest,
} from './server/auth.ts';
import {
  ALLOWED_TRANSITIONS,
  ORDER_STATUSES,
  STOCK_COMMITTED_STATUSES,
  getEffectivePrice,
  normalizePakistanPhone,
  parseImagesJson,
  safeImageUrl,
  slugify,
} from './server/pricing.ts';
import {
  ALLOWED_TTS_VOICES,
  chatWithShopAssistant,
  generateDropshippingListings,
  generateProductHowToScript,
  generateVideoVoiceoverClips,
  parseWhatsappToProducts,
} from './server/gemini.ts';
import {
  ensureDropshippingSupplier,
  fetchArabiaCatalog,
  fetchDropshippingProductUrl,
  fetchHhcCatalog,
  getDropshippingStatus,
  isSafeExternalUrl,
  type DropshippingPlatform,
} from './server/dropshipping.ts';

initDatabase();

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use(express.json({ limit: '1mb' }));

// Security headers (never set X-Frame-Options because preview runs in an iframe)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Safe helper to map DB rows to API DTOs
function mapSettings(row: DbSettings) {
  return {
    storeName: row.store_name,
    tagline: row.tagline,
    logoUrl: row.logo_url,
    whatsappDisplay: row.whatsapp_display,
    whatsappLink: row.whatsapp_link,
    deliveryText: row.delivery_text,
    city: row.city,
    lowStockThreshold: row.low_stock_threshold,
    themeTemplate:
      row.theme_template === 'obsidian_gold' || row.theme_template === 'emerald_ivory'
        ? row.theme_template
        : 'royal_atelier',
  };
}

function mapCategory(row: DbCategory & { product_count?: number }) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    imageUrl: row.image_url,
    sortOrder: row.sort_order,
    productCount: row.product_count ?? undefined,
  };
}

function mapProduct(
  row: DbProduct & { category_name?: string; category_slug?: string; supplier_name?: string | null },
  includeSupplier = false
) {
  const pricing = getEffectivePrice(row);
  const discountPercent =
    pricing.hasDiscount && row.price > 0
      ? Math.round(((row.price - pricing.effectivePrice) / row.price) * 100)
      : 0;
  const base = {
    id: row.id,
    title: row.title,
    slug: row.slug,
    description: row.description,
    categoryId: row.category_id,
    categoryName: row.category_name || '',
    categorySlug: row.category_slug || '',
    price: row.price,
    discountPrice: row.discount_price,
    effectivePrice: pricing.effectivePrice,
    hasDiscount: pricing.hasDiscount,
    discountPercent,
    stock: row.stock,
    images: parseImagesJson(row.images_json),
    videoUrl: row.video_url || '',
    isSeasonalPick: Boolean(row.is_seasonal_pick),
    limitedOfferEnabled: Boolean(row.limited_offer_enabled),
    isLimitedOfferActive: pricing.isLimitedOfferActive,
    offerStart: row.offer_start,
    offerEnd: row.offer_end,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
  if (includeSupplier) {
    return {
      ...base,
      costPrice: row.cost_price ?? null,
      supplierId: row.supplier_id,
      supplierName: row.supplier_name || null,
      sourcePlatform:
        row.source_platform === 'hhc' || row.source_platform === 'arabia'
          ? row.source_platform
          : '',
      sourceSku: row.source_sku || '',
      sourceUrl: row.source_url || '',
    };
  }
  return base;
}

function mapOrder(row: DbOrder, items: DbOrderItem[]) {
  const phoneInfo = normalizePakistanPhone(row.phone);
  return {
    id: row.id,
    orderNumber: row.order_number,
    customerName: row.customer_name,
    customerEmail: row.customer_email || '',
    phone: row.phone,
    waNumber: phoneInfo ? phoneInfo.waNumber : row.phone.replace(/\D/g, ''),
    address: row.address,
    city: row.city,
    note: row.note,
    subtotal: row.subtotal,
    discount: row.discount,
    couponCode: row.coupon_code || '',
    couponDiscount: row.coupon_discount || 0,
    courierName: row.courier_name || '',
    trackingNumber: row.tracking_number || '',
    deliveryFee: row.delivery_fee,
    total: row.total,
    status: row.status,
    stockDeducted: Boolean(row.stock_deducted),
    items: items.map((it) => ({
      id: it.id,
      productId: it.product_id,
      productTitle: it.product_title,
      productImage: it.product_image,
      originalPrice: it.original_price,
      unitPrice: it.unit_price,
      quantity: it.quantity,
      lineTotal: it.line_total,
    })),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function getSettingsRow(): DbSettings {
  return db.prepare(`SELECT * FROM store_settings WHERE id = 1`).get() as unknown as DbSettings;
}

function getUniqueSlug(table: 'products' | 'categories', baseTitle: string, excludeId?: number): string {
  const base = slugify(baseTitle);
  let candidate = base;
  let counter = 2;
  while (true) {
    const existing = excludeId
      ? db.prepare(`SELECT id FROM ${table} WHERE slug = ? AND id != ?`).get(candidate, excludeId)
      : db.prepare(`SELECT id FROM ${table} WHERE slug = ?`).get(candidate);
    if (!existing) return candidate;
    candidate = `${base}-${counter++}`;
  }
}

function validateAndGetImageMagic(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;
  // JPEG
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
  // PNG
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) return 'png';
  // GIF
  if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x38) return 'gif';
  // WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) return 'webp';
  return null;
}

// Configure multer in memory so we can inspect magic bytes before persisting safely
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowed.includes(file.mimetype)) {
      cb(new Error('Only JPG, PNG, WEBP, or GIF images are allowed.'));
      return;
    }
    cb(null, true);
  },
});

function validateAndGetVideoMagic(buffer: Buffer): 'webm' | 'mp4' | null {
  if (buffer.length < 16) return null;
  // WebM / Matroska EBML header: 1A 45 DF A3
  if (
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    return 'webm';
  }
  // ISO BMFF (MP4 / M4V / MOV): "ftyp" at offset 4..8
  if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    return 'mp4';
  }
  return null;
}

function safeVideoUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/api/uploads/')) {
    return /^\/api\/uploads\/[a-zA-Z0-9_-]+\.(webm|mp4)$/.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const videoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const mime = (file.mimetype || '').split(';')[0].trim().toLowerCase();
    const allowed = ['video/webm', 'video/mp4', 'video/quicktime', 'application/octet-stream'];
    if (!allowed.includes(mime)) {
      cb(new Error('Only WebM or MP4 videos are allowed.'));
      return;
    }
    cb(null, true);
  },
});

function evaluateCouponCode(
  rawCode: string | undefined,
  netBeforeCoupon: number
): { couponCode: string; couponDiscount: number; couponError: string | null } {
  const cleaned = String(rawCode || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!cleaned) {
    return { couponCode: '', couponDiscount: 0, couponError: null };
  }
  const coupon = db
    .prepare(`SELECT * FROM coupons WHERE UPPER(code) = ?`)
    .get(cleaned) as unknown as DbCoupon | undefined;
  if (!coupon || !coupon.is_active) {
    return { couponCode: '', couponDiscount: 0, couponError: 'Promo code is invalid or inactive.' };
  }
  if (coupon.expires_at) {
    const expMs = Date.parse(coupon.expires_at);
    if (!Number.isNaN(expMs) && expMs < Date.now()) {
      return { couponCode: '', couponDiscount: 0, couponError: 'This promo code has expired.' };
    }
  }
  if (coupon.max_uses !== null && coupon.used_count >= coupon.max_uses) {
    return { couponCode: '', couponDiscount: 0, couponError: 'This promo code usage limit is reached.' };
  }
  if (coupon.min_order_pkr > 0 && netBeforeCoupon < coupon.min_order_pkr) {
    return {
      couponCode: '',
      couponDiscount: 0,
      couponError: `Minimum order PKR ${coupon.min_order_pkr.toLocaleString('en-PK')} required for ${coupon.code}.`,
    };
  }
  let discountAmt =
    coupon.discount_type === 'percent'
      ? Math.round((netBeforeCoupon * Math.min(90, coupon.discount_value)) / 100)
      : Math.round(coupon.discount_value);
  discountAmt = Math.max(0, Math.min(discountAmt, Math.max(0, netBeforeCoupon - 1)));
  return {
    couponCode: coupon.code,
    couponDiscount: discountAmt,
    couponError: null,
  };
}

function computeCartQuoteInternal(
  rawItems: Array<{ productId: number; quantity: number }>,
  rawCouponCode?: string
) {
  // Merge duplicate productIds
  const merged = new Map<number, number>();
  for (const item of rawItems) {
    merged.set(item.productId, (merged.get(item.productId) || 0) + item.quantity);
  }

  let subtotal = 0;
  let discount = 0;
  let hasIssues = false;
  const quotedItems: Array<{
    productId: number;
    title: string;
    image: string;
    originalPrice: number;
    unitPrice: number;
    quantity: number;
    stock: number;
    lineTotal: number;
    lineDiscount: number;
    hasDiscount: boolean;
    available: boolean;
    error?: string;
  }> = [];

  for (const [productId, requestedQty] of merged.entries()) {
    const row = db
      .prepare(`SELECT * FROM products WHERE id = ? AND is_active = 1`)
      .get(productId) as unknown as DbProduct | undefined;

    if (!row) {
      hasIssues = true;
      quotedItems.push({
        productId,
        title: 'Product no longer available',
        image: '',
        originalPrice: 0,
        unitPrice: 0,
        quantity: requestedQty,
        stock: 0,
        lineTotal: 0,
        lineDiscount: 0,
        hasDiscount: false,
        available: false,
        error: 'This product is no longer available.',
      });
      continue;
    }

    const pricing = getEffectivePrice(row);
    const images = parseImagesJson(row.images_json);
    const qty = Math.max(1, Math.min(99, Math.floor(requestedQty)));

    let available = true;
    let error: string | undefined;
    if (row.stock <= 0) {
      available = false;
      hasIssues = true;
      error = 'Sold out.';
    } else if (qty > row.stock) {
      available = false;
      hasIssues = true;
      error = `Only ${row.stock} left in stock.`;
    }

    const lineSubtotal = pricing.originalPrice * qty;
    const lineDiscount = pricing.discountPerUnit * qty;
    const lineTotal = pricing.effectivePrice * qty;

    if (available) {
      subtotal += lineSubtotal;
      discount += lineDiscount;
    }

    quotedItems.push({
      productId: row.id,
      title: row.title,
      image: images[0] || '',
      originalPrice: pricing.originalPrice,
      unitPrice: pricing.effectivePrice,
      quantity: qty,
      stock: row.stock,
      lineTotal,
      lineDiscount,
      hasDiscount: pricing.hasDiscount,
      available,
      error,
    });
  }

  const netBeforeCoupon = Math.max(0, subtotal - discount);
  const couponEval = evaluateCouponCode(rawCouponCode, netBeforeCoupon);
  const totalDiscount = discount + couponEval.couponDiscount;

  return {
    items: quotedItems,
    subtotal,
    discount: totalDiscount,
    couponCode: couponEval.couponCode,
    couponDiscount: couponEval.couponDiscount,
    couponError: couponEval.couponError,
    deliveryFee: 0,
    total: Math.max(0, subtotal - totalDiscount),
    hasIssues,
  };
}

// ---------- Validation schemas ----------

const cartItemSchema = z.object({
  productId: z.number().int().positive(),
  quantity: z.number().int().min(1).max(99),
});

const cartQuoteSchema = z.object({
  items: z.array(cartItemSchema).max(50),
  couponCode: z.string().trim().max(40).optional().default(''),
});

const createOrderSchema = z.object({
  customerName: z.string().trim().min(2, 'Please enter your full name.').max(100),
  customerEmail: z
    .string()
    .trim()
    .max(160)
    .optional()
    .default('')
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Please enter a valid email address.'),
  phone: z.string().trim().min(10, 'Please enter a valid Pakistani mobile number.').max(24),
  address: z.string().trim().min(6, 'Please enter your full delivery address.').max(300),
  city: z.string().trim().min(2, 'Please enter your city.').max(80),
  note: z.string().trim().max(300).optional().default(''),
  couponCode: z.string().trim().max(40).optional().default(''),
  idempotencyKey: z.string().trim().min(8).max(100),
  items: z.array(cartItemSchema).min(1, 'Your cart is empty.').max(50),
});

const setupPasswordSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(10).max(128),
  confirmPassword: z.string().min(10).max(128),
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(128),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(10).max(128),
  confirmPassword: z.string().min(10).max(128),
});

const categorySchema = z.object({
  name: z.string().trim().min(2, 'Category name is required.').max(60),
  imageUrl: z.string().trim().max(500).optional().default(''),
  sortOrder: z.number().int().min(0).max(999).optional().default(0),
});

const productSchema = z
  .object({
    title: z.string().trim().min(2, 'Product title is required.').max(140),
    description: z.string().trim().max(2500).optional().default(''),
    categoryId: z.number().int().positive('Please select a category.'),
    supplierId: z.number().int().positive().nullable().optional().default(null),
    price: z.number().int().positive('Price must be greater than 0 PKR.').max(10_000_000),
    discountPrice: z.number().int().positive().max(10_000_000).nullable().optional().default(null),
    costPrice: z.number().int().min(0).max(10_000_000).nullable().optional().default(null),
    stock: z.number().int().min(0, 'Stock cannot be negative.').max(1_000_000),
    images: z.array(z.string().trim().max(500)).max(8).optional().default([]),
    videoUrl: z.string().trim().max(500).optional().default(''),
    isSeasonalPick: z.boolean().optional().default(false),
    limitedOfferEnabled: z.boolean().optional().default(false),
    offerStart: z.string().trim().max(40).nullable().optional().default(null),
    offerEnd: z.string().trim().max(40).nullable().optional().default(null),
    isActive: z.boolean().optional().default(true),
    sourcePlatform: z.enum(['', 'hhc', 'arabia']).optional().default(''),
    sourceSku: z.string().trim().max(80).optional().default(''),
    sourceUrl: z.string().trim().max(500).optional().default(''),
  })
  .superRefine((data, ctx) => {
    if (data.discountPrice !== null && data.discountPrice >= data.price) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Discount price must be lower than the original price.',
        path: ['discountPrice'],
      });
    }
    if (data.limitedOfferEnabled) {
      if (data.discountPrice === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Please set a discount price for the limited-time offer.',
          path: ['discountPrice'],
        });
      }
      if (!data.offerStart || !data.offerEnd) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Please set both start and end date/time for the limited-time offer.',
          path: ['offerEnd'],
        });
      } else {
        const s = Date.parse(data.offerStart);
        const e = Date.parse(data.offerEnd);
        if (Number.isNaN(s) || Number.isNaN(e) || e <= s) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Offer end date must be after the start date.',
            path: ['offerEnd'],
          });
        }
      }
    }
    for (const img of data.images) {
      if (!safeImageUrl(img)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Invalid image URL provided.',
          path: ['images'],
        });
      }
    }
    if (data.videoUrl && !safeVideoUrl(data.videoUrl)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Invalid video URL provided.',
        path: ['videoUrl'],
      });
    }
    if (data.sourceUrl && !isSafeExternalUrl(data.sourceUrl)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Invalid source URL provided.',
        path: ['sourceUrl'],
      });
    }
  });

const supplierSchema = z.object({
  name: z.string().trim().min(2, 'Supplier name is required.').max(120),
  phone: z.string().trim().max(30).optional().default(''),
  address: z.string().trim().max(300).optional().default(''),
  itemsSupplied: z.string().trim().max(500).optional().default(''),
  balanceOwed: z.number().int().min(0).max(100_000_000).optional().default(0),
});

const settingsSchema = z.object({
  storeName: z.string().trim().min(2).max(80),
  tagline: z.string().trim().min(2).max(140),
  logoUrl: z.string().trim().max(500).optional().default(''),
  whatsappDisplay: z.string().trim().min(10).max(24),
  deliveryText: z.string().trim().min(3).max(160),
  city: z.string().trim().min(2).max(100),
  lowStockThreshold: z.number().int().min(1).max(100).default(5),
  themeTemplate: z.enum(['royal_atelier', 'obsidian_gold', 'emerald_ivory']).optional().default('royal_atelier'),
});

const statusUpdateSchema = z.object({
  status: z.enum(ORDER_STATUSES),
});

function formatZodError(err: z.ZodError): string {
  return err.issues[0]?.message || 'Invalid input provided.';
}

// ---------- Public upload serving (strict path confinement) ----------

app.get('/api/uploads/:filename', (req, res) => {
  const filename = path.basename(req.params.filename);
  if (!/^[a-zA-Z0-9_-]+\.(jpg|png|webp|gif|webm|mp4)$/.test(filename)) {
    res.status(400).json({ error: 'Invalid filename.' });
    return;
  }
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.sendFile(resolved);
});

// ---------- Public storefront routes (NO admin data ever exposed!) ----------

app.get('/api/storefront', (_req, res) => {
  const settings = mapSettings(getSettingsRow());
  const categories = (
    db
      .prepare(`
        SELECT c.*, COUNT(p.id) AS product_count
        FROM categories c
        LEFT JOIN products p ON p.category_id = c.id AND p.is_active = 1
        GROUP BY c.id
        ORDER BY c.sort_order ASC, c.id ASC
      `)
      .all() as unknown as Array<DbCategory & { product_count: number }>
  ).map(mapCategory);

  const productsRows = db
    .prepare(`
      SELECT p.*, c.name AS category_name, c.slug AS category_slug
      FROM products p
      JOIN categories c ON c.id = p.category_id
      WHERE p.is_active = 1
      ORDER BY p.created_at DESC, p.id DESC
    `)
    .all() as unknown as Array<DbProduct & { category_name: string; category_slug: string }>;

  const products = productsRows.map((r) => mapProduct(r, false));
  const seasonalPicks = products.filter((p) => p.isSeasonalPick);
  const limitedOffers = products.filter((p) => p.isLimitedOfferActive);

  res.json({
    settings,
    categories,
    seasonalPicks,
    limitedOffers,
    products,
  });
});

app.get('/api/products', (req, res) => {
  const categorySlug = typeof req.query.category === 'string' ? req.query.category.trim() : '';
  const queryText = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
  const onlySeasonal = req.query.seasonal === '1';
  const onlyOffers = req.query.offers === '1';

  const clauses: string[] = ['p.is_active = 1'];
  const params: Array<string | number> = [];

  if (categorySlug && categorySlug !== 'all') {
    clauses.push('c.slug = ?');
    params.push(categorySlug);
  }
  if (queryText) {
    clauses.push('(LOWER(p.title) LIKE ? OR LOWER(p.description) LIKE ? OR LOWER(c.name) LIKE ?)');
    const like = `%${queryText.toLowerCase()}%`;
    params.push(like, like, like);
  }
  if (onlySeasonal) {
    clauses.push('p.is_seasonal_pick = 1');
  }

  const sql = `
    SELECT p.*, c.name AS category_name, c.slug AS category_slug
    FROM products p
    JOIN categories c ON c.id = p.category_id
    WHERE ${clauses.join(' AND ')}
    ORDER BY p.created_at DESC, p.id DESC
  `;

  const rows = db.prepare(sql).all(...params) as unknown as Array<
    DbProduct & { category_name: string; category_slug: string }
  >;
  let mapped = rows.map((r) => mapProduct(r, false));
  if (onlyOffers) {
    mapped = mapped.filter((p) => p.isLimitedOfferActive);
  }
  res.json({ products: mapped });
});

app.get('/api/products/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid product ID.' });
    return;
  }
  const row = db
    .prepare(`
      SELECT p.*, c.name AS category_name, c.slug AS category_slug
      FROM products p
      JOIN categories c ON c.id = p.category_id
      WHERE p.id = ? AND p.is_active = 1
    `)
    .get(id) as unknown as (DbProduct & { category_name: string; category_slug: string }) | undefined;

  if (!row) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  res.json({ product: mapProduct(row, false) });
});

app.post('/api/cart/quote', (req, res) => {
  const parsed = cartQuoteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  res.json(computeCartQuoteInternal(parsed.data.items, parsed.data.couponCode));
});

app.post('/api/orders', async (req, res) => {
  const parsed = createOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const phoneInfo = normalizePakistanPhone(parsed.data.phone);
  if (!phoneInfo) {
    res.status(400).json({
      error: 'Please enter a valid Pakistani mobile number (e.g., 03099709880).',
    });
    return;
  }

  // Merge duplicate productIds
  const merged = new Map<number, number>();
  for (const item of parsed.data.items) {
    merged.set(item.productId, (merged.get(item.productId) || 0) + item.quantity);
  }
  const canonicalItems = Array.from(merged.entries())
    .sort(([a], [b]) => a - b)
    .map(([productId, quantity]) => ({ productId, quantity }));

  const fingerprint = crypto
    .createHash('sha256')
    .update(`${phoneInfo.normalized}|${JSON.stringify(canonicalItems)}`)
    .digest('hex');

  try {
    const result = runInTransaction(() => {
      // 1. Idempotency check
      const existingByKey = db
        .prepare(`SELECT * FROM orders WHERE idempotency_key = ?`)
        .get(parsed.data.idempotencyKey) as unknown as DbOrder | undefined;
      if (existingByKey) {
        const items = db
          .prepare(`SELECT * FROM order_items WHERE order_id = ?`)
          .all(existingByKey.id) as unknown as DbOrderItem[];
        return { order: mapOrder(existingByKey, items), duplicate: true };
      }

      // 2. Recent identical order guard (within 2 minutes)
      const twoMinAgo = new Date(Date.now() - 2 * 60 * 1000).toISOString();
      const recentDup = db
        .prepare(`SELECT * FROM orders WHERE fingerprint = ? AND created_at >= ? ORDER BY id DESC LIMIT 1`)
        .get(fingerprint, twoMinAgo) as unknown as DbOrder | undefined;
      if (recentDup) {
        const items = db
          .prepare(`SELECT * FROM order_items WHERE order_id = ?`)
          .all(recentDup.id) as unknown as DbOrderItem[];
        return { order: mapOrder(recentDup, items), duplicate: true };
      }

      // 3. Re-compute all prices, promo coupon discount, and verify stock strictly on the server
      const quote = computeCartQuoteInternal(canonicalItems, parsed.data.couponCode);
      if (quote.hasIssues || quote.items.length === 0) {
        const problem = quote.items.find((it) => !it.available);
        throw Object.assign(
          new Error(
            problem
              ? `${problem.title}: ${problem.error || 'Unavailable'}`
              : 'Some items in your cart are unavailable.'
          ),
          { statusCode: 400 }
        );
      }
      if (parsed.data.couponCode.trim() && quote.couponError) {
        throw Object.assign(new Error(quote.couponError), { statusCode: 400 });
      }

      const now = new Date().toISOString();

      // 4. Upsert customer from order
      const existingCust = db
        .prepare(`SELECT id FROM customers WHERE phone_normalized = ?`)
        .get(phoneInfo.normalized) as { id: number } | undefined;

      let customerId: number;
      if (existingCust) {
        customerId = existingCust.id;
        db.prepare(`
          UPDATE customers
          SET name = ?, phone_display = ?, address = ?, city = ?, email = CASE WHEN ? != '' THEN ? ELSE email END, updated_at = ?
          WHERE id = ?
        `).run(
          parsed.data.customerName,
          phoneInfo.display,
          parsed.data.address,
          parsed.data.city,
          parsed.data.customerEmail || '',
          parsed.data.customerEmail || '',
          now,
          customerId
        );
      } else {
        const insertCust = db
          .prepare(`
            INSERT INTO customers (phone_normalized, phone_display, name, address, city, email, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `)
          .run(
            phoneInfo.normalized,
            phoneInfo.display,
            parsed.data.customerName,
            parsed.data.address,
            parsed.data.city,
            parsed.data.customerEmail || '',
            now,
            now
          );
        customerId = Number(insertCust.lastInsertRowid);
      }

      // 5. Allocate sequential order number
      const seqRow = db.prepare(`SELECT next_num FROM order_sequence WHERE id = 1`).get() as { next_num: number };
      const orderNumber = `TC-${seqRow.next_num}`;
      db.prepare(`UPDATE order_sequence SET next_num = ? WHERE id = 1`).run(seqRow.next_num + 1);

      // 5b. Atomically increment coupon usage inside transaction if applied
      if (quote.couponCode) {
        const couponRes = db
          .prepare(`
            UPDATE coupons
            SET used_count = used_count + 1, updated_at = ?
            WHERE code = ? AND is_active = 1 AND (max_uses IS NULL OR used_count < max_uses)
          `)
          .run(now, quote.couponCode);
        if (couponRes.changes !== 1) {
          throw Object.assign(new Error('This promo code is no longer available.'), { statusCode: 400 });
        }
      }

      // 6. Insert order (status='New', stock_deducted=0 -> reduces on Confirmation)
      const insertOrder = db
        .prepare(`
          INSERT INTO orders (
            order_number, idempotency_key, fingerprint, customer_id,
            customer_name, customer_email, phone, address, city, note,
            subtotal, discount, coupon_code, coupon_discount, delivery_fee, total, status, stock_deducted,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'New', 0, ?, ?)
        `)
        .run(
          orderNumber,
          parsed.data.idempotencyKey,
          fingerprint,
          customerId,
          parsed.data.customerName,
          parsed.data.customerEmail || '',
          phoneInfo.display,
          parsed.data.address,
          parsed.data.city,
          parsed.data.note || '',
          quote.subtotal,
          quote.discount,
          quote.couponCode || '',
          quote.couponDiscount || 0,
          quote.total,
          now,
          now
        );

      const orderId = Number(insertOrder.lastInsertRowid);
      const insertItem = db.prepare(`
        INSERT INTO order_items (
          order_id, product_id, product_title, product_image,
          original_price, unit_price, cost_price, quantity, line_total
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const getCostStmt = db.prepare(`SELECT cost_price FROM products WHERE id = ?`);

      for (const it of quote.items) {
        const costRow = getCostStmt.get(it.productId) as { cost_price: number | null } | undefined;
        insertItem.run(
          orderId,
          it.productId,
          it.title,
          it.image,
          it.originalPrice,
          it.unitPrice,
          costRow?.cost_price ?? null,
          it.quantity,
          it.lineTotal
        );
      }

      const orderRow = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(orderId) as unknown as DbOrder;
      const orderItems = db
        .prepare(`SELECT * FROM order_items WHERE order_id = ?`)
        .all(orderId) as unknown as DbOrderItem[];
      return { order: mapOrder(orderRow, orderItems), duplicate: false };
    });

    const settings = getSettingsRow();
    let emailResult: { sent: boolean; status: 'sent' | 'not_configured' | 'skipped' | 'failed' } = {
      sent: false,
      status: getEmailServiceStatus().configured ? 'skipped' : 'not_configured',
    };

    if (!result.duplicate) {
      const sendRes = await sendOrderConfirmationEmails({
        orderNumber: result.order.orderNumber,
        customerName: result.order.customerName,
        customerEmail: result.order.customerEmail || '',
        phone: result.order.phone,
        address: result.order.address,
        city: result.order.city,
        note: result.order.note,
        subtotal: result.order.subtotal,
        discount: result.order.discount,
        couponCode: result.order.couponCode,
        total: result.order.total,
        items: result.order.items.map((it) => ({
          productTitle: it.productTitle,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          lineTotal: it.lineTotal,
        })),
        storeName: settings.store_name,
        storeCity: settings.city,
        storeWhatsappDisplay: settings.whatsapp_display,
        storeWhatsappLink: settings.whatsapp_link,
        createdAt: result.order.createdAt,
      });
      emailResult = { sent: sendRes.sent, status: sendRes.status };
    }

    res.status(result.duplicate ? 200 : 201).json({
      ...result,
      emailStatus: emailResult.status,
      emailSent: emailResult.sent,
      storeWhatsapp: settings.whatsapp_link,
    });
  } catch (err: unknown) {
    const statusCode = (err as { statusCode?: number })?.statusCode || 500;
    const message = err instanceof Error ? err.message : 'Unable to place order.';
    res.status(statusCode).json({ error: message });
  }
});

// ---------- Admin Auth Routes ----------

app.get('/api/admin/auth/status', (req, res) => {
  const token = extractBearerToken(req);
  let authenticated = false;
  if (token) {
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const session = db
      .prepare(`SELECT expires_at FROM admin_sessions WHERE token_hash = ?`)
      .get(tokenHash) as { expires_at: string } | undefined;
    authenticated = Boolean(session && new Date(session.expires_at).getTime() > Date.now());
  }
  res.json({
    setupRequired: isSetupRequired(),
    email: OWNER_EMAIL,
    usesEnvPassword: hasEnvPassword(),
    authenticated,
  });
});

app.post('/api/admin/auth/setup', (req, res) => {
  if (!isSetupRequired()) {
    res.status(409).json({ error: 'Admin password is already configured. Please sign in.' });
    return;
  }

  const parsed = setupPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  if (parsed.data.email.trim().toLowerCase() !== OWNER_EMAIL) {
    res.status(403).json({ error: `Only the store owner email (${OWNER_EMAIL}) can complete setup.` });
    return;
  }

  if (parsed.data.password !== parsed.data.confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }

  const strengthErr = isStrongPassword(parsed.data.password);
  if (strengthErr) {
    res.status(400).json({ error: strengthErr });
    return;
  }

  // Atomic check-and-claim so two concurrent requests cannot both claim setup
  try {
    const session = runInTransaction(() => {
      if (!isSetupRequired()) {
        throw Object.assign(new Error('Admin password is already configured.'), { statusCode: 409 });
      }
      saveOwnerPassword(OWNER_EMAIL, parsed.data.password);
      return createSession(OWNER_EMAIL);
    });
    res.status(201).json({ token: session.token, expiresAt: session.expiresAt, email: OWNER_EMAIL });
  } catch (err: unknown) {
    const statusCode = (err as { statusCode?: number })?.statusCode || 500;
    const message = err instanceof Error ? err.message : 'Unable to save password.';
    res.status(statusCode).json({ error: message });
  }
});

app.post('/api/admin/auth/login', (req, res) => {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const rate = checkLoginRateLimit(ip);
  if (!rate.allowed) {
    res.status(429).json({
      error: `Too many failed attempts. Please wait ${rate.retryAfterSec} seconds and try again.`,
    });
    return;
  }

  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid email and password.' });
    return;
  }

  if (!verifyOwnerLogin(parsed.data.email, parsed.data.password)) {
    recordFailedLogin(ip);
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  clearFailedLogins(ip);
  const session = createSession(OWNER_EMAIL);
  res.json({ token: session.token, expiresAt: session.expiresAt, email: OWNER_EMAIL });
});

app.post('/api/admin/auth/logout', requireAdminAuth, (req: AuthedRequest, res) => {
  if (req.sessionToken) {
    revokeSession(req.sessionToken);
  }
  res.json({ ok: true });
});

app.post('/api/admin/auth/change-password', requireAdminAuth, (req: AuthedRequest, res) => {
  if (hasEnvPassword()) {
    res.status(400).json({
      error: 'Password is currently managed via the ADMIN_PASSWORD environment variable.',
    });
    return;
  }

  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  if (parsed.data.newPassword !== parsed.data.confirmPassword) {
    res.status(400).json({ error: 'New passwords do not match.' });
    return;
  }
  const strengthErr = isStrongPassword(parsed.data.newPassword);
  if (strengthErr) {
    res.status(400).json({ error: strengthErr });
    return;
  }
  if (!verifyOwnerLogin(OWNER_EMAIL, parsed.data.currentPassword)) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }

  saveOwnerPassword(OWNER_EMAIL, parsed.data.newPassword);
  revokeAllSessions();
  const newSession = createSession(OWNER_EMAIL);
  res.json({ ok: true, token: newSession.token, expiresAt: newSession.expiresAt });
});

// ---------- Protected Admin API Router ----------

const adminRouter = express.Router();
adminRouter.use(requireAdminAuth);

// Safe image upload endpoint (product photos & store logo)
adminRouter.post('/upload', (req: Request, res: Response, next: NextFunction) => {
  upload.single('image')(req, res, (err: unknown) => {
    if (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed.';
      res.status(400).json({ error: msg });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'No image file provided.' });
      return;
    }
    const ext = validateAndGetImageMagic(req.file.buffer);
    if (!ext) {
      res.status(400).json({ error: 'Uploaded file is not a valid image.' });
      return;
    }
    const filename = `img_${crypto.randomBytes(12).toString('hex')}.${ext}`;
    const destPath = path.resolve(UPLOADS_DIR, filename);
    if (!destPath.startsWith(UPLOADS_DIR + path.sep)) {
      next(new Error('Invalid upload path.'));
      return;
    }
    fs.writeFileSync(destPath, req.file.buffer);
    res.status(201).json({ url: `/api/uploads/${filename}` });
  });
});

// Safe product video upload endpoint (WebM/MP4 magic-byte checked)
adminRouter.post('/upload-video', (req: Request, res: Response, next: NextFunction) => {
  videoUpload.single('video')(req, res, (err: unknown) => {
    if (err) {
      const msg = err instanceof Error ? err.message : 'Video upload failed.';
      res.status(400).json({ error: msg });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'No video file provided.' });
      return;
    }
    const ext = validateAndGetVideoMagic(req.file.buffer);
    if (!ext) {
      res.status(400).json({ error: 'Uploaded file is not a valid WebM or MP4 video.' });
      return;
    }
    const filename = `vid_${crypto.randomBytes(12).toString('hex')}.${ext}`;
    const destPath = path.resolve(UPLOADS_DIR, filename);
    if (!destPath.startsWith(UPLOADS_DIR + path.sep)) {
      next(new Error('Invalid video upload path.'));
      return;
    }
    fs.writeFileSync(destPath, req.file.buffer);
    res.status(201).json({ url: `/api/uploads/${filename}` });
  });
});

// Dashboard summary (using Pakistan Standard Time UTC+5 for "today")
adminRouter.get('/dashboard', (_req, res) => {
  const settings = getSettingsRow();
  const nowPkt = new Date(Date.now() + 5 * 60 * 60 * 1000);
  const pktDateStr = nowPkt.toISOString().slice(0, 10);
  const pktStartUtc = new Date(`${pktDateStr}T00:00:00+05:00`).toISOString();
  const pktEndUtc = new Date(`${pktDateStr}T23:59:59.999+05:00`).toISOString();

  const todayStats = db
    .prepare(`
      SELECT
        COUNT(*) AS today_orders,
        COALESCE(SUM(CASE WHEN status != 'Cancelled' THEN total ELSE 0 END), 0) AS today_sales
      FROM orders
      WHERE created_at >= ? AND created_at <= ?
    `)
    .get(pktStartUtc, pktEndUtc) as { today_orders: number; today_sales: number };

  const pendingRow = db
    .prepare(`SELECT COUNT(*) AS cnt FROM orders WHERE status IN ('New', 'Confirmed', 'Packed', 'Out for Delivery')`)
    .get() as { cnt: number };

  const prodCountRow = db.prepare(`SELECT COUNT(*) AS cnt FROM products`).get() as { cnt: number };
  const custCountRow = db.prepare(`SELECT COUNT(*) AS cnt FROM customers`).get() as { cnt: number };

  const lowStockRows = db
    .prepare(`
      SELECT p.*, c.name AS category_name, c.slug AS category_slug, s.name AS supplier_name
      FROM products p
      JOIN categories c ON c.id = p.category_id
      LEFT JOIN suppliers s ON s.id = p.supplier_id
      WHERE p.stock <= ?
      ORDER BY p.stock ASC, p.title ASC
      LIMIT 20
    `)
    .all(settings.low_stock_threshold) as unknown as Array<
      DbProduct & { category_name: string; category_slug: string; supplier_name: string | null }
    >;

  const recentOrderRows = db
    .prepare(`SELECT * FROM orders ORDER BY created_at DESC, id DESC LIMIT 8`)
    .all() as unknown as DbOrder[];

  const recentOrders = recentOrderRows.map((row) => {
    const items = db
      .prepare(`SELECT * FROM order_items WHERE order_id = ?`)
      .all(row.id) as unknown as DbOrderItem[];
    return mapOrder(row, items);
  });

  res.json({
    todayOrders: todayStats.today_orders,
    todaySales: todayStats.today_sales,
    pendingOrders: pendingRow.cnt,
    totalProducts: prodCountRow.cnt,
    totalCustomers: custCountRow.cnt,
    lowStockThreshold: settings.low_stock_threshold,
    lowStockProducts: lowStockRows.map((r) => mapProduct(r, true)),
    recentOrders,
  });
});

// Categories CRUD
adminRouter.get('/categories', (_req, res) => {
  const rows = db
    .prepare(`
      SELECT c.*, COUNT(p.id) AS product_count
      FROM categories c
      LEFT JOIN products p ON p.category_id = c.id
      GROUP BY c.id
      ORDER BY c.sort_order ASC, c.id ASC
    `)
    .all() as unknown as Array<DbCategory & { product_count: number }>;
  res.json({ categories: rows.map(mapCategory) });
});

adminRouter.post('/categories', (req, res) => {
  const parsed = categorySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  if (parsed.data.imageUrl && !safeImageUrl(parsed.data.imageUrl)) {
    res.status(400).json({ error: 'Invalid image URL.' });
    return;
  }
  const existing = db
    .prepare(`SELECT id FROM categories WHERE LOWER(name) = LOWER(?)`)
    .get(parsed.data.name);
  if (existing) {
    res.status(409).json({ error: 'A category with this name already exists.' });
    return;
  }
  const slug = getUniqueSlug('categories', parsed.data.name);
  const now = new Date().toISOString();
  const result = db
    .prepare(`INSERT INTO categories (name, slug, image_url, sort_order, created_at) VALUES (?, ?, ?, ?, ?)`)
    .run(parsed.data.name, slug, parsed.data.imageUrl || '', parsed.data.sortOrder, now);
  const created = db
    .prepare(`SELECT *, 0 AS product_count FROM categories WHERE id = ?`)
    .get(Number(result.lastInsertRowid)) as unknown as DbCategory & { product_count: number };
  res.status(201).json({ category: mapCategory(created) });
});

adminRouter.put('/categories/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid category ID.' });
    return;
  }
  const parsed = categorySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  if (parsed.data.imageUrl && !safeImageUrl(parsed.data.imageUrl)) {
    res.status(400).json({ error: 'Invalid image URL.' });
    return;
  }
  const current = db.prepare(`SELECT id FROM categories WHERE id = ?`).get(id);
  if (!current) {
    res.status(404).json({ error: 'Category not found.' });
    return;
  }
  const dup = db
    .prepare(`SELECT id FROM categories WHERE LOWER(name) = LOWER(?) AND id != ?`)
    .get(parsed.data.name, id);
  if (dup) {
    res.status(409).json({ error: 'Another category already uses this name.' });
    return;
  }
  const slug = getUniqueSlug('categories', parsed.data.name, id);
  db.prepare(`UPDATE categories SET name = ?, slug = ?, image_url = ?, sort_order = ? WHERE id = ?`).run(
    parsed.data.name,
    slug,
    parsed.data.imageUrl || '',
    parsed.data.sortOrder,
    id
  );
  const updated = db
    .prepare(`
      SELECT c.*, COUNT(p.id) AS product_count
      FROM categories c
      LEFT JOIN products p ON p.category_id = c.id
      WHERE c.id = ?
      GROUP BY c.id
    `)
    .get(id) as unknown as DbCategory & { product_count: number };
  res.json({ category: mapCategory(updated) });
});

adminRouter.delete('/categories/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid category ID.' });
    return;
  }
  const countRow = db
    .prepare(`SELECT COUNT(*) AS cnt FROM products WHERE category_id = ?`)
    .get(id) as { cnt: number };
  if (countRow.cnt > 0) {
    res.status(409).json({
      error: `Cannot delete category while ${countRow.cnt} product(s) belong to it. Reassign them first.`,
    });
    return;
  }
  const info = db.prepare(`DELETE FROM categories WHERE id = ?`).run(id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Category not found.' });
    return;
  }
  res.json({ ok: true });
});

// Products CRUD
adminRouter.get('/products', (_req, res) => {
  const rows = db
    .prepare(`
      SELECT p.*, c.name AS category_name, c.slug AS category_slug, s.name AS supplier_name
      FROM products p
      JOIN categories c ON c.id = p.category_id
      LEFT JOIN suppliers s ON s.id = p.supplier_id
      ORDER BY p.created_at DESC, p.id DESC
    `)
    .all() as unknown as Array<
      DbProduct & { category_name: string; category_slug: string; supplier_name: string | null }
    >;
  res.json({ products: rows.map((r) => mapProduct(r, true)) });
});

adminRouter.post('/products', (req, res) => {
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const cat = db.prepare(`SELECT id FROM categories WHERE id = ?`).get(parsed.data.categoryId);
  if (!cat) {
    res.status(400).json({ error: 'Selected category does not exist.' });
    return;
  }
  if (parsed.data.supplierId !== null) {
    const sup = db.prepare(`SELECT id FROM suppliers WHERE id = ?`).get(parsed.data.supplierId);
    if (!sup) {
      res.status(400).json({ error: 'Selected supplier does not exist.' });
      return;
    }
  }
  const slug = getUniqueSlug('products', parsed.data.title);
  const now = new Date().toISOString();
  const info = db
    .prepare(`
      INSERT INTO products (
        title, slug, description, category_id, supplier_id,
        price, discount_price, cost_price, stock, images_json, video_url,
        is_seasonal_pick, limited_offer_enabled, offer_start, offer_end,
        is_active, source_platform, source_sku, source_url, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      parsed.data.title,
      slug,
      parsed.data.description,
      parsed.data.categoryId,
      parsed.data.supplierId,
      parsed.data.price,
      parsed.data.discountPrice,
      parsed.data.costPrice,
      parsed.data.stock,
      JSON.stringify(parsed.data.images),
      parsed.data.videoUrl || '',
      parsed.data.isSeasonalPick ? 1 : 0,
      parsed.data.limitedOfferEnabled ? 1 : 0,
      parsed.data.limitedOfferEnabled ? parsed.data.offerStart : null,
      parsed.data.limitedOfferEnabled ? parsed.data.offerEnd : null,
      parsed.data.isActive ? 1 : 0,
      parsed.data.sourcePlatform || '',
      parsed.data.sourceSku || '',
      parsed.data.sourceUrl || '',
      now,
      now
    );

  const created = db
    .prepare(`
      SELECT p.*, c.name AS category_name, c.slug AS category_slug, s.name AS supplier_name
      FROM products p
      JOIN categories c ON c.id = p.category_id
      LEFT JOIN suppliers s ON s.id = p.supplier_id
      WHERE p.id = ?
    `)
    .get(Number(info.lastInsertRowid)) as unknown as DbProduct & {
      category_name: string;
      category_slug: string;
      supplier_name: string | null;
    };
  res.status(201).json({ product: mapProduct(created, true) });
});

adminRouter.put('/products/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid product ID.' });
    return;
  }
  const existing = db.prepare(`SELECT id FROM products WHERE id = ?`).get(id);
  if (!existing) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const cat = db.prepare(`SELECT id FROM categories WHERE id = ?`).get(parsed.data.categoryId);
  if (!cat) {
    res.status(400).json({ error: 'Selected category does not exist.' });
    return;
  }
  if (parsed.data.supplierId !== null) {
    const sup = db.prepare(`SELECT id FROM suppliers WHERE id = ?`).get(parsed.data.supplierId);
    if (!sup) {
      res.status(400).json({ error: 'Selected supplier does not exist.' });
      return;
    }
  }
  const slug = getUniqueSlug('products', parsed.data.title, id);
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE products SET
      title = ?, slug = ?, description = ?, category_id = ?, supplier_id = ?,
      price = ?, discount_price = ?, cost_price = ?, stock = ?, images_json = ?, video_url = ?,
      is_seasonal_pick = ?, limited_offer_enabled = ?, offer_start = ?, offer_end = ?,
      is_active = ?, source_platform = ?, source_sku = ?, source_url = ?, updated_at = ?
    WHERE id = ?
  `).run(
    parsed.data.title,
    slug,
    parsed.data.description,
    parsed.data.categoryId,
    parsed.data.supplierId,
    parsed.data.price,
    parsed.data.discountPrice,
    parsed.data.costPrice,
    parsed.data.stock,
    JSON.stringify(parsed.data.images),
    parsed.data.videoUrl || '',
    parsed.data.isSeasonalPick ? 1 : 0,
    parsed.data.limitedOfferEnabled ? 1 : 0,
    parsed.data.limitedOfferEnabled ? parsed.data.offerStart : null,
    parsed.data.limitedOfferEnabled ? parsed.data.offerEnd : null,
    parsed.data.isActive ? 1 : 0,
    parsed.data.sourcePlatform || '',
    parsed.data.sourceSku || '',
    parsed.data.sourceUrl || '',
    now,
    id
  );
  const updated = db
    .prepare(`
      SELECT p.*, c.name AS category_name, c.slug AS category_slug, s.name AS supplier_name
      FROM products p
      JOIN categories c ON c.id = p.category_id
      LEFT JOIN suppliers s ON s.id = p.supplier_id
      WHERE p.id = ?
    `)
    .get(id) as unknown as DbProduct & {
      category_name: string;
      category_slug: string;
      supplier_name: string | null;
    };
  res.json({ product: mapProduct(updated, true) });
});

// One-click quick update for stock, visibility, or Seasonal Picks toggle
const quickProductSchema = z.object({
  stock: z.number().int().min(0).max(100000).optional(),
  isActive: z.boolean().optional(),
  isSeasonalPick: z.boolean().optional(),
});

// Quick attach or clear How-To-Use video URL for a product
const videoPatchSchema = z.object({
  videoUrl: z.string().trim().max(500).default(''),
});

adminRouter.patch('/products/:id/video', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid product ID.' });
    return;
  }
  const parsed = videoPatchSchema.safeParse(req.body);
  if (!parsed.success || (parsed.data.videoUrl && !safeVideoUrl(parsed.data.videoUrl))) {
    res.status(400).json({ error: 'Invalid video URL.' });
    return;
  }
  const existing = db.prepare(`SELECT id FROM products WHERE id = ?`).get(id);
  if (!existing) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  db.prepare(`UPDATE products SET video_url = ?, updated_at = ? WHERE id = ?`).run(
    parsed.data.videoUrl || '',
    new Date().toISOString(),
    id
  );
  const updated = db
    .prepare(`
      SELECT p.*, c.name AS category_name, c.slug AS category_slug, s.name AS supplier_name
      FROM products p
      JOIN categories c ON c.id = p.category_id
      LEFT JOIN suppliers s ON s.id = p.supplier_id
      WHERE p.id = ?
    `)
    .get(id) as unknown as DbProduct & {
      category_name: string;
      category_slug: string;
      supplier_name: string | null;
    };
  res.json({ product: mapProduct(updated, true) });
});

adminRouter.patch('/products/:id/quick', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid product ID.' });
    return;
  }
  const parsed = quickProductSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid quick update values.' });
    return;
  }

  const existing = db.prepare(`SELECT * FROM products WHERE id = ?`).get(id) as unknown as DbProduct | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }

  const nextStock = parsed.data.stock !== undefined ? parsed.data.stock : existing.stock;
  const nextActive = parsed.data.isActive !== undefined ? (parsed.data.isActive ? 1 : 0) : existing.is_active;
  const nextSeasonal =
    parsed.data.isSeasonalPick !== undefined ? (parsed.data.isSeasonalPick ? 1 : 0) : existing.is_seasonal_pick;

  db.prepare(`UPDATE products SET stock = ?, is_active = ?, is_seasonal_pick = ?, updated_at = ? WHERE id = ?`).run(
    nextStock,
    nextActive,
    nextSeasonal,
    new Date().toISOString(),
    id
  );

  const updated = db
    .prepare(`
      SELECT p.*, c.name AS category_name, c.slug AS category_slug, s.name AS supplier_name
      FROM products p
      JOIN categories c ON c.id = p.category_id
      LEFT JOIN suppliers s ON s.id = p.supplier_id
      WHERE p.id = ?
    `)
    .get(id) as unknown as DbProduct & {
      category_name: string;
      category_slug: string;
      supplier_name: string | null;
    };

  res.json({ product: mapProduct(updated, true) });
});

adminRouter.delete('/products/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid product ID.' });
    return;
  }
  const info = db.prepare(`DELETE FROM products WHERE id = ?`).run(id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  res.json({ ok: true });
});

// Suppliers CRUD
adminRouter.get('/suppliers', (_req, res) => {
  const rows = db
    .prepare(`
      SELECT s.*, COUNT(p.id) AS product_count
      FROM suppliers s
      LEFT JOIN products p ON p.supplier_id = s.id
      GROUP BY s.id
      ORDER BY s.name ASC
    `)
    .all() as unknown as Array<DbSupplier & { product_count: number }>;
  res.json({
    suppliers: rows.map((s) => ({
      id: s.id,
      name: s.name,
      phone: s.phone,
      address: s.address,
      itemsSupplied: s.items_supplied,
      balanceOwed: s.balance_owed,
      productCount: s.product_count,
      createdAt: s.created_at,
      updatedAt: s.updated_at,
    })),
  });
});

adminRouter.post('/suppliers', (req, res) => {
  const parsed = supplierSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const now = new Date().toISOString();
  const info = db
    .prepare(`
      INSERT INTO suppliers (name, phone, address, items_supplied, balance_owed, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      parsed.data.name,
      parsed.data.phone,
      parsed.data.address,
      parsed.data.itemsSupplied,
      parsed.data.balanceOwed,
      now,
      now
    );
  const created = db
    .prepare(`SELECT *, 0 AS product_count FROM suppliers WHERE id = ?`)
    .get(Number(info.lastInsertRowid)) as unknown as DbSupplier & { product_count: number };
  res.status(201).json({
    supplier: {
      id: created.id,
      name: created.name,
      phone: created.phone,
      address: created.address,
      itemsSupplied: created.items_supplied,
      balanceOwed: created.balance_owed,
      productCount: created.product_count,
      createdAt: created.created_at,
      updatedAt: created.updated_at,
    },
  });
});

adminRouter.put('/suppliers/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid supplier ID.' });
    return;
  }
  const parsed = supplierSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const exists = db.prepare(`SELECT id FROM suppliers WHERE id = ?`).get(id);
  if (!exists) {
    res.status(404).json({ error: 'Supplier not found.' });
    return;
  }
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE suppliers SET name = ?, phone = ?, address = ?, items_supplied = ?, balance_owed = ?, updated_at = ?
    WHERE id = ?
  `).run(
    parsed.data.name,
    parsed.data.phone,
    parsed.data.address,
    parsed.data.itemsSupplied,
    parsed.data.balanceOwed,
    now,
    id
  );
  const updated = db
    .prepare(`
      SELECT s.*, COUNT(p.id) AS product_count
      FROM suppliers s
      LEFT JOIN products p ON p.supplier_id = s.id
      WHERE s.id = ?
      GROUP BY s.id
    `)
    .get(id) as unknown as DbSupplier & { product_count: number };
  res.json({
    supplier: {
      id: updated.id,
      name: updated.name,
      phone: updated.phone,
      address: updated.address,
      itemsSupplied: updated.items_supplied,
      balanceOwed: updated.balance_owed,
      productCount: updated.product_count,
      createdAt: updated.created_at,
      updatedAt: updated.updated_at,
    },
  });
});

adminRouter.delete('/suppliers/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid supplier ID.' });
    return;
  }
  const info = db.prepare(`DELETE FROM suppliers WHERE id = ?`).run(id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Supplier not found.' });
    return;
  }
  res.json({ ok: true });
});

// Orders list, detail, atomic status transitions (stock deduct on confirmation & restore on cancellation)
adminRouter.get('/orders', (req, res) => {
  const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
  const search = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
  const dateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom.trim() : '';
  const dateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo.trim() : '';

  const clauses: string[] = ['1=1'];
  const params: Array<string | number> = [];

  if (status && status !== 'All' && (ORDER_STATUSES as readonly string[]).includes(status)) {
    clauses.push('status = ?');
    params.push(status);
  }
  if (search) {
    clauses.push('(LOWER(order_number) LIKE ? OR LOWER(customer_name) LIKE ? OR phone LIKE ? OR LOWER(city) LIKE ?)');
    const like = `%${search.toLowerCase()}%`;
    params.push(like, like, `%${search}%`, like);
  }
  if (dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) {
    clauses.push('created_at >= ?');
    params.push(new Date(`${dateFrom}T00:00:00+05:00`).toISOString());
  }
  if (dateTo && /^\d{4}-\d{2}-\d{2}$/.test(dateTo)) {
    clauses.push('created_at <= ?');
    params.push(new Date(`${dateTo}T23:59:59.999+05:00`).toISOString());
  }

  const rows = db
    .prepare(`SELECT * FROM orders WHERE ${clauses.join(' AND ')} ORDER BY created_at DESC, id DESC`)
    .all(...params) as unknown as DbOrder[];

  const orders = rows.map((row) => {
    const items = db
      .prepare(`SELECT * FROM order_items WHERE order_id = ?`)
      .all(row.id) as unknown as DbOrderItem[];
    return mapOrder(row, items);
  });

  res.json({ orders });
});

adminRouter.patch('/orders/:id/status', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid order ID.' });
    return;
  }
  const parsed = statusUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid order status.' });
    return;
  }
  const nextStatus = parsed.data.status;

  try {
    const updatedOrder = runInTransaction(() => {
      const order = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(id) as unknown as DbOrder | undefined;
      if (!order) {
        throw Object.assign(new Error('Order not found.'), { statusCode: 404 });
      }
      if (order.status === nextStatus) {
        const items = db
          .prepare(`SELECT * FROM order_items WHERE order_id = ?`)
          .all(id) as unknown as DbOrderItem[];
        return mapOrder(order, items);
      }

      const allowed = ALLOWED_TRANSITIONS[order.status] || [];
      if (!allowed.includes(nextStatus)) {
        throw Object.assign(
          new Error(`Cannot move order from "${order.status}" to "${nextStatus}".`),
          { statusCode: 400 }
        );
      }

      const items = db
        .prepare(`SELECT * FROM order_items WHERE order_id = ?`)
        .all(id) as unknown as DbOrderItem[];

      let nextStockDeducted = order.stock_deducted;

      // Deduct stock when moving into a committed status from an uncommitted one
      if (STOCK_COMMITTED_STATUSES.has(nextStatus) && order.stock_deducted === 0) {
        for (const item of items) {
          if (item.product_id === null) continue;
          const prod = db
            .prepare(`SELECT id, title, stock FROM products WHERE id = ?`)
            .get(item.product_id) as { id: number; title: string; stock: number } | undefined;
          if (!prod) continue;
          if (prod.stock < item.quantity) {
            throw Object.assign(
              new Error(`Cannot confirm: "${prod.title}" only has ${prod.stock} in stock (need ${item.quantity}).`),
              { statusCode: 400 }
            );
          }
          db.prepare(`UPDATE products SET stock = stock - ?, updated_at = ? WHERE id = ?`).run(
            item.quantity,
            new Date().toISOString(),
            prod.id
          );
        }
        nextStockDeducted = 1;
      }

      // Return stock when cancelling an order whose stock was already deducted
      if (nextStatus === 'Cancelled' && order.stock_deducted === 1) {
        for (const item of items) {
          if (item.product_id === null) continue;
          db.prepare(`UPDATE products SET stock = stock + ?, updated_at = ? WHERE id = ?`).run(
            item.quantity,
            new Date().toISOString(),
            item.product_id
          );
        }
        nextStockDeducted = 0;
      }

      const now = new Date().toISOString();
      db.prepare(`UPDATE orders SET status = ?, stock_deducted = ?, updated_at = ? WHERE id = ?`).run(
        nextStatus,
        nextStockDeducted,
        now,
        id
      );

      const fresh = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(id) as unknown as DbOrder;
      return mapOrder(fresh, items);
    });

    res.json({ order: updatedOrder });
  } catch (err: unknown) {
    const statusCode = (err as { statusCode?: number })?.statusCode || 500;
    const message = err instanceof Error ? err.message : 'Unable to update order status.';
    res.status(statusCode).json({ error: message });
  }
});

adminRouter.delete('/orders/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid order ID.' });
    return;
  }
  try {
    runInTransaction(() => {
      const order = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(id) as unknown as DbOrder | undefined;
      if (!order) {
        throw Object.assign(new Error('Order not found.'), { statusCode: 404 });
      }
      if (order.stock_deducted === 1) {
        const items = db
          .prepare(`SELECT * FROM order_items WHERE order_id = ?`)
          .all(id) as unknown as DbOrderItem[];
        for (const item of items) {
          if (item.product_id === null) continue;
          db.prepare(`UPDATE products SET stock = stock + ?, updated_at = ? WHERE id = ?`).run(
            item.quantity,
            new Date().toISOString(),
            item.product_id
          );
        }
      }
      db.prepare(`DELETE FROM orders WHERE id = ?`).run(id);
      // Remove orphaned customer record with zero remaining orders
      db.prepare(`
        DELETE FROM customers
        WHERE id = ? AND NOT EXISTS (SELECT 1 FROM orders WHERE customer_id = ?)
      `).run(order.customer_id, order.customer_id);
    });
    res.json({ ok: true });
  } catch (err: unknown) {
    const statusCode = (err as { statusCode?: number })?.statusCode || 500;
    const message = err instanceof Error ? err.message : 'Unable to delete order.';
    res.status(statusCode).json({ error: message });
  }
});

// Customers built dynamically from orders
adminRouter.get('/customers', (_req, res) => {
  const rows = db
    .prepare(`
      SELECT
        c.id,
        c.name,
        c.phone_display,
        c.address,
        c.city,
        COUNT(o.id) AS order_count,
        COALESCE(SUM(CASE WHEN o.status != 'Cancelled' THEN o.total ELSE 0 END), 0) AS total_spent,
        MAX(o.created_at) AS last_order_at
      FROM customers c
      LEFT JOIN orders o ON o.customer_id = c.id
      GROUP BY c.id
      HAVING order_count > 0
      ORDER BY total_spent DESC, last_order_at DESC
    `)
    .all() as unknown as Array<{
      id: number;
      name: string;
      phone_display: string;
      address: string;
      city: string;
      order_count: number;
      total_spent: number;
      last_order_at: string | null;
    }>;

  res.json({
    customers: rows.map((r) => {
      const phoneInfo = normalizePakistanPhone(r.phone_display);
      return {
        id: r.id,
        name: r.name,
        phone: r.phone_display,
        waNumber: phoneInfo ? phoneInfo.waNumber : r.phone_display.replace(/\D/g, ''),
        address: r.address,
        city: r.city,
        orderCount: r.order_count,
        totalSpent: r.total_spent,
        lastOrderAt: r.last_order_at,
      };
    }),
  });
});

// Settings GET/PUT
adminRouter.get('/settings', (_req, res) => {
  res.json({ settings: mapSettings(getSettingsRow()) });
});

adminRouter.put('/settings', (req, res) => {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const phoneInfo = normalizePakistanPhone(parsed.data.whatsappDisplay);
  if (!phoneInfo) {
    res.status(400).json({ error: 'Please enter a valid Pakistani WhatsApp number (e.g., 03099709880).' });
    return;
  }
  if (parsed.data.logoUrl && !safeImageUrl(parsed.data.logoUrl)) {
    res.status(400).json({ error: 'Invalid logo URL.' });
    return;
  }
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE store_settings SET
      store_name = ?,
      tagline = ?,
      logo_url = ?,
      whatsapp_display = ?,
      whatsapp_link = ?,
      delivery_text = ?,
      city = ?,
      low_stock_threshold = ?,
      theme_template = ?,
      updated_at = ?
    WHERE id = 1
  `).run(
    parsed.data.storeName,
    parsed.data.tagline,
    parsed.data.logoUrl || '',
    phoneInfo.display,
    phoneInfo.waNumber,
    parsed.data.deliveryText,
    parsed.data.city,
    parsed.data.lowStockThreshold,
    parsed.data.themeTemplate || 'royal_atelier',
    now
  );
  res.json({ settings: mapSettings(getSettingsRow()) });
});

adminRouter.get('/email/status', (_req, res) => {
  const status = getEmailServiceStatus();
  res.json({
    configured: status.configured,
    provider: status.provider,
    fromAddress: status.fromAddress,
  });
});

adminRouter.post('/email/test', async (req, res) => {
  const toEmail = typeof req.body?.toEmail === 'string' ? req.body.toEmail.trim() : '';
  if (!toEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail)) {
    res.status(400).json({ error: 'Please enter a valid recipient email address.' });
    return;
  }
  const settings = getSettingsRow();
  const result = await sendTestEmail(toEmail, settings.store_name);
  if (!result.sent) {
    res.status(result.status === 'not_configured' ? 400 : 502).json({
      error:
        result.status === 'not_configured'
          ? 'Email provider not configured yet. Add RESEND_API_KEY or BREVO_API_KEY in AI Studio Secrets.'
          : result.error || 'Could not send test email.',
      status: result.status,
    });
    return;
  }
  res.json({ ok: true, provider: result.provider });
});

// Database Overview & Safe Backup Export (never includes credentials or sessions)
adminRouter.get('/database/overview', (_req, res) => {
  const settings = getSettingsRow();
  const dbFilePath = process.env.DATABASE_PATH
    ? path.resolve(process.env.DATABASE_PATH)
    : path.resolve(process.cwd(), 'data', 'tafnoor.db');
  let fileSizeBytes = 0;
  try {
    if (fs.existsSync(dbFilePath)) {
      fileSizeBytes = fs.statSync(dbFilePath).size;
    }
  } catch {
    fileSizeBytes = 0;
  }

  const count = (table: string) =>
    (db.prepare(`SELECT COUNT(*) AS cnt FROM ${table}`).get() as { cnt: number }).cnt;

  const prodRows = db
    .prepare(`SELECT * FROM products`)
    .all() as unknown as DbProduct[];

  let totalStockUnits = 0;
  let totalInventoryValue = 0;
  let activeSeasonalCount = 0;
  let activeOffersCount = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;

  for (const p of prodRows) {
    const pricing = getEffectivePrice(p);
    totalStockUnits += p.stock;
    totalInventoryValue += p.stock * pricing.effectivePrice;
    if (p.is_seasonal_pick) activeSeasonalCount += 1;
    if (pricing.isLimitedOfferActive) activeOffersCount += 1;
    if (p.stock === 0) outOfStockCount += 1;
    else if (p.stock <= settings.low_stock_threshold) lowStockCount += 1;
  }

  const salesRow = db
    .prepare(`SELECT COALESCE(SUM(CASE WHEN status != 'Cancelled' THEN total ELSE 0 END), 0) AS total_sales FROM orders`)
    .get() as { total_sales: number };

  const supplierRow = db
    .prepare(`SELECT COALESCE(SUM(balance_owed), 0) AS total_owed FROM suppliers`)
    .get() as { total_owed: number };

  const activeCustomersRow = db
    .prepare(`
      SELECT COUNT(*) AS cnt FROM (
        SELECT c.id FROM customers c
        JOIN orders o ON o.customer_id = c.id
        GROUP BY c.id
      )
    `)
    .get() as { cnt: number };

  res.json({
    engine: 'SQLite (Built-in)',
    fileSizeBytes,
    tables: {
      categories: count('categories'),
      products: prodRows.length,
      orders: count('orders'),
      orderItems: count('order_items'),
      customers: activeCustomersRow.cnt,
      suppliers: count('suppliers'),
    },
    metrics: {
      totalStockUnits,
      totalInventoryValue,
      totalRevenue: salesRow.total_sales,
      totalSupplierBalanceOwed: supplierRow.total_owed,
      activeSeasonalCount,
      activeOffersCount,
      lowStockCount,
      outOfStockCount,
    },
    checkedAt: new Date().toISOString(),
  });
});

adminRouter.get('/database/export', (_req, res) => {
  const settings = mapSettings(getSettingsRow());
  const categories = (
    db.prepare(`SELECT * FROM categories ORDER BY sort_order ASC, id ASC`).all() as unknown as DbCategory[]
  ).map(mapCategory);
  const products = (
    db
      .prepare(`
        SELECT p.*, c.name AS category_name, c.slug AS category_slug, s.name AS supplier_name
        FROM products p
        JOIN categories c ON c.id = p.category_id
        LEFT JOIN suppliers s ON s.id = p.supplier_id
        ORDER BY p.id ASC
      `)
      .all() as unknown as Array<
        DbProduct & { category_name: string; category_slug: string; supplier_name: string | null }
      >
  ).map((r) => mapProduct(r, true));
  const orders = (
    db.prepare(`SELECT * FROM orders ORDER BY id ASC`).all() as unknown as DbOrder[]
  ).map((row) => {
    const items = db
      .prepare(`SELECT * FROM order_items WHERE order_id = ?`)
      .all(row.id) as unknown as DbOrderItem[];
    return mapOrder(row, items);
  });
  const suppliers = (
    db
      .prepare(`
        SELECT s.*, COUNT(p.id) AS product_count
        FROM suppliers s
        LEFT JOIN products p ON p.supplier_id = s.id
        GROUP BY s.id
        ORDER BY s.id ASC
      `)
      .all() as unknown as Array<DbSupplier & { product_count: number }>
  ).map((s) => ({
    id: s.id,
    name: s.name,
    phone: s.phone,
    address: s.address,
    itemsSupplied: s.items_supplied,
    balanceOwed: s.balance_owed,
    productCount: s.product_count,
    createdAt: s.created_at,
    updatedAt: s.updated_at,
  }));

  res.json({
    exportedAt: new Date().toISOString(),
    store: settings.storeName,
    settings,
    categories,
    products,
    orders,
    suppliers,
    demands: db.prepare(`SELECT * FROM customer_demands ORDER BY id ASC`).all(),
    feedback: db.prepare(`SELECT * FROM customer_feedback ORDER BY id ASC`).all(),
  });
});

// ---------- Public Demands, Feedback & Order Tracking Routes ----------

const publicSubmitTimestamps = new Map<string, number[]>();
function checkPublicRateLimit(key: string, maxPerTenMin = 8): boolean {
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const arr = (publicSubmitTimestamps.get(key) || []).filter((ts) => now - ts < windowMs);
  if (arr.length >= maxPerTenMin) {
    publicSubmitTimestamps.set(key, arr);
    return false;
  }
  arr.push(now);
  publicSubmitTimestamps.set(key, arr);
  return true;
}

const demandCreateSchema = z.object({
  itemName: z.string().trim().min(2, 'Please write the product name.').max(140),
  category: z.string().trim().min(2).max(60).optional().default('General'),
  budgetPkr: z.number().int().positive().max(10_000_000).nullable().optional().default(null),
  details: z.string().trim().max(800).optional().default(''),
  customerName: z.string().trim().min(2, 'Please enter your name.').max(100),
  phone: z.string().trim().max(24).optional().default(''),
});

const feedbackCreateSchema = z.object({
  customerName: z.string().trim().min(2, 'Please enter your name.').max(100),
  city: z.string().trim().max(80).optional().default(''),
  rating: z.number().int().min(1).max(5),
  message: z.string().trim().min(6, 'Please write a short review.').max(1000),
  orderNumber: z.string().trim().max(30).optional().default(''),
});

const trackOrderSchema = z.object({
  orderNumber: z.string().trim().min(3).max(30),
  phone: z.string().trim().min(10).max(24),
});

app.post('/api/demands', (req, res) => {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  if (!checkPublicRateLimit(`demand:${ip}`, 8)) {
    res.status(429).json({ error: 'Too many requests. Please wait a few minutes and try again.' });
    return;
  }
  const parsed = demandCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  let phoneDisplay = '';
  if (parsed.data.phone.trim()) {
    const info = normalizePakistanPhone(parsed.data.phone);
    if (!info) {
      res.status(400).json({ error: 'Please enter a valid Pakistani mobile number (or leave it empty).' });
      return;
    }
    phoneDisplay = info.display;
  }
  const now = new Date().toISOString();
  const result = db
    .prepare(`
      INSERT INTO customer_demands (item_name, category, budget_pkr, details, customer_name, phone, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 'New', ?)
    `)
    .run(
      parsed.data.itemName,
      parsed.data.category,
      parsed.data.budgetPkr,
      parsed.data.details,
      parsed.data.customerName,
      phoneDisplay,
      now
    );
  res.status(201).json({
    ok: true,
    id: Number(result.lastInsertRowid),
  });
});

app.get('/api/feedback', (_req, res) => {
  const rows = db
    .prepare(`
      SELECT id, customer_name, city, rating, message, created_at
      FROM customer_feedback
      WHERE is_approved = 1
      ORDER BY created_at DESC, id DESC
      LIMIT 50
    `)
    .all() as unknown as Array<Omit<DbFeedback, 'order_number' | 'is_approved'>>;

  const statsRow = db
    .prepare(`
      SELECT COUNT(*) AS cnt, COALESCE(AVG(rating), 0) AS avg_rating
      FROM customer_feedback
      WHERE is_approved = 1
    `)
    .get() as { cnt: number; avg_rating: number };

  res.json({
    feedback: rows.map((r) => ({
      id: r.id,
      customerName: r.customer_name,
      city: r.city,
      rating: r.rating,
      message: r.message,
      createdAt: r.created_at,
    })),
    totalCount: statsRow.cnt,
    averageRating: statsRow.cnt > 0 ? Number(statsRow.avg_rating.toFixed(1)) : 0,
  });
});

app.post('/api/feedback', (req, res) => {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  if (!checkPublicRateLimit(`feedback:${ip}`, 6)) {
    res.status(429).json({ error: 'Too many submissions. Please wait a few minutes.' });
    return;
  }
  const parsed = feedbackCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO customer_feedback (customer_name, city, rating, message, order_number, is_approved, created_at)
    VALUES (?, ?, ?, ?, ?, 0, ?)
  `).run(
    parsed.data.customerName,
    parsed.data.city,
    parsed.data.rating,
    parsed.data.message,
    parsed.data.orderNumber.toUpperCase(),
    now
  );
  res.status(201).json({
    ok: true,
    message: 'Shukriya! Your feedback has been submitted and will appear once approved by our team.',
  });
});

// Public Customer AI Shopping Assistant (rate-limited, exposes ONLY public active catalog)
const shopAssistantSchema = z.object({
  message: z.string().trim().min(1, 'Please type your question.').max(600),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().max(600),
      })
    )
    .max(8)
    .default([]),
});

app.post('/api/ai/shop-assistant', async (req, res) => {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  if (!checkPublicRateLimit(`ai-shop:${ip}`, 20)) {
    res.status(429).json({ error: 'Please wait a moment before sending another message.' });
    return;
  }

  const parsed = shopAssistantSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const settings = getSettingsRow();
  const rows = db
    .prepare(`
      SELECT p.*, c.name AS category_name, c.slug AS category_slug
      FROM products p
      JOIN categories c ON c.id = p.category_id
      WHERE p.is_active = 1
      ORDER BY p.created_at DESC
      LIMIT 60
    `)
    .all() as unknown as Array<DbProduct & { category_name: string; category_slug: string }>;

  const publicProducts = rows.map((r) => mapProduct(r, false));
  const catalogForAi = publicProducts.map((p) => ({
    id: p.id,
    title: p.title,
    categoryName: p.categoryName,
    effectivePrice: p.effectivePrice,
    price: p.price,
    hasDiscount: p.hasDiscount,
    stock: p.stock,
    description: p.description,
  }));

  try {
    const result = await chatWithShopAssistant({
      message: parsed.data.message,
      history: parsed.data.history,
      catalog: catalogForAi,
      storeName: settings.store_name,
      whatsappDisplay: settings.whatsapp_display,
      city: settings.city,
    });
    const recommendedProducts = result.recommendedProductIds
      .map((id) => publicProducts.find((p) => p.id === id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p));

    res.json({
      reply: result.reply,
      products: recommendedProducts,
      suggestRequestItem: result.suggestRequestItem,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to reach AI helper right now.';
    const maybeStatus =
      (err as { statusCode?: number; status?: number })?.statusCode ||
      (err as { status?: number })?.status;
    if (maybeStatus === 503 || maybeStatus === 504) {
      res.status(maybeStatus).json({ error: msg });
      return;
    }
    if (maybeStatus === 429 || /RESOURCE_EXHAUSTED|quota/i.test(msg)) {
      res.status(429).json({
        error: 'Our AI assistant is busy right now. Please chat with us directly on WhatsApp!',
      });
      return;
    }
    res.status(500).json({ error: 'Unable to respond right now. Please message us on WhatsApp.' });
  }
});

// Lightweight Customer Sign-In (Name + Phone only — no password/OTP, zero exposure of other users' data)
const CUSTOMER_COOKIE_NAME = 'tafnoor_cust';
const CUSTOMER_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

const customerLoginSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Please enter your name (at least 2 letters).')
    .max(80, 'Name is too long.'),
  phone: z
    .string()
    .trim()
    .min(7, 'Please enter a valid Pakistani mobile number.')
    .max(24, 'Phone number is too long.'),
});

function hashCustomerToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function readCookieValue(req: Request, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return part.slice(idx + 1).trim();
      }
    }
  }
  return null;
}

function getCustomerTokenFromRequest(req: Request): { token: string; source: 'bearer' | 'cookie' } | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer.length >= 16) {
      return { token: bearer, source: 'bearer' };
    }
  }
  const cookieToken = readCookieValue(req, CUSTOMER_COOKIE_NAME);
  if (cookieToken && cookieToken.length >= 16) {
    return { token: cookieToken, source: 'cookie' };
  }
  return null;
}

function isRequestHttps(req: Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return req.secure || proto === 'https';
}

function setCustomerSessionCookie(req: Request, res: Response, token: string): void {
  const parts = [
    `${CUSTOMER_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.floor(CUSTOMER_SESSION_TTL_MS / 1000)}`,
  ];
  if (isRequestHttps(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearCustomerSessionCookie(req: Request, res: Response): void {
  const parts = [`${CUSTOMER_COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isRequestHttps(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function checkCookieCsrfOrigin(req: Request): boolean {
  if (req.headers['x-requested-with']) return true;
  const origin = req.headers.origin;
  if (!origin) return false;
  const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (!expectedHost) return false;
  try {
    return new URL(origin).host.toLowerCase() === expectedHost;
  } catch {
    return false;
  }
}

app.post('/api/customer/login', (req, res) => {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  if (!checkPublicRateLimit(`cust-login:${ip}`, 25)) {
    res.status(429).json({ error: 'Too many sign-in attempts. Please try again in a few minutes.' });
    return;
  }
  const parsed = customerLoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const phoneInfo = normalizePakistanPhone(parsed.data.phone);
  if (!phoneInfo) {
    res.status(400).json({ error: 'Please enter a valid Pakistani mobile number (e.g., 03099709880).' });
    return;
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresIso = new Date(nowMs + CUSTOMER_SESSION_TTL_MS).toISOString();
  const cleanName = parsed.data.name.replace(/\s+/g, ' ').trim();

  // Upsert customer without overwriting any existing delivery address or city
  db.prepare(`
    INSERT INTO customers (phone_normalized, phone_display, name, address, city, created_at, updated_at)
    VALUES (?, ?, ?, '', '', ?, ?)
    ON CONFLICT(phone_normalized) DO UPDATE SET
      name = excluded.name,
      phone_display = excluded.phone_display,
      updated_at = excluded.updated_at
  `).run(phoneInfo.normalized, phoneInfo.display, cleanName, nowIso, nowIso);

  const custRow = db
    .prepare(`SELECT id, name, phone_display FROM customers WHERE phone_normalized = ?`)
    .get(phoneInfo.normalized) as { id: number; name: string; phone_display: string } | undefined;

  if (!custRow) {
    res.status(500).json({ error: 'Could not complete sign-in. Please try again.' });
    return;
  }

  // Purge expired sessions opportunistically and save SHA-256 hash of opaque session token
  db.prepare(`DELETE FROM customer_sessions WHERE expires_at < ?`).run(nowIso);
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashCustomerToken(rawToken);
  db.prepare(`
    INSERT INTO customer_sessions (token_hash, customer_id, created_at, expires_at)
    VALUES (?, ?, ?, ?)
  `).run(tokenHash, custRow.id, nowIso, expiresIso);

  setCustomerSessionCookie(req, res, rawToken);
  res.json({
    customer: {
      name: custRow.name,
      phone: custRow.phone_display,
    },
    token: rawToken,
  });
});

app.get('/api/customer/me', (req, res) => {
  const found = getCustomerTokenFromRequest(req);
  if (!found) {
    res.status(401).json({ error: 'Not signed in.' });
    return;
  }
  const tokenHash = hashCustomerToken(found.token);
  const nowIso = new Date().toISOString();
  const row = db
    .prepare(`
      SELECT c.name, c.phone_display, s.expires_at
      FROM customer_sessions s
      JOIN customers c ON c.id = s.customer_id
      WHERE s.token_hash = ?
    `)
    .get(tokenHash) as { name: string; phone_display: string; expires_at: string } | undefined;

  if (!row || Date.parse(row.expires_at) <= Date.parse(nowIso)) {
    res.status(401).json({ error: 'Session expired.' });
    return;
  }

  res.json({
    customer: {
      name: row.name,
      phone: row.phone_display,
    },
  });
});

app.post('/api/customer/logout', (req, res) => {
  const found = getCustomerTokenFromRequest(req);
  if (found?.source === 'cookie' && !checkCookieCsrfOrigin(req)) {
    res.status(403).json({ error: 'Invalid request origin.' });
    return;
  }
  if (found) {
    db.prepare(`DELETE FROM customer_sessions WHERE token_hash = ?`).run(hashCustomerToken(found.token));
  }
  clearCustomerSessionCookie(req, res);
  res.json({ ok: true });
});

app.post('/api/orders/track', (req, res) => {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  if (!checkPublicRateLimit(`track:${ip}`, 20)) {
    res.status(429).json({ error: 'Too many lookup attempts. Please try again in a few minutes.' });
    return;
  }
  const parsed = trackOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter both your order number and mobile number.' });
    return;
  }
  const phoneInfo = normalizePakistanPhone(parsed.data.phone);
  if (!phoneInfo) {
    res.status(400).json({ error: 'Please enter a valid Pakistani mobile number (e.g., 03099709880).' });
    return;
  }
  const orderNumber = parsed.data.orderNumber.toUpperCase();
  const order = db
    .prepare(`SELECT * FROM orders WHERE UPPER(order_number) = ? AND phone = ?`)
    .get(orderNumber, phoneInfo.display) as unknown as DbOrder | undefined;

  if (!order) {
    res.status(404).json({ error: 'No order found matching that order number and phone number.' });
    return;
  }
  const items = db
    .prepare(`SELECT product_title, product_image, unit_price, quantity, line_total FROM order_items WHERE order_id = ?`)
    .all(order.id) as unknown as Array<{
      product_title: string;
      product_image: string;
      unit_price: number;
      quantity: number;
      line_total: number;
    }>;

  res.json({
    order: {
      orderNumber: order.order_number,
      customerName: order.customer_name,
      city: order.city,
      status: order.status,
      subtotal: order.subtotal,
      discount: order.discount,
      couponCode: order.coupon_code || '',
      couponDiscount: order.coupon_discount || 0,
      courierName: order.courier_name || '',
      trackingNumber: order.tracking_number || '',
      deliveryFee: order.delivery_fee,
      total: order.total,
      createdAt: order.created_at,
      updatedAt: order.updated_at,
      items: items.map((it) => ({
        productTitle: it.product_title,
        productImage: it.product_image,
        unitPrice: it.unit_price,
        quantity: it.quantity,
        lineTotal: it.line_total,
      })),
    },
  });
});

// ---------- Admin Analytics, Demands & Feedback Endpoints ----------

const DEMAND_STATUSES = ['New', 'Sourcing', 'Added', 'Closed'] as const;

adminRouter.get('/analytics', (req, res) => {
  const rawRange = typeof req.query.range === 'string' ? req.query.range : '30d';
  const range: '7d' | '30d' | '90d' | 'all' =
    rawRange === '7d' || rawRange === '30d' || rawRange === '90d' || rawRange === 'all' ? rawRange : '30d';

  const nowPktMs = Date.now() + 5 * 3600 * 1000;
  let cutoffUtc: string | null = null;
  let daysCount = 0;
  if (range !== 'all') {
    daysCount = range === '7d' ? 7 : range === '30d' ? 30 : 90;
    const startPktDate = new Date(nowPktMs - (daysCount - 1) * 86400_000).toISOString().slice(0, 10);
    cutoffUtc = new Date(`${startPktDate}T00:00:00+05:00`).toISOString();
  }

  const orders = (
    cutoffUtc
      ? db.prepare(`SELECT * FROM orders WHERE created_at >= ? ORDER BY created_at ASC`).all(cutoffUtc)
      : db.prepare(`SELECT * FROM orders ORDER BY created_at ASC`).all()
  ) as unknown as DbOrder[];

  const statusCounts: Record<string, number> = {
    New: 0,
    Confirmed: 0,
    Packed: 0,
    'Out for Delivery': 0,
    Delivered: 0,
    Cancelled: 0,
  };

  let revenue = 0;
  let totalDiscounts = 0;
  let validOrders = 0;
  let cancelledOrders = 0;
  let deliveredOrders = 0;
  let cogs = 0;
  let costTrackedRevenue = 0;
  let missingCostItems = 0;
  let unitsSold = 0;

  const dailyMap = new Map<string, { revenue: number; profit: number; orders: number }>();
  if (daysCount > 0) {
    for (let i = daysCount - 1; i >= 0; i--) {
      const dStr = new Date(nowPktMs - i * 86400_000).toISOString().slice(0, 10);
      dailyMap.set(dStr, { revenue: 0, profit: 0, orders: 0 });
    }
  }

  const prodMap = new Map<string, { unitsSold: number; revenue: number; profit: number; hasCostData: boolean }>();
  const cityMap = new Map<string, { orders: number; revenue: number }>();
  const catMap = new Map<string, { revenue: number; unitsSold: number }>();

  const itemStmt = db.prepare(`
    SELECT oi.*, COALESCE(c.name, 'Uncategorized') AS category_name, p.cost_price AS current_cost_price
    FROM order_items oi
    LEFT JOIN products p ON p.id = oi.product_id
    LEFT JOIN categories c ON c.id = p.category_id
    WHERE oi.order_id = ?
  `);

  for (const order of orders) {
    statusCounts[order.status] = (statusCounts[order.status] || 0) + 1;
    const pktDay = new Date(Date.parse(order.created_at) + 5 * 3600 * 1000).toISOString().slice(0, 10);
    if (!dailyMap.has(pktDay)) {
      dailyMap.set(pktDay, { revenue: 0, profit: 0, orders: 0 });
    }
    const dayBucket = dailyMap.get(pktDay)!;

    if (order.status === 'Cancelled') {
      cancelledOrders += 1;
      continue;
    }

    validOrders += 1;
    if (order.status === 'Delivered') deliveredOrders += 1;
    revenue += order.total;
    totalDiscounts += order.discount;
    dayBucket.revenue += order.total;
    dayBucket.orders += 1;

    const cityKey = order.city.trim() || 'Unknown';
    const cityBucket = cityMap.get(cityKey) || { orders: 0, revenue: 0 };
    cityBucket.orders += 1;
    cityBucket.revenue += order.total;
    cityMap.set(cityKey, cityBucket);

    const items = itemStmt.all(order.id) as unknown as Array<
      DbOrderItem & { category_name: string; current_cost_price: number | null }
    >;

    for (const it of items) {
      unitsSold += it.quantity;
      const effectiveCost = it.cost_price ?? it.current_cost_price;
      const prodEntry = prodMap.get(it.product_title) || {
        unitsSold: 0,
        revenue: 0,
        profit: 0,
        hasCostData: false,
      };
      prodEntry.unitsSold += it.quantity;
      prodEntry.revenue += it.line_total;

      if (effectiveCost !== null && effectiveCost !== undefined) {
        const lineCost = effectiveCost * it.quantity;
        const lineProfit = it.line_total - lineCost;
        cogs += lineCost;
        costTrackedRevenue += it.line_total;
        prodEntry.profit += lineProfit;
        prodEntry.hasCostData = true;
        dayBucket.profit += lineProfit;
      } else {
        missingCostItems += it.quantity;
      }
      prodMap.set(it.product_title, prodEntry);

      const catEntry = catMap.get(it.category_name) || { revenue: 0, unitsSold: 0 };
      catEntry.revenue += it.line_total;
      catEntry.unitsSold += it.quantity;
      catMap.set(it.category_name, catEntry);
    }
  }

  const grossProfit = costTrackedRevenue - cogs;
  const profitMarginPercent =
    costTrackedRevenue > 0 ? Number(((grossProfit / costTrackedRevenue) * 100).toFixed(1)) : 0;

  const totalOrders = orders.length;
  const averageOrderValue = validOrders > 0 ? Math.round(revenue / validOrders) : 0;
  const cancellationRate = totalOrders > 0 ? Number(((cancelledOrders / totalOrders) * 100).toFixed(1)) : 0;

  // Current stock value & supplier balance
  const allProds = db.prepare(`SELECT * FROM products`).all() as unknown as DbProduct[];
  let totalStockValue = 0;
  for (const p of allProds) {
    totalStockValue += p.stock * getEffectivePrice(p).effectivePrice;
  }
  const supOwedRow = db
    .prepare(`SELECT COALESCE(SUM(balance_owed), 0) AS total_owed FROM suppliers`)
    .get() as { total_owed: number };

  const newDemandsCount = (
    db.prepare(`SELECT COUNT(*) AS cnt FROM customer_demands WHERE status = 'New'`).get() as { cnt: number }
  ).cnt;
  const pendingFeedbackCount = (
    db.prepare(`SELECT COUNT(*) AS cnt FROM customer_feedback WHERE is_approved = 0`).get() as { cnt: number }
  ).cnt;
  const approvedFbRow = db
    .prepare(`SELECT COUNT(*) AS cnt, COALESCE(AVG(rating), 0) AS avg_rating FROM customer_feedback WHERE is_approved = 1`)
    .get() as { cnt: number; avg_rating: number };

  const dailySeries = Array.from(dailyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, val]) => {
      const dt = new Date(`${date}T12:00:00Z`);
      const label = dt.toLocaleDateString('en-PK', { day: 'numeric', month: 'short' });
      return { date, label, ...val };
    });

  const topProducts = Array.from(prodMap.entries())
    .map(([productTitle, val]) => ({ productTitle, ...val }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 8);

  const categoryBreakdown = Array.from(catMap.entries())
    .map(([categoryName, val]) => ({ categoryName, ...val }))
    .sort((a, b) => b.revenue - a.revenue);

  const topCities = Array.from(cityMap.entries())
    .map(([city, val]) => ({ city, ...val }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 8);

  res.json({
    range,
    summary: {
      revenue,
      cogs,
      grossProfit,
      profitMarginPercent,
      costTrackedRevenue,
      missingCostItems,
      totalDiscounts,
      totalOrders,
      validOrders,
      cancelledOrders,
      deliveredOrders,
      averageOrderValue,
      cancellationRate,
      unitsSold,
      totalStockValue,
      supplierBalanceOwed: supOwedRow.total_owed,
      newDemandsCount,
      pendingFeedbackCount,
      approvedFeedbackCount: approvedFbRow.cnt,
      averageRating: approvedFbRow.cnt > 0 ? Number(approvedFbRow.avg_rating.toFixed(1)) : 0,
    },
    statusCounts,
    dailySeries,
    topProducts,
    categoryBreakdown,
    topCities,
  });
});

adminRouter.get('/demands', (_req, res) => {
  const rows = db
    .prepare(`SELECT * FROM customer_demands ORDER BY created_at DESC, id DESC`)
    .all() as unknown as DbDemand[];
  res.json({
    demands: rows.map((d) => {
      const phoneInfo = d.phone ? normalizePakistanPhone(d.phone) : null;
      return {
        id: d.id,
        itemName: d.item_name,
        category: d.category,
        budgetPkr: d.budget_pkr,
        details: d.details,
        customerName: d.customer_name,
        phone: d.phone,
        waNumber: phoneInfo ? phoneInfo.waNumber : '',
        status: d.status,
        createdAt: d.created_at,
      };
    }),
  });
});

adminRouter.patch('/demands/:id/status', (req, res) => {
  const id = Number(req.params.id);
  const parsed = z.object({ status: z.enum(DEMAND_STATUSES) }).safeParse(req.body);
  if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
    res.status(400).json({ error: 'Invalid demand status update.' });
    return;
  }
  const info = db
    .prepare(`UPDATE customer_demands SET status = ? WHERE id = ?`)
    .run(parsed.data.status, id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Demand not found.' });
    return;
  }
  res.json({ ok: true });
});

adminRouter.delete('/demands/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid demand ID.' });
    return;
  }
  db.prepare(`DELETE FROM customer_demands WHERE id = ?`).run(id);
  res.json({ ok: true });
});

adminRouter.get('/feedback', (_req, res) => {
  const rows = db
    .prepare(`SELECT * FROM customer_feedback ORDER BY created_at DESC, id DESC`)
    .all() as unknown as DbFeedback[];
  res.json({
    feedback: rows.map((f) => ({
      id: f.id,
      customerName: f.customer_name,
      city: f.city,
      rating: f.rating,
      message: f.message,
      orderNumber: f.order_number,
      isApproved: Boolean(f.is_approved),
      createdAt: f.created_at,
    })),
  });
});

adminRouter.patch('/feedback/:id', (req, res) => {
  const id = Number(req.params.id);
  const parsed = z.object({ isApproved: z.boolean() }).safeParse(req.body);
  if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
    res.status(400).json({ error: 'Invalid feedback update.' });
    return;
  }
  const info = db
    .prepare(`UPDATE customer_feedback SET is_approved = ? WHERE id = ?`)
    .run(parsed.data.isApproved ? 1 : 0, id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Feedback not found.' });
    return;
  }
  res.json({ ok: true });
});

adminRouter.delete('/feedback/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid feedback ID.' });
    return;
  }
  db.prepare(`DELETE FROM customer_feedback WHERE id = ?`).run(id);
  res.json({ ok: true });
});

// AI WhatsApp Message & Photo -> Structured Product Drafts (admin-only, server-side Gemini)
const aiParseSchema = z.object({
  message: z.string().max(6000).default(''),
  imageUrls: z.array(z.string().max(500)).max(20).default([]),
  pricingMode: z.enum(['fixed_pkr', 'percent_margin']).default('fixed_pkr'),
  fixedMarkupPkr: z.number().min(0).max(50000).default(550),
  targetMarginPercent: z.number().min(5).max(300).default(35),
  includeComparePrice: z.boolean().default(true),
});

adminRouter.post('/ai/parse-whatsapp', async (req, res) => {
  const parsed = aiParseSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid AI request payload.' });
    return;
  }

  const message = parsed.data.message.trim();
  const safeUrls = parsed.data.imageUrls
    .map((u) => u.trim())
    .filter((u) => Boolean(u) && safeImageUrl(u));

  if (!message && safeUrls.length === 0) {
    res.status(400).json({
      error: 'Please paste a WhatsApp message or upload at least one product photo.',
    });
    return;
  }

  const categories = db
    .prepare(`SELECT id, name FROM categories ORDER BY sort_order ASC, id ASC`)
    .all() as Array<{ id: number; name: string }>;

  try {
    const result = await parseWhatsappToProducts({
      message,
      imageUrls: safeUrls,
      categories,
      pricingMode: parsed.data.pricingMode,
      fixedMarkupPkr: Math.round(parsed.data.fixedMarkupPkr),
      targetMarginPercent: Math.round(parsed.data.targetMarginPercent),
      includeComparePrice: parsed.data.includeComparePrice,
    });
    res.json(result);
  } catch (err) {
    const messageOut =
      err instanceof Error ? err.message : 'Unable to analyze message with AI right now.';
    const maybeStatus = (err as { statusCode?: number; status?: number })?.statusCode ||
      (err as { status?: number })?.status;
    if (maybeStatus === 503) {
      res.status(503).json({ error: messageOut });
      return;
    }
    if (maybeStatus === 429 || /RESOURCE_EXHAUSTED|quota/i.test(messageOut)) {
      res.status(429).json({
        error: 'AI quota limit reached right now. Please try again shortly or check Settings > Secrets.',
      });
      return;
    }
    if (maybeStatus === 403 || maybeStatus === 401 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(messageOut)) {
      res.status(502).json({
        error: 'Please verify your attached GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }
    res.status(500).json({ error: messageOut });
  }
});

// Dropshipping Integrations: HHC Dropshipping & Dropshipping Arabia (admin-only)
adminRouter.get('/dropshipping/status', (_req, res) => {
  res.json(getDropshippingStatus());
});

adminRouter.post('/dropshipping/ensure-suppliers', (_req, res) => {
  const hhcId = ensureDropshippingSupplier('hhc');
  const arabiaId = ensureDropshippingSupplier('arabia');
  res.json({ ok: true, supplierIds: { hhc: hhcId, arabia: arabiaId } });
});

adminRouter.get('/dropshipping/catalog', async (req, res) => {
  const platform = String(req.query.platform || 'hhc').toLowerCase();
  const page = Number(req.query.page || 1) || 1;
  const paginate = Number(req.query.paginate || 24) || 24;
  const search = String(req.query.search || '').trim();

  if (platform === 'hhc') {
    const result = await fetchHhcCatalog({ page, paginate, search });
    res.json({ platform: 'hhc', ...result });
    return;
  }
  if (platform === 'arabia') {
    const result = await fetchArabiaCatalog({ page, paginate, search });
    res.json({ platform: 'arabia', ...result });
    return;
  }
  if (platform === 'both') {
    const [hhc, arabia] = await Promise.all([
      fetchHhcCatalog({ page, paginate: Math.min(paginate, 16), search }),
      fetchArabiaCatalog({ page, paginate: Math.min(paginate, 16), search }),
    ]);
    res.json({
      platform: 'both',
      configured: hhc.configured || arabia.configured,
      items: [...hhc.items, ...arabia.items],
      hhc,
      arabia,
    });
    return;
  }
  res.status(400).json({ error: 'Invalid platform. Use hhc, arabia, or both.' });
});

const dropshipCatalogItemSchema = z.object({
  platform: z.enum(['hhc', 'arabia']),
  sku: z.string().max(80).optional().default(''),
  title: z.string().max(180).optional().default(''),
  description: z.string().max(1500).optional().default(''),
  costPrice: z.number().positive().nullable().optional().default(null),
  currency: z.enum(['PKR', 'AED', 'SAR', 'USD']).optional().default('PKR'),
  stock: z.number().int().min(0).max(100000).nullable().optional().default(null),
  category: z.string().max(80).optional().default(''),
  images: z.array(z.string().max(500)).max(8).optional().default([]),
  sourceUrl: z.string().max(500).optional().default(''),
});

const dropshipAiImportSchema = z.object({
  platform: z.enum(['hhc', 'arabia', 'both']).default('both'),
  ownerCommand: z.string().max(1000).optional().default(''),
  productUrl: z.string().max(500).optional().default(''),
  pastedText: z.string().max(6000).optional().default(''),
  selectedItems: z.array(dropshipCatalogItemSchema).max(12).optional().default([]),
  imageUrls: z.array(z.string().max(500)).max(12).optional().default([]),
  pricingMode: z.enum(['fixed_pkr', 'percent_margin']).default('fixed_pkr'),
  fixedMarkupPkr: z.number().min(0).max(50000).default(550),
  targetMarginPercent: z.number().min(5).max(300).default(35),
  includeComparePrice: z.boolean().default(true),
  aedToPkrRate: z.number().min(10).max(500).default(76),
  sarToPkrRate: z.number().min(10).max(500).default(74),
  usdToPkrRate: z.number().min(50).max(1000).default(278),
  autoPublish: z.boolean().optional().default(false),
});

adminRouter.post('/dropshipping/import-ai', async (req, res) => {
  const parsed = dropshipAiImportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const data = parsed.data;
  const fetchedItems: Array<{
    platform: DropshippingPlatform;
    sku?: string;
    title?: string;
    description?: string;
    costPrice?: number | null;
    currency?: 'PKR' | 'AED' | 'SAR' | 'USD';
    stock?: number | null;
    category?: string;
    images?: string[];
    sourceUrl?: string;
    textSnippet?: string;
  }> = [];

  for (const item of data.selectedItems) {
    const cleanImgs = item.images.filter((u) => Boolean(u) && safeImageUrl(u));
    const cleanUrl = item.sourceUrl && isSafeExternalUrl(item.sourceUrl) ? item.sourceUrl : '';
    fetchedItems.push({
      platform: item.platform,
      sku: item.sku,
      title: item.title,
      description: item.description,
      costPrice: item.costPrice,
      currency: item.currency,
      stock: item.stock,
      category: item.category,
      images: cleanImgs,
      sourceUrl: cleanUrl,
    });
  }

  if (data.productUrl.trim()) {
    try {
      const page = await fetchDropshippingProductUrl(data.productUrl.trim());
      fetchedItems.push({
        platform: page.platform,
        sku: page.sku,
        title: page.title,
        description: page.description,
        costPrice: page.price,
        currency: page.currency,
        stock: 15,
        images: page.images.filter((u) => safeImageUrl(u)),
        sourceUrl: page.sourceUrl,
        textSnippet: page.textSnippet,
      });
    } catch (err) {
      const status = (err as { statusCode?: number })?.statusCode || 502;
      res.status(status).json({
        error: err instanceof Error ? err.message : 'Unable to read that product link.',
      });
      return;
    }
  }

  const safeExtraImages = data.imageUrls
    .map((u) => u.trim())
    .filter((u) => Boolean(u) && safeImageUrl(u));

  if (fetchedItems.length === 0 && !data.pastedText.trim()) {
    res.status(400).json({
      error:
        'Select at least one live catalog item, paste an HHC/Arabia product link, or paste supplier product details.',
    });
    return;
  }

  const categories = db
    .prepare(`SELECT id, name FROM categories ORDER BY sort_order ASC, id ASC`)
    .all() as Array<{ id: number; name: string }>;

  try {
    const result = await generateDropshippingListings({
      platform: data.platform,
      ownerCommand: data.ownerCommand,
      pastedText: data.pastedText,
      fetchedItems,
      imageUrls: safeExtraImages,
      categories,
      pricingMode: data.pricingMode,
      fixedMarkupPkr: Math.round(data.fixedMarkupPkr),
      targetMarginPercent: Math.round(data.targetMarginPercent),
      includeComparePrice: data.includeComparePrice,
      aedToPkrRate: data.aedToPkrRate,
      sarToPkrRate: data.sarToPkrRate,
      usdToPkrRate: data.usdToPkrRate,
    });

    const supplierCache = new Map<DropshippingPlatform, number>();
    const getSupplierId = (platform: DropshippingPlatform) => {
      if (!supplierCache.has(platform)) {
        supplierCache.set(platform, ensureDropshippingSupplier(platform));
      }
      return supplierCache.get(platform)!;
    };

    const draftsWithSuppliers = result.drafts.map((d) => ({
      ...d,
      supplierId: getSupplierId(d.sourcePlatform),
    }));

    const publishedProducts: Array<ReturnType<typeof mapProduct>> = [];
    if (data.autoPublish) {
      const now = new Date().toISOString();
      const insertStmt = db.prepare(`
        INSERT INTO products (
          title, slug, description, category_id, supplier_id,
          price, discount_price, cost_price, stock, images_json, video_url,
          is_seasonal_pick, limited_offer_enabled, offer_start, offer_end,
          is_active, source_platform, source_sku, source_url, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, 0, NULL, NULL, 1, ?, ?, ?, ?, ?)
      `);
      const selectStmt = db.prepare(`
        SELECT p.*, c.name AS category_name, c.slug AS category_slug, s.name AS supplier_name
        FROM products p
        JOIN categories c ON c.id = p.category_id
        LEFT JOIN suppliers s ON s.id = p.supplier_id
        WHERE p.id = ?
      `);

      for (const d of draftsWithSuppliers) {
        const slug = getUniqueSlug('products', d.title);
        const safeImgs = d.images.filter((u) => safeImageUrl(u)).slice(0, 8);
        const cleanSourceUrl =
          d.sourceUrl && isSafeExternalUrl(d.sourceUrl) ? d.sourceUrl : '';
        const info = insertStmt.run(
          d.title,
          slug,
          d.description,
          d.categoryId,
          d.supplierId,
          d.suggestedPrice,
          d.suggestedDiscountPrice,
          d.costPrice,
          d.suggestedStock,
          JSON.stringify(safeImgs),
          d.isSeasonalPick ? 1 : 0,
          d.sourcePlatform,
          d.sourceSku || '',
          cleanSourceUrl,
          now,
          now
        );
        const row = selectStmt.get(Number(info.lastInsertRowid)) as unknown as DbProduct & {
          category_name: string;
          category_slug: string;
          supplier_name: string | null;
        };
        if (row) publishedProducts.push(mapProduct(row, true));
      }
    }

    res.json({
      summary: result.summary,
      drafts: draftsWithSuppliers,
      autoPublished: data.autoPublish,
      publishedProducts,
    });
  } catch (err) {
    const messageOut =
      err instanceof Error ? err.message : 'Dropshipping AI listing failed right now.';
    const maybeStatus =
      (err as { statusCode?: number; status?: number })?.statusCode ||
      (err as { status?: number })?.status;
    if (maybeStatus === 503) {
      res.status(503).json({ error: messageOut });
      return;
    }
    if (maybeStatus === 429 || /RESOURCE_EXHAUSTED|quota/i.test(messageOut)) {
      res.status(429).json({
        error: 'AI quota limit reached right now. Please try again shortly.',
      });
      return;
    }
    res.status(500).json({ error: messageOut });
  }
});

// AI 5-scene How-To-Use Video Script Generator (owner-only)
const aiVideoScriptSchema = z.object({
  title: z.string().trim().min(2).max(140),
  description: z.string().trim().max(2500).optional().default(''),
  categoryName: z.string().trim().max(80).optional().default('Home Items'),
  pricePkr: z.number().int().positive().max(10_000_000),
  discountPricePkr: z.number().int().positive().max(10_000_000).nullable().optional().default(null),
});

adminRouter.post('/ai/video-script', async (req, res) => {
  const parsed = aiVideoScriptSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const settings = getSettingsRow();
  try {
    const script = await generateProductHowToScript({
      title: parsed.data.title,
      description: parsed.data.description,
      categoryName: parsed.data.categoryName,
      pricePkr: parsed.data.pricePkr,
      discountPricePkr: parsed.data.discountPricePkr,
      storeName: settings.store_name,
      whatsappDisplay: settings.whatsapp_display,
    });
    res.json({ script });
  } catch (err) {
    const messageOut =
      err instanceof Error ? err.message : 'Unable to generate video script right now.';
    const maybeStatus =
      (err as { statusCode?: number; status?: number })?.statusCode ||
      (err as { status?: number })?.status;
    if (maybeStatus === 503 || maybeStatus === 504) {
      res.status(maybeStatus).json({ error: messageOut });
      return;
    }
    if (maybeStatus === 429 || /RESOURCE_EXHAUSTED|quota/i.test(messageOut)) {
      res.status(429).json({
        error: 'AI quota limit reached right now. Please try again shortly.',
      });
      return;
    }
    res.status(500).json({ error: messageOut });
  }
});

const aiVideoVoiceoverSchema = z.object({
  scenes: z
    .array(
      z.object({
        label: z.string().trim().max(40).optional().default(''),
        headline: z.string().trim().max(80).optional().default(''),
        caption: z.string().trim().max(180).optional().default(''),
      })
    )
    .min(1)
    .max(5),
  ctaLine: z.string().trim().max(160).optional().default(''),
  voice: z.enum(ALLOWED_TTS_VOICES).optional().default('Kore'),
});

adminRouter.post('/ai/video-voiceover', async (req, res) => {
  const parsed = aiVideoVoiceoverSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  try {
    const clips = await generateVideoVoiceoverClips({
      scenes: parsed.data.scenes,
      ctaLine: parsed.data.ctaLine,
      voice: parsed.data.voice,
    });
    res.json({ clips, voice: parsed.data.voice });
  } catch (err) {
    const messageOut =
      err instanceof Error ? err.message : 'Unable to generate AI voiceover right now.';
    const maybeStatus =
      (err as { statusCode?: number; status?: number })?.statusCode ||
      (err as { status?: number })?.status;
    if (maybeStatus === 503 || maybeStatus === 504) {
      res.status(maybeStatus).json({ error: messageOut });
      return;
    }
    if (maybeStatus === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(messageOut)) {
      res.status(429).json({
        error: 'Daily AI voiceover limit reached right now. Video will still render cleanly with captions.',
      });
      return;
    }
    res.status(500).json({ error: messageOut });
  }
});

// Admin Order Courier Tracking & Promo Coupons
const orderTrackingSchema = z.object({
  courierName: z.string().trim().max(60).optional().default(''),
  trackingNumber: z.string().trim().max(80).optional().default(''),
});

adminRouter.patch('/orders/:id/tracking', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid order ID.' });
    return;
  }
  const parsed = orderTrackingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const existing = db.prepare(`SELECT id FROM orders WHERE id = ?`).get(id) as { id: number } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE orders
    SET courier_name = ?, tracking_number = ?, updated_at = ?
    WHERE id = ?
  `).run(parsed.data.courierName, parsed.data.trackingNumber, now, id);

  const row = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(id) as unknown as DbOrder;
  const items = db.prepare(`SELECT * FROM order_items WHERE order_id = ?`).all(id) as unknown as DbOrderItem[];
  res.json({ order: mapOrder(row, items) });
});

const couponCreateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3, 'Code must be at least 3 characters.')
    .max(30, 'Code is too long.')
    .regex(/^[A-Za-z0-9_-]+$/, 'Only letters, numbers, dashes, and underscores allowed.'),
  discountType: z.enum(['fixed', 'percent']),
  discountValue: z.number().int().positive('Discount value must be greater than 0.').max(1_000_000),
  minOrderPkr: z.number().int().min(0).max(10_000_000).optional().default(0),
  maxUses: z.number().int().positive().max(1_000_000).nullable().optional().default(null),
  expiresAt: z.string().trim().max(40).nullable().optional().default(null),
  isActive: z.boolean().optional().default(true),
});

function mapCoupon(row: DbCoupon) {
  return {
    id: row.id,
    code: row.code,
    discountType: row.discount_type,
    discountValue: row.discount_value,
    minOrderPkr: row.min_order_pkr,
    maxUses: row.max_uses,
    usedCount: row.used_count,
    expiresAt: row.expires_at,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
  };
}

adminRouter.get('/coupons', (_req, res) => {
  const rows = db.prepare(`SELECT * FROM coupons ORDER BY id DESC`).all() as unknown as DbCoupon[];
  res.json({ coupons: rows.map(mapCoupon) });
});

adminRouter.post('/coupons', (req, res) => {
  const parsed = couponCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const { discountType, discountValue, minOrderPkr, maxUses, expiresAt, isActive } = parsed.data;
  if (discountType === 'percent' && discountValue > 80) {
    res.status(400).json({ error: 'Percentage discount cannot exceed 80%.' });
    return;
  }
  const code = parsed.data.code.toUpperCase();
  const exists = db.prepare(`SELECT id FROM coupons WHERE UPPER(code) = ?`).get(code);
  if (exists) {
    res.status(409).json({ error: `Promo code "${code}" already exists.` });
    return;
  }
  const cleanExp = expiresAt && !Number.isNaN(Date.parse(expiresAt)) ? new Date(expiresAt).toISOString() : null;
  const now = new Date().toISOString();
  const info = db
    .prepare(`
      INSERT INTO coupons (code, discount_type, discount_value, min_order_pkr, max_uses, used_count, expires_at, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?)
    `)
    .run(code, discountType, discountValue, minOrderPkr, maxUses, cleanExp, isActive ? 1 : 0, now, now);
  const row = db.prepare(`SELECT * FROM coupons WHERE id = ?`).get(Number(info.lastInsertRowid)) as unknown as DbCoupon;
  res.status(201).json({ coupon: mapCoupon(row) });
});

adminRouter.patch('/coupons/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid coupon ID.' });
    return;
  }
  const isActive = Boolean(req.body?.isActive);
  const info = db
    .prepare(`UPDATE coupons SET is_active = ?, updated_at = ? WHERE id = ?`)
    .run(isActive ? 1 : 0, new Date().toISOString(), id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Coupon not found.' });
    return;
  }
  const row = db.prepare(`SELECT * FROM coupons WHERE id = ?`).get(id) as unknown as DbCoupon;
  res.json({ coupon: mapCoupon(row) });
});

adminRouter.delete('/coupons/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid coupon ID.' });
    return;
  }
  db.prepare(`DELETE FROM coupons WHERE id = ?`).run(id);
  res.json({ ok: true });
});

// Permanent Cloud Sync Export & Safe Upsert Restore (strictly behind requireAdminAuth)
adminRouter.get('/cloud/snapshot', (_req, res) => {
  const settingsRow = getSettingsRow();
  const categories = (
    db.prepare(`SELECT * FROM categories ORDER BY sort_order ASC, id ASC`).all() as unknown as DbCategory[]
  ).map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    imageUrl: c.image_url || '',
    sortOrder: c.sort_order || 0,
    createdAt: c.created_at,
  }));

  const products = (
    db
      .prepare(`
        SELECT p.*, c.name AS category_name, c.slug AS category_slug
        FROM products p
        JOIN categories c ON c.id = p.category_id
        ORDER BY p.id ASC
      `)
      .all() as unknown as Array<DbProduct & { category_name: string; category_slug: string }>
  ).map((p) => {
    let images: string[] = [];
    try {
      const parsed = JSON.parse(p.images_json || '[]');
      if (Array.isArray(parsed)) images = parsed.map(String).slice(0, 10);
    } catch {
      images = [];
    }
    return {
      id: p.id,
      title: p.title,
      slug: p.slug,
      description: p.description || '',
      categoryId: p.category_id,
      categoryName: p.category_name,
      categorySlug: p.category_slug,
      supplierId: p.supplier_id,
      price: p.price,
      discountPrice: p.discount_price,
      costPrice: p.cost_price,
      stock: p.stock,
      images,
      videoUrl: p.video_url || '',
      isSeasonalPick: Boolean(p.is_seasonal_pick),
      limitedOfferEnabled: Boolean(p.limited_offer_enabled),
      offerStart: p.offer_start,
      offerEnd: p.offer_end,
      isActive: Boolean(p.is_active),
      createdAt: p.created_at,
      updatedAt: p.updated_at,
    };
  });

  const suppliers = (
    db.prepare(`SELECT * FROM suppliers ORDER BY id ASC`).all() as unknown as DbSupplier[]
  ).map((s) => ({
    id: s.id,
    name: s.name,
    phone: s.phone || '',
    address: s.address || '',
    itemsSupplied: s.items_supplied || '',
    balanceOwed: s.balance_owed || 0,
    createdAt: s.created_at,
    updatedAt: s.updated_at,
  }));

  const customers = (
    db.prepare(`SELECT * FROM customers ORDER BY id ASC`).all() as Array<{
      id: number;
      name: string;
      phone_display: string;
      phone_normalized: string;
      address: string;
      city: string;
      created_at: string;
      updated_at: string;
    }>
  ).map((c) => ({
    id: c.id,
    name: c.name,
    phoneDisplay: c.phone_display || '',
    phoneNormalized: c.phone_normalized || '',
    address: c.address || '',
    city: c.city || '',
    createdAt: c.created_at,
    updatedAt: c.updated_at,
  }));

  const orderRows = db.prepare(`SELECT * FROM orders ORDER BY id ASC`).all() as unknown as DbOrder[];
  const orders = orderRows.map((o) => {
    const items = db
      .prepare(`SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC`)
      .all(o.id) as unknown as DbOrderItem[];
    return {
      id: o.id,
      orderNumber: o.order_number,
      customerName: o.customer_name,
      customerEmail: o.customer_email || '',
      phone: o.phone,
      address: o.address,
      city: o.city,
      note: o.note || '',
      subtotal: o.subtotal,
      discount: o.discount,
      couponCode: o.coupon_code || '',
      couponDiscount: o.coupon_discount || 0,
      courierName: o.courier_name || '',
      trackingNumber: o.tracking_number || '',
      total: o.total,
      status: o.status,
      items: items.map((it) => ({
        productId: it.product_id,
        productTitle: it.product_title,
        productImage: it.product_image,
        originalPrice: it.original_price,
        unitPrice: it.unit_price,
        costPrice: it.cost_price,
        quantity: it.quantity,
        lineTotal: it.line_total,
      })),
      createdAt: o.created_at,
      updatedAt: o.updated_at,
    };
  });

  const demands = (
    db.prepare(`SELECT * FROM customer_demands ORDER BY id ASC`).all() as unknown as DbDemand[]
  ).map((d) => ({
    id: d.id,
    itemName: d.item_name,
    category: d.category || 'General',
    budgetPkr: d.budget_pkr,
    details: d.details || '',
    customerName: d.customer_name,
    phone: d.phone || '',
    status: d.status,
    createdAt: d.created_at,
  }));

  const feedback = (
    db.prepare(`SELECT * FROM customer_feedback ORDER BY id ASC`).all() as unknown as DbFeedback[]
  ).map((f) => ({
    id: f.id,
    customerName: f.customer_name,
    city: f.city || '',
    rating: f.rating,
    message: f.message,
    orderNumber: f.order_number || '',
    isApproved: Boolean(f.is_approved),
    createdAt: f.created_at,
  }));

  const coupons = (
    db.prepare(`SELECT * FROM coupons ORDER BY id ASC`).all() as unknown as DbCoupon[]
  ).map(mapCoupon);

  res.json({
    snapshot: {
      settings: mapSettings(settingsRow),
      categories,
      products,
      suppliers,
      customers,
      orders,
      demands,
      feedback,
      coupons,
    },
  });
});

const cloudRestoreSchema = z.object({
  settings: z
    .object({
      storeName: z.string().max(80).optional(),
      tagline: z.string().max(160).optional(),
      logoUrl: z.string().max(500).optional(),
      whatsappDisplay: z.string().max(30).optional(),
      whatsappLink: z.string().max(30).optional(),
      deliveryText: z.string().max(160).optional(),
      city: z.string().max(100).optional(),
      lowStockThreshold: z.number().int().min(0).max(1000).optional(),
      themeTemplate: z.enum(['royal_atelier', 'obsidian_gold', 'emerald_ivory']).optional(),
    })
    .optional(),
  categories: z
    .array(
      z.object({
        id: z.number().int().positive(),
        name: z.string().min(1).max(80),
        slug: z.string().min(1).max(80),
        imageUrl: z.string().max(500).optional().default(''),
        sortOrder: z.number().int().optional().default(0),
        createdAt: z.string().optional(),
      })
    )
    .max(100)
    .optional()
    .default([]),
  suppliers: z
    .array(
      z.object({
        id: z.number().int().positive(),
        name: z.string().min(1).max(120),
        phone: z.string().max(30).optional().default(''),
        address: z.string().max(240).optional().default(''),
        itemsSupplied: z.string().max(300).optional().default(''),
        balanceOwed: z.number().int().min(0).optional().default(0),
        createdAt: z.string().optional(),
        updatedAt: z.string().optional(),
      })
    )
    .max(300)
    .optional()
    .default([]),
  products: z
    .array(
      z.object({
        id: z.number().int().positive(),
        title: z.string().min(1).max(160),
        slug: z.string().min(1).max(160),
        description: z.string().max(2000).optional().default(''),
        categoryId: z.number().int().positive(),
        supplierId: z.number().int().positive().nullable().optional().default(null),
        price: z.number().int().positive(),
        discountPrice: z.number().int().positive().nullable().optional().default(null),
        costPrice: z.number().int().min(0).nullable().optional().default(null),
        stock: z.number().int().min(0).optional().default(0),
        images: z.array(z.string().max(500)).max(10).optional().default([]),
        videoUrl: z.string().max(500).optional().default(''),
        isSeasonalPick: z.boolean().optional().default(false),
        limitedOfferEnabled: z.boolean().optional().default(false),
        offerStart: z.string().nullable().optional().default(null),
        offerEnd: z.string().nullable().optional().default(null),
        isActive: z.boolean().optional().default(true),
        createdAt: z.string().optional(),
        updatedAt: z.string().optional(),
      })
    )
    .max(500)
    .optional()
    .default([]),
  customers: z
    .array(
      z.object({
        id: z.number().int().positive(),
        name: z.string().min(1).max(80),
        phoneDisplay: z.string().max(30).optional().default(''),
        phoneNormalized: z.string().max(30).optional().default(''),
        address: z.string().max(300).optional().default(''),
        city: z.string().max(80).optional().default(''),
        createdAt: z.string().optional(),
        updatedAt: z.string().optional(),
      })
    )
    .max(1000)
    .optional()
    .default([]),
  orders: z
    .array(
      z.object({
        id: z.number().int().positive(),
        orderNumber: z.string().min(1).max(40),
        customerName: z.string().max(80),
        customerEmail: z.string().max(160).optional().default(''),
        phone: z.string().max(30).optional().default(''),
        address: z.string().max(300).optional().default(''),
        city: z.string().max(80).optional().default(''),
        note: z.string().max(400).optional().default(''),
        subtotal: z.number().int().min(0).optional().default(0),
        discount: z.number().int().min(0).optional().default(0),
        couponCode: z.string().max(40).optional().default(''),
        couponDiscount: z.number().int().min(0).optional().default(0),
        courierName: z.string().max(60).optional().default(''),
        trackingNumber: z.string().max(80).optional().default(''),
        total: z.number().int().min(0).optional().default(0),
        status: z.string().optional().default('New'),
        items: z.array(z.record(z.string(), z.unknown())).max(50).optional().default([]),
        createdAt: z.string().optional(),
        updatedAt: z.string().optional(),
      })
    )
    .max(1000)
    .optional()
    .default([]),
  demands: z
    .array(
      z.object({
        itemName: z.string().min(1).max(140),
        category: z.string().max(80).optional().default('General'),
        budgetPkr: z.number().int().positive().nullable().optional().default(null),
        details: z.string().max(600).optional().default(''),
        customerName: z.string().min(1).max(80),
        phone: z.string().max(30).optional().default(''),
        status: z.string().optional().default('New'),
        createdAt: z.string().optional(),
      })
    )
    .max(500)
    .optional()
    .default([]),
  feedback: z
    .array(
      z.object({
        customerName: z.string().min(1).max(80),
        city: z.string().max(60).optional().default(''),
        rating: z.number().int().min(1).max(5),
        message: z.string().min(1).max(600),
        orderNumber: z.string().max(30).optional().default(''),
        isApproved: z.boolean().optional().default(false),
        createdAt: z.string().optional(),
      })
    )
    .max(500)
    .optional()
    .default([]),
  coupons: z
    .array(
      z.object({
        id: z.number().int().positive(),
        code: z.string().min(2).max(40),
        discountType: z.enum(['fixed', 'percent']),
        discountValue: z.number().int().positive(),
        minOrderPkr: z.number().int().min(0).optional().default(0),
        maxUses: z.number().int().positive().nullable().optional().default(null),
        usedCount: z.number().int().min(0).optional().default(0),
        expiresAt: z.string().nullable().optional().default(null),
        isActive: z.boolean().optional().default(true),
        createdAt: z.string().optional(),
      })
    )
    .max(200)
    .optional()
    .default([]),
});

adminRouter.post('/cloud/restore', (req, res) => {
  const parsed = cloudRestoreSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const snap = parsed.data;
  const now = new Date().toISOString();
  let restoredProducts = 0;
  let restoredDemands = 0;
  let restoredFeedback = 0;
  let restoredOrders = 0;

  runInTransaction(() => {
    if (snap.settings?.storeName) {
      db.prepare(`
        UPDATE store_settings
        SET store_name = ?, tagline = ?, logo_url = ?, whatsapp_display = ?, whatsapp_link = ?,
            delivery_text = ?, city = ?, low_stock_threshold = ?, theme_template = ?, updated_at = ?
        WHERE id = 1
      `).run(
        snap.settings.storeName,
        snap.settings.tagline || '',
        snap.settings.logoUrl || '',
        snap.settings.whatsappDisplay || '03099709880',
        snap.settings.whatsappLink || '923099709880',
        snap.settings.deliveryText || 'Free Cash on Delivery across Pakistan',
        snap.settings.city || 'Gujrat, Punjab, Pakistan',
        snap.settings.lowStockThreshold ?? 5,
        snap.settings.themeTemplate || 'royal_atelier',
        now
      );
    }

    const upsertCat = db.prepare(`
      INSERT INTO categories (id, name, slug, image_url, sort_order, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(slug) DO UPDATE SET name = excluded.name, image_url = excluded.image_url, sort_order = excluded.sort_order
    `);
    for (const c of snap.categories) {
      upsertCat.run(c.id, c.name, c.slug, c.imageUrl || '', c.sortOrder || 0, c.createdAt || now);
    }

    const upsertSup = db.prepare(`
      INSERT INTO suppliers (id, name, phone, address, items_supplied, balance_owed, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name, phone = excluded.phone, address = excluded.address,
        items_supplied = excluded.items_supplied, balance_owed = excluded.balance_owed, updated_at = excluded.updated_at
    `);
    for (const s of snap.suppliers) {
      upsertSup.run(s.id, s.name, s.phone, s.address, s.itemsSupplied, s.balanceOwed, s.createdAt || now, s.updatedAt || now);
    }

    const upsertProd = db.prepare(`
      INSERT INTO products (
        id, title, slug, description, category_id, supplier_id, price, discount_price, cost_price,
        stock, images_json, video_url, is_seasonal_pick, limited_offer_enabled, offer_start, offer_end,
        is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(slug) DO UPDATE SET
        title = excluded.title, description = excluded.description, category_id = excluded.category_id,
        supplier_id = excluded.supplier_id, price = excluded.price, discount_price = excluded.discount_price,
        cost_price = excluded.cost_price, stock = excluded.stock, images_json = excluded.images_json,
        video_url = excluded.video_url, is_seasonal_pick = excluded.is_seasonal_pick,
        limited_offer_enabled = excluded.limited_offer_enabled, offer_start = excluded.offer_start,
        offer_end = excluded.offer_end, is_active = excluded.is_active, updated_at = excluded.updated_at
    `);
    for (const p of snap.products) {
      const catExists = db.prepare(`SELECT id FROM categories WHERE id = ?`).get(p.categoryId) as { id: number } | undefined;
      const fallbackCat = catExists || (db.prepare(`SELECT id FROM categories ORDER BY id ASC LIMIT 1`).get() as { id: number } | undefined);
      if (!fallbackCat) continue;
      const validDiscount = p.discountPrice && p.discountPrice > 0 && p.discountPrice < p.price ? p.discountPrice : null;
      upsertProd.run(
        p.id,
        p.title,
        p.slug,
        p.description || '',
        fallbackCat.id,
        p.supplierId || null,
        p.price,
        validDiscount,
        p.costPrice ?? null,
        Math.max(0, p.stock),
        JSON.stringify(p.images || []),
        p.videoUrl || '',
        p.isSeasonalPick ? 1 : 0,
        p.limitedOfferEnabled ? 1 : 0,
        p.offerStart || null,
        p.offerEnd || null,
        p.isActive ? 1 : 0,
        p.createdAt || now,
        p.updatedAt || now
      );
      restoredProducts += 1;
    }

    const upsertCust = db.prepare(`
      INSERT INTO customers (id, phone_normalized, phone_display, name, address, city, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(phone_normalized) DO UPDATE SET name = excluded.name, address = excluded.address, city = excluded.city, updated_at = excluded.updated_at
    `);
    for (const c of snap.customers) {
      const norm = c.phoneNormalized || c.phoneDisplay.replace(/\D/g, '') || `cust_${c.id}`;
      upsertCust.run(c.id, norm, c.phoneDisplay || norm, c.name, c.address || '', c.city || '', c.createdAt || now, c.updatedAt || now);
    }

    for (const o of snap.orders) {
      const existingOrd = db.prepare(`SELECT id FROM orders WHERE order_number = ?`).get(o.orderNumber);
      if (existingOrd) continue;
      const phoneNorm = (o.phone || '').replace(/\D/g, '') || `ord_${o.id}`;
      upsertCust.run(o.id, phoneNorm, o.phone || phoneNorm, o.customerName, o.address || '', o.city || '', o.createdAt || now, o.updatedAt || now);
      const custRow = db.prepare(`SELECT id FROM customers WHERE phone_normalized = ?`).get(phoneNorm) as { id: number } | undefined;
      if (!custRow) continue;
      const safeStatus = ['New', 'Confirmed', 'Packed', 'Out for Delivery', 'Delivered', 'Cancelled'].includes(o.status)
        ? o.status
        : 'New';
      const info = db.prepare(`
        INSERT OR IGNORE INTO orders (
          order_number, idempotency_key, fingerprint, customer_id, customer_name, customer_email, phone, address, city, note,
          subtotal, discount, coupon_code, coupon_discount, courier_name, tracking_number, delivery_fee, total,
          status, stock_deducted, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 0, ?, ?)
      `).run(
        o.orderNumber,
        `cloud_${o.orderNumber}_${o.id}`,
        `cloud_restore_${o.orderNumber}`,
        custRow.id,
        o.customerName,
        o.customerEmail || '',
        o.phone || '',
        o.address || '',
        o.city || '',
        o.note || '',
        o.subtotal || 0,
        o.discount || 0,
        o.couponCode || '',
        o.couponDiscount || 0,
        o.courierName || '',
        o.trackingNumber || '',
        o.total || 0,
        safeStatus,
        o.createdAt || now,
        o.updatedAt || now
      );
      if (info.changes > 0) {
        restoredOrders += 1;
        const orderId = Number(info.lastInsertRowid);
        const insItem = db.prepare(`
          INSERT INTO order_items (order_id, product_id, product_title, product_image, original_price, unit_price, cost_price, quantity, line_total)
          VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const it of o.items || []) {
          const qty = Math.max(1, Number(it.quantity) || 1);
          const unit = Math.max(0, Number(it.unitPrice) || 0);
          insItem.run(
            orderId,
            String(it.productTitle || 'Item'),
            String(it.productImage || ''),
            Math.max(0, Number(it.originalPrice) || unit),
            unit,
            typeof it.costPrice === 'number' ? it.costPrice : null,
            qty,
            Math.max(0, Number(it.lineTotal) || qty * unit)
          );
        }
      }
    }

    for (const d of snap.demands) {
      const exists = db
        .prepare(`SELECT id FROM customer_demands WHERE item_name = ? AND customer_name = ? AND created_at = ?`)
        .get(d.itemName, d.customerName, d.createdAt || '');
      if (exists) continue;
      const safeStatus = ['New', 'Sourcing', 'Added', 'Closed'].includes(d.status) ? d.status : 'New';
      db.prepare(`
        INSERT INTO customer_demands (item_name, category, budget_pkr, details, customer_name, phone, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(d.itemName, d.category || 'General', d.budgetPkr ?? null, d.details || '', d.customerName, d.phone || '', safeStatus, d.createdAt || now);
      restoredDemands += 1;
    }

    for (const f of snap.feedback) {
      const exists = db
        .prepare(`SELECT id FROM customer_feedback WHERE customer_name = ? AND message = ? AND created_at = ?`)
        .get(f.customerName, f.message, f.createdAt || '');
      if (exists) continue;
      db.prepare(`
        INSERT INTO customer_feedback (customer_name, city, rating, message, order_number, is_approved, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(f.customerName, f.city || '', f.rating, f.message, f.orderNumber || '', f.isApproved ? 1 : 0, f.createdAt || now);
      restoredFeedback += 1;
    }

    const upsertCoupon = db.prepare(`
      INSERT INTO coupons (code, discount_type, discount_value, min_order_pkr, max_uses, used_count, expires_at, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(code) DO UPDATE SET
        discount_type = excluded.discount_type, discount_value = excluded.discount_value,
        min_order_pkr = excluded.min_order_pkr, max_uses = excluded.max_uses,
        used_count = excluded.used_count, expires_at = excluded.expires_at,
        is_active = excluded.is_active, updated_at = excluded.updated_at
    `);
    for (const c of snap.coupons) {
      upsertCoupon.run(
        c.code.trim().toUpperCase(),
        c.discountType,
        c.discountValue,
        c.minOrderPkr || 0,
        c.maxUses ?? null,
        c.usedCount || 0,
        c.expiresAt || null,
        c.isActive ? 1 : 0,
        c.createdAt || now,
        now
      );
    }
  });

  try {
    db.exec('PRAGMA wal_checkpoint(PASSIVE);');
  } catch {
    // ignore checkpoint warning
  }

  res.json({
    ok: true,
    restored: {
      products: restoredProducts,
      orders: restoredOrders,
      demands: restoredDemands,
      feedback: restoredFeedback,
    },
  });
});

app.use('/api/admin', adminRouter);

// Any unknown /api route returns JSON 404
app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Global error handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Server error:', err.message);
  res.status(500).json({ error: 'Something went wrong on the server.' });
});

// ---------- Vite dev middleware or static production serving ----------

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  if (!isProduction) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Tafnoor Corner server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
