import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  Category,
  CouponRecord,
  CustomerFeedback,
  Product,
  StoreSettings,
} from '../types';
import { OperationType, firestoreDb, handleFirestoreError } from './firebase';

export interface CloudSnapshotPayload {
  settings: StoreSettings;
  categories: Array<{
    id: number;
    name: string;
    slug: string;
    imageUrl: string;
    sortOrder: number;
    createdAt: string;
  }>;
  products: Array<{
    id: number;
    title: string;
    slug: string;
    description: string;
    categoryId: number;
    categoryName: string;
    categorySlug: string;
    supplierId: number | null;
    price: number;
    discountPrice: number | null;
    costPrice: number | null;
    stock: number;
    images: string[];
    videoUrl: string;
    isSeasonalPick: boolean;
    limitedOfferEnabled: boolean;
    offerStart: string | null;
    offerEnd: string | null;
    isActive: boolean;
    createdAt: string;
    updatedAt: string;
  }>;
  suppliers: Array<{
    id: number;
    name: string;
    phone: string;
    address: string;
    itemsSupplied: string;
    balanceOwed: number;
    createdAt: string;
    updatedAt: string;
  }>;
  customers: Array<{
    id: number;
    name: string;
    phoneDisplay: string;
    phoneNormalized: string;
    address: string;
    city: string;
    createdAt: string;
    updatedAt: string;
  }>;
  orders: Array<{
    id: number;
    orderNumber: string;
    idempotencyKey?: string;
    fingerprint?: string;
    customerId?: number;
    customerName: string;
    customerEmail?: string;
    phone: string;
    address: string;
    city: string;
    note: string;
    subtotal: number;
    discount: number;
    couponCode: string;
    couponDiscount: number;
    courierName: string;
    trackingNumber: string;
    total: number;
    status: string;
    items: Array<Record<string, unknown>>;
    createdAt: string;
    updatedAt: string;
  }>;
  demands: Array<{
    id: number;
    itemName: string;
    category: string;
    budgetPkr: number | null;
    details: string;
    customerName: string;
    phone: string;
    status: string;
    createdAt: string;
  }>;
  feedback: Array<{
    id: number;
    customerName: string;
    city: string;
    rating: number;
    message: string;
    orderNumber: string;
    isApproved: boolean;
    createdAt: string;
  }>;
  coupons: CouponRecord[];
}

function cleanStr(val: unknown, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function cleanOptInt(val: unknown, min: number, max: number): number | undefined {
  if (val === null || val === undefined || val === '') return undefined;
  const n = Math.round(Number(val));
  if (!Number.isFinite(n) || n < min || n > max) return undefined;
  return n;
}

function cleanOptStr(val: unknown, maxLen: number): string | undefined {
  if (val === null || val === undefined) return undefined;
  const s = String(val).trim().slice(0, maxLen);
  return s ? s : undefined;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out as Partial<T>;
}

function makeDocId(prefix: string, raw: string | number): string {
  const cleaned = String(raw).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return `${prefix}_${cleaned || Date.now()}`;
}

// ---- Public Storefront Cloud Fallback (never shows empty store after container restart) ----
export async function fetchCloudStorefront(): Promise<{
  settings: StoreSettings | null;
  categories: Category[];
  products: Product[];
} | null> {
  try {
    const [settingsSnap, catSnap, prodSnap] = await Promise.all([
      getDoc(doc(firestoreDb, 'store_settings', 'default')),
      getDocs(query(collection(firestoreDb, 'categories'), limit(40))),
      getDocs(query(collection(firestoreDb, 'products'), where('isActive', '==', true), limit(200))),
    ]);

    const settings = settingsSnap.exists()
      ? ({
          storeName: String(settingsSnap.data().storeName || 'Tafnoor Corner'),
          tagline: String(settingsSnap.data().tagline || 'Ghar ki har zaroorat, ek jagah'),
          logoUrl: String(settingsSnap.data().logoUrl || ''),
          whatsappDisplay: String(settingsSnap.data().whatsappDisplay || '03099709880'),
          whatsappLink: String(settingsSnap.data().whatsappLink || '923099709880'),
          deliveryText: String(settingsSnap.data().deliveryText || 'Free Cash on Delivery across Pakistan'),
          city: String(settingsSnap.data().city || 'Gujrat, Punjab, Pakistan'),
          lowStockThreshold: Number(settingsSnap.data().lowStockThreshold ?? 5),
          themeTemplate:
            settingsSnap.data().themeTemplate === 'obsidian_gold' ||
            settingsSnap.data().themeTemplate === 'emerald_ivory'
              ? settingsSnap.data().themeTemplate
              : 'royal_atelier',
        } satisfies StoreSettings)
      : null;

    const categories: Category[] = catSnap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: Number(data.id) || 0,
          name: String(data.name || ''),
          slug: String(data.slug || ''),
          imageUrl: String(data.imageUrl || ''),
          sortOrder: Number(data.sortOrder ?? 0),
          productCount: 0,
        };
      })
      .filter((c) => c.id > 0 && c.name)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    const catMap = new Map(categories.map((c) => [c.id, c]));
    const products: Product[] = prodSnap.docs
      .map((d) => {
        const data = d.data();
        const price = Math.max(1, Number(data.price) || 1);
        const discountPrice =
          typeof data.discountPrice === 'number' && data.discountPrice > 0 && data.discountPrice < price
            ? data.discountPrice
            : null;
        const effectivePrice = discountPrice ?? price;
        const hasDiscount = discountPrice !== null;
        const discountPercent = hasDiscount ? Math.round(((price - discountPrice) / price) * 100) : 0;
        const cat = catMap.get(Number(data.categoryId));
        if (cat) cat.productCount = (cat.productCount || 0) + 1;
        return {
          id: Number(data.id) || 0,
          title: String(data.title || ''),
          slug: String(data.slug || ''),
          description: String(data.description || ''),
          categoryId: Number(data.categoryId) || 1,
          categoryName: String(data.categoryName || cat?.name || 'Home Items'),
          categorySlug: String(data.categorySlug || cat?.slug || 'home-items'),
          price,
          discountPrice,
          effectivePrice,
          hasDiscount,
          discountPercent,
          stock: Math.max(0, Number(data.stock) || 0),
          images: Array.isArray(data.images) ? data.images.map(String).slice(0, 10) : [],
          videoUrl: String(data.videoUrl || ''),
          isSeasonalPick: Boolean(data.isSeasonalPick),
          limitedOfferEnabled: Boolean(data.limitedOfferEnabled),
          offerStart: data.offerStart ? String(data.offerStart) : null,
          offerEnd: data.offerEnd ? String(data.offerEnd) : null,
          isLimitedOfferActive: (() => {
            if (!data.limitedOfferEnabled || !hasDiscount) return false;
            const nowMs = Date.now();
            if (data.offerStart && Date.parse(String(data.offerStart)) > nowMs) return false;
            if (data.offerEnd && Date.parse(String(data.offerEnd)) <= nowMs) return false;
            return true;
          })(),
          isActive: true,
          createdAt: String(data.createdAt || ''),
          updatedAt: String(data.updatedAt || ''),
        } satisfies Product;
      })
      .filter((p) => p.id > 0 && p.title);

    return { settings, categories, products };
  } catch (err) {
    console.warn('Cloud storefront fallback skipped:', err);
    return null;
  }
}

export async function fetchCloudApprovedFeedback(): Promise<CustomerFeedback[]> {
  try {
    const snap = await getDocs(
      query(collection(firestoreDb, 'feedback'), where('isApproved', '==', true), limit(50))
    );
    return snap.docs.map((d, idx) => {
      const data = d.data();
      return {
        id: Number(d.id.replace(/\D/g, '')) || idx + 1,
        customerName: String(data.customerName || 'Verified Shopper'),
        city: String(data.city || ''),
        rating: Math.min(5, Math.max(1, Number(data.rating) || 5)),
        message: String(data.message || ''),
        orderNumber: String(data.orderNumber || ''),
        isApproved: true,
        createdAt: String(data.createdAt || ''),
      };
    });
  } catch {
    return [];
  }
}

// ---- Public Write-Through (Customer Feedback & Product Demands Never Lost) ----
export async function saveCloudDemand(params: {
  itemName: string;
  category?: string;
  budgetPkr?: number | null;
  details?: string;
  customerName: string;
  phone?: string;
}): Promise<void> {
  const id = `dem_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `demands/${id}`;
  try {
    const payload = stripUndefined({
      itemName: cleanStr(params.itemName, 140),
      category: cleanOptStr(params.category, 80),
      budgetPkr: cleanOptInt(params.budgetPkr, 1, 10_000_000),
      details: cleanOptStr(params.details, 600),
      customerName: cleanStr(params.customerName, 80),
      phone: cleanOptStr(params.phone, 30),
      status: 'New',
      createdAt: new Date().toISOString().slice(0, 40),
    });
    await setDoc(doc(firestoreDb, 'demands', id), payload);
  } catch (err) {
    console.warn('Cloud demand mirror warning:', err);
  }
}

export async function saveCloudFeedback(params: {
  customerName: string;
  city?: string;
  rating: number;
  message: string;
  orderNumber?: string;
}): Promise<void> {
  const id = `fb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  try {
    const payload = stripUndefined({
      customerName: cleanStr(params.customerName, 80),
      city: cleanOptStr(params.city, 60),
      rating: Math.min(5, Math.max(1, Math.round(params.rating))),
      message: cleanStr(params.message, 600),
      orderNumber: cleanOptStr(params.orderNumber, 30),
      isApproved: false,
      createdAt: new Date().toISOString().slice(0, 40),
    });
    await setDoc(doc(firestoreDb, 'feedback', id), payload);
  } catch (err) {
    console.warn('Cloud feedback mirror warning:', err);
  }
}

// ---- Admin Permanent Cloud Sync (SQLite -> Firestore) ----
export async function pushFullStoreToCloud(snapshot: CloudSnapshotPayload): Promise<{
  syncedCount: number;
}> {
  let ops: Array<{ ref: ReturnType<typeof doc>; data: Record<string, unknown> }> = [];
  const nowIso = new Date().toISOString().slice(0, 40);

  // Settings
  ops.push({
    ref: doc(firestoreDb, 'store_settings', 'default'),
    data: stripUndefined({
      storeName: cleanStr(snapshot.settings.storeName || 'Tafnoor Corner', 80),
      tagline: cleanStr(snapshot.settings.tagline || '', 160),
      logoUrl: cleanOptStr(snapshot.settings.logoUrl, 500),
      whatsappDisplay: cleanStr(snapshot.settings.whatsappDisplay || '03099709880', 30),
      whatsappLink: cleanStr(snapshot.settings.whatsappLink || '923099709880', 30),
      deliveryText: cleanStr(snapshot.settings.deliveryText || '', 160),
      city: cleanStr(snapshot.settings.city || 'Gujrat, Punjab, Pakistan', 100),
      lowStockThreshold: cleanOptInt(snapshot.settings.lowStockThreshold, 0, 1000) ?? 5,
      themeTemplate:
        snapshot.settings.themeTemplate === 'obsidian_gold' ||
        snapshot.settings.themeTemplate === 'emerald_ivory'
          ? snapshot.settings.themeTemplate
          : 'royal_atelier',
      updatedAt: nowIso,
    }),
  });

  // Categories
  for (const cat of snapshot.categories) {
    ops.push({
      ref: doc(firestoreDb, 'categories', makeDocId('cat', cat.id)),
      data: stripUndefined({
        id: Math.max(1, Math.round(cat.id)),
        name: cleanStr(cat.name, 80),
        slug: cleanStr(cat.slug, 80).toLowerCase().replace(/[^a-z0-9-]/g, '-') || `cat-${cat.id}`,
        imageUrl: cleanOptStr(cat.imageUrl, 500),
        sortOrder: cleanOptInt(cat.sortOrder, 0, 10000) ?? 0,
        createdAt: cleanOptStr(cat.createdAt, 40) ?? nowIso,
      }),
    });
  }

  // Products (public safe fields ONLY) + Admin Product Meta (private costPrice & supplierId)
  for (const p of snapshot.products) {
    const safeImages = Array.isArray(p.images)
      ? p.images.filter((u) => typeof u === 'string' && u.length > 0 && u.length <= 500).slice(0, 10)
      : [];
    ops.push({
      ref: doc(firestoreDb, 'products', makeDocId('prod', p.id)),
      data: stripUndefined({
        id: Math.max(1, Math.round(p.id)),
        title: cleanStr(p.title, 160),
        slug: cleanStr(p.slug, 160) || `product-${p.id}`,
        description: cleanOptStr(p.description, 2000),
        categoryId: Math.max(1, Math.round(p.categoryId)),
        categoryName: cleanOptStr(p.categoryName, 80),
        categorySlug: cleanOptStr(p.categorySlug, 80),
        price: Math.max(1, Math.round(p.price)),
        discountPrice: cleanOptInt(p.discountPrice, 1, 10_000_000),
        stock: Math.max(0, Math.round(p.stock)),
        images: safeImages,
        videoUrl: cleanOptStr(p.videoUrl, 500),
        isSeasonalPick: Boolean(p.isSeasonalPick),
        limitedOfferEnabled: Boolean(p.limitedOfferEnabled),
        offerStart: cleanOptStr(p.offerStart, 40),
        offerEnd: cleanOptStr(p.offerEnd, 40),
        isActive: Boolean(p.isActive),
        createdAt: cleanOptStr(p.createdAt, 40) ?? nowIso,
        updatedAt: cleanOptStr(p.updatedAt, 40) ?? nowIso,
      }),
    });

    if (p.supplierId !== null || p.costPrice !== null) {
      ops.push({
        ref: doc(firestoreDb, 'admin_product_meta', makeDocId('meta', p.id)),
        data: stripUndefined({
          productId: Math.max(1, Math.round(p.id)),
          supplierId: cleanOptInt(p.supplierId, 1, 10_000_000),
          costPrice: cleanOptInt(p.costPrice, 0, 10_000_000),
          updatedAt: nowIso,
        }),
      });
    }
  }

  // Suppliers
  for (const s of snapshot.suppliers) {
    ops.push({
      ref: doc(firestoreDb, 'suppliers', makeDocId('sup', s.id)),
      data: stripUndefined({
        id: Math.max(1, Math.round(s.id)),
        name: cleanStr(s.name, 120),
        phone: cleanOptStr(s.phone, 30),
        address: cleanOptStr(s.address, 240),
        itemsSupplied: cleanOptStr(s.itemsSupplied, 300),
        balanceOwed: cleanOptInt(s.balanceOwed, 0, 100_000_000) ?? 0,
        updatedAt: cleanOptStr(s.updatedAt, 40) ?? nowIso,
      }),
    });
  }

  // Customers
  for (const c of snapshot.customers) {
    ops.push({
      ref: doc(firestoreDb, 'customers', makeDocId('cust', c.id)),
      data: stripUndefined({
        id: Math.max(1, Math.round(c.id)),
        name: cleanStr(c.name, 80),
        phoneDisplay: cleanOptStr(c.phoneDisplay, 30),
        phoneNormalized: cleanOptStr(c.phoneNormalized, 30),
        address: cleanOptStr(c.address, 300),
        city: cleanOptStr(c.city, 80),
        updatedAt: cleanOptStr(c.updatedAt, 40) ?? nowIso,
      }),
    });
  }

  // Orders
  for (const o of snapshot.orders) {
    ops.push({
      ref: doc(firestoreDb, 'orders', makeDocId('ord', o.id)),
      data: stripUndefined({
        id: Math.max(1, Math.round(o.id)),
        orderNumber: cleanStr(o.orderNumber, 40),
        customerName: cleanStr(o.customerName, 80),
        customerEmail: cleanOptStr(o.customerEmail, 160),
        phone: cleanOptStr(o.phone, 30),
        address: cleanOptStr(o.address, 300),
        city: cleanOptStr(o.city, 80),
        note: cleanOptStr(o.note, 400),
        subtotal: cleanOptInt(o.subtotal, 0, 100_000_000) ?? 0,
        discount: cleanOptInt(o.discount, 0, 100_000_000) ?? 0,
        couponCode: cleanOptStr(o.couponCode, 40),
        couponDiscount: cleanOptInt(o.couponDiscount, 0, 100_000_000) ?? 0,
        courierName: cleanOptStr(o.courierName, 60),
        trackingNumber: cleanOptStr(o.trackingNumber, 80),
        total: cleanOptInt(o.total, 0, 100_000_000) ?? 0,
        status: ['New', 'Confirmed', 'Packed', 'Out for Delivery', 'Delivered', 'Cancelled'].includes(o.status)
          ? o.status
          : 'New',
        items: Array.isArray(o.items) ? o.items.slice(0, 50) : [],
        createdAt: cleanOptStr(o.createdAt, 40) ?? nowIso,
        updatedAt: cleanOptStr(o.updatedAt, 40) ?? nowIso,
      }),
    });
  }

  // Demands
  for (const d of snapshot.demands) {
    ops.push({
      ref: doc(firestoreDb, 'demands', makeDocId('dem', d.id)),
      data: stripUndefined({
        itemName: cleanStr(d.itemName, 140),
        category: cleanOptStr(d.category, 80),
        budgetPkr: cleanOptInt(d.budgetPkr, 1, 10_000_000),
        details: cleanOptStr(d.details, 600),
        customerName: cleanStr(d.customerName, 80),
        phone: cleanOptStr(d.phone, 30),
        status: ['New', 'Sourcing', 'Added', 'Closed'].includes(d.status) ? d.status : 'New',
        createdAt: cleanOptStr(d.createdAt, 40) ?? nowIso,
      }),
    });
  }

  // Feedback
  for (const f of snapshot.feedback) {
    ops.push({
      ref: doc(firestoreDb, 'feedback', makeDocId('fb', f.id)),
      data: stripUndefined({
        customerName: cleanStr(f.customerName, 80),
        city: cleanOptStr(f.city, 60),
        rating: Math.min(5, Math.max(1, Math.round(f.rating))),
        message: cleanStr(f.message, 600),
        orderNumber: cleanOptStr(f.orderNumber, 30),
        isApproved: Boolean(f.isApproved),
        createdAt: cleanOptStr(f.createdAt, 40) ?? nowIso,
      }),
    });
  }

  // Coupons
  for (const c of snapshot.coupons) {
    ops.push({
      ref: doc(firestoreDb, 'coupons', makeDocId('cpn', c.id)),
      data: stripUndefined({
        id: Math.max(1, Math.round(c.id)),
        code: cleanStr(c.code, 40).toUpperCase(),
        discountType: c.discountType === 'percent' ? 'percent' : 'fixed',
        discountValue: Math.max(1, Math.round(c.discountValue)),
        minOrderPkr: cleanOptInt(c.minOrderPkr, 0, 10_000_000) ?? 0,
        maxUses: cleanOptInt(c.maxUses, 1, 1_000_000),
        usedCount: cleanOptInt(c.usedCount, 0, 1_000_000) ?? 0,
        expiresAt: cleanOptStr(c.expiresAt, 40),
        isActive: Boolean(c.isActive),
        updatedAt: nowIso,
      }),
    });
  }

  // Commit in chunks of 400 writes (well under Firestore 500 batch limit)
  try {
    for (let i = 0; i < ops.length; i += 400) {
      const batch = writeBatch(firestoreDb);
      for (const op of ops.slice(i, i + 400)) {
        batch.set(op.ref, op.data);
      }
      await batch.commit();
    }
    return { syncedCount: ops.length };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'cloud_sync_batch');
  }
}

export async function pullFullStoreFromCloud(): Promise<CloudSnapshotPayload> {
  try {
    const [
      settingsSnap,
      catSnap,
      prodSnap,
      metaSnap,
      supSnap,
      custSnap,
      ordSnap,
      demSnap,
      fbSnap,
      cpnSnap,
    ] = await Promise.all([
      getDoc(doc(firestoreDb, 'store_settings', 'default')),
      getDocs(query(collection(firestoreDb, 'categories'), limit(50))),
      getDocs(query(collection(firestoreDb, 'products'), limit(300))),
      getDocs(query(collection(firestoreDb, 'admin_product_meta'), limit(300))),
      getDocs(query(collection(firestoreDb, 'suppliers'), limit(200))),
      getDocs(query(collection(firestoreDb, 'customers'), limit(500))),
      getDocs(query(collection(firestoreDb, 'orders'), limit(500))),
      getDocs(query(collection(firestoreDb, 'demands'), limit(300))),
      getDocs(query(collection(firestoreDb, 'feedback'), limit(300))),
      getDocs(query(collection(firestoreDb, 'coupons'), limit(100))),
    ]);

    const metaById = new Map<number, { supplierId: number | null; costPrice: number | null }>();
    for (const d of metaSnap.docs) {
      const data = d.data();
      metaById.set(Number(data.productId), {
        supplierId: typeof data.supplierId === 'number' ? data.supplierId : null,
        costPrice: typeof data.costPrice === 'number' ? data.costPrice : null,
      });
    }

    const sData = settingsSnap.exists() ? settingsSnap.data() : {};
    const settings: StoreSettings = {
      storeName: String(sData.storeName || 'Tafnoor Corner'),
      tagline: String(sData.tagline || 'Ghar ki har zaroorat, ek jagah'),
      logoUrl: String(sData.logoUrl || ''),
      whatsappDisplay: String(sData.whatsappDisplay || '03099709880'),
      whatsappLink: String(sData.whatsappLink || '923099709880'),
      deliveryText: String(sData.deliveryText || 'Free Cash on Delivery across Pakistan'),
      city: String(sData.city || 'Gujrat, Punjab, Pakistan'),
      lowStockThreshold: Number(sData.lowStockThreshold ?? 5),
      themeTemplate:
        sData.themeTemplate === 'obsidian_gold' || sData.themeTemplate === 'emerald_ivory'
          ? sData.themeTemplate
          : 'royal_atelier',
    };

    const categories = catSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: Number(data.id),
        name: String(data.name || ''),
        slug: String(data.slug || ''),
        imageUrl: String(data.imageUrl || ''),
        sortOrder: Number(data.sortOrder ?? 0),
        createdAt: String(data.createdAt || new Date().toISOString()),
      };
    });

    const products = prodSnap.docs.map((d) => {
      const data = d.data();
      const id = Number(data.id);
      const meta = metaById.get(id);
      return {
        id,
        title: String(data.title || ''),
        slug: String(data.slug || ''),
        description: String(data.description || ''),
        categoryId: Number(data.categoryId) || 1,
        categoryName: String(data.categoryName || 'Home Items'),
        categorySlug: String(data.categorySlug || 'home-items'),
        supplierId: meta?.supplierId ?? null,
        price: Number(data.price) || 1,
        discountPrice: typeof data.discountPrice === 'number' ? data.discountPrice : null,
        costPrice: meta?.costPrice ?? null,
        stock: Number(data.stock) || 0,
        images: Array.isArray(data.images) ? data.images.map(String) : [],
        videoUrl: String(data.videoUrl || ''),
        isSeasonalPick: Boolean(data.isSeasonalPick),
        limitedOfferEnabled: Boolean(data.limitedOfferEnabled),
        offerStart: data.offerStart ? String(data.offerStart) : null,
        offerEnd: data.offerEnd ? String(data.offerEnd) : null,
        isActive: Boolean(data.isActive),
        createdAt: String(data.createdAt || new Date().toISOString()),
        updatedAt: String(data.updatedAt || new Date().toISOString()),
      };
    });

    const suppliers = supSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: Number(data.id),
        name: String(data.name || ''),
        phone: String(data.phone || ''),
        address: String(data.address || ''),
        itemsSupplied: String(data.itemsSupplied || ''),
        balanceOwed: Number(data.balanceOwed) || 0,
        createdAt: String(data.createdAt || data.updatedAt || new Date().toISOString()),
        updatedAt: String(data.updatedAt || new Date().toISOString()),
      };
    });

    const customers = custSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: Number(data.id),
        name: String(data.name || ''),
        phoneDisplay: String(data.phoneDisplay || ''),
        phoneNormalized: String(data.phoneNormalized || ''),
        address: String(data.address || ''),
        city: String(data.city || ''),
        createdAt: String(data.createdAt || data.updatedAt || new Date().toISOString()),
        updatedAt: String(data.updatedAt || new Date().toISOString()),
      };
    });

    const orders = ordSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: Number(data.id),
        orderNumber: String(data.orderNumber || ''),
        customerName: String(data.customerName || ''),
        customerEmail: String(data.customerEmail || ''),
        phone: String(data.phone || ''),
        address: String(data.address || ''),
        city: String(data.city || ''),
        note: String(data.note || ''),
        subtotal: Number(data.subtotal) || 0,
        discount: Number(data.discount) || 0,
        couponCode: String(data.couponCode || ''),
        couponDiscount: Number(data.couponDiscount) || 0,
        courierName: String(data.courierName || ''),
        trackingNumber: String(data.trackingNumber || ''),
        total: Number(data.total) || 0,
        status: String(data.status || 'New'),
        items: Array.isArray(data.items) ? data.items : [],
        createdAt: String(data.createdAt || new Date().toISOString()),
        updatedAt: String(data.updatedAt || new Date().toISOString()),
      };
    });

    const demands = demSnap.docs.map((d, idx) => {
      const data = d.data();
      return {
        id: Number(d.id.replace(/\D/g, '').slice(-9)) || idx + 1,
        itemName: String(data.itemName || ''),
        category: String(data.category || 'General'),
        budgetPkr: typeof data.budgetPkr === 'number' ? data.budgetPkr : null,
        details: String(data.details || ''),
        customerName: String(data.customerName || ''),
        phone: String(data.phone || ''),
        status: String(data.status || 'New'),
        createdAt: String(data.createdAt || new Date().toISOString()),
      };
    });

    const feedback = fbSnap.docs.map((d, idx) => {
      const data = d.data();
      return {
        id: Number(d.id.replace(/\D/g, '').slice(-9)) || idx + 1,
        customerName: String(data.customerName || ''),
        city: String(data.city || ''),
        rating: Number(data.rating) || 5,
        message: String(data.message || ''),
        orderNumber: String(data.orderNumber || ''),
        isApproved: Boolean(data.isApproved),
        createdAt: String(data.createdAt || new Date().toISOString()),
      };
    });

    const coupons: CouponRecord[] = cpnSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: Number(data.id),
        code: String(data.code || ''),
        discountType: data.discountType === 'percent' ? 'percent' : 'fixed',
        discountValue: Number(data.discountValue) || 1,
        minOrderPkr: Number(data.minOrderPkr) || 0,
        maxUses: typeof data.maxUses === 'number' ? data.maxUses : null,
        usedCount: Number(data.usedCount) || 0,
        expiresAt: data.expiresAt ? String(data.expiresAt) : null,
        isActive: Boolean(data.isActive),
        createdAt: String(data.createdAt || data.updatedAt || new Date().toISOString()),
      };
    });

    return {
      settings,
      categories,
      products,
      suppliers,
      customers,
      orders,
      demands,
      feedback,
      coupons,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'cloud_restore_pull');
  }
}
