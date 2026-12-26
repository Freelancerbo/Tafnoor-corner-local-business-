export type StoreThemeTemplate = 'royal_atelier' | 'obsidian_gold' | 'emerald_ivory';

export interface StoreSettings {
  storeName: string;
  tagline: string;
  logoUrl: string;
  whatsappDisplay: string;
  whatsappLink: string;
  deliveryText: string;
  city: string;
  lowStockThreshold: number;
  themeTemplate?: StoreThemeTemplate;
}

export interface CustomerProfile {
  name: string;
  phone: string;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  imageUrl: string;
  sortOrder: number;
  productCount?: number;
}

export interface Product {
  id: number;
  title: string;
  slug: string;
  description: string;
  categoryId: number;
  categoryName: string;
  categorySlug: string;
  supplierId?: number | null;
  supplierName?: string | null;
  price: number;
  discountPrice: number | null;
  costPrice?: number | null;
  effectivePrice: number;
  hasDiscount: boolean;
  discountPercent: number;
  stock: number;
  images: string[];
  videoUrl?: string;
  isSeasonalPick: boolean;
  limitedOfferEnabled: boolean;
  isLimitedOfferActive: boolean;
  offerStart: string | null;
  offerEnd: string | null;
  isActive: boolean;
  sourcePlatform?: '' | 'hhc' | 'arabia';
  sourceSku?: string;
  sourceUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CartItem {
  productId: number;
  quantity: number;
}

export interface QuotedLineItem {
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
}

export interface CartQuote {
  items: QuotedLineItem[];
  subtotal: number;
  discount: number;
  couponCode?: string;
  couponDiscount?: number;
  couponError?: string | null;
  deliveryFee: number;
  total: number;
  hasIssues: boolean;
}

export type OrderStatus =
  | 'New'
  | 'Confirmed'
  | 'Packed'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled';

export interface OrderItem {
  id: number;
  productId: number | null;
  productTitle: string;
  productImage: string;
  originalPrice: number;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface OrderRecord {
  id: number;
  orderNumber: string;
  customerName: string;
  customerEmail?: string;
  phone: string;
  waNumber: string;
  address: string;
  city: string;
  note: string;
  subtotal: number;
  discount: number;
  couponCode?: string;
  couponDiscount?: number;
  courierName?: string;
  trackingNumber?: string;
  deliveryFee: number;
  total: number;
  status: OrderStatus;
  stockDeducted: boolean;
  items: OrderItem[];
  createdAt: string;
  updatedAt: string;
}

export interface CouponRecord {
  id: number;
  code: string;
  discountType: 'fixed' | 'percent';
  discountValue: number;
  minOrderPkr: number;
  maxUses: number | null;
  usedCount: number;
  expiresAt: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface CustomerRecord {
  id: number;
  name: string;
  phone: string;
  waNumber: string;
  address: string;
  city: string;
  orderCount: number;
  totalSpent: number;
  lastOrderAt: string | null;
}

export interface SupplierRecord {
  id: number;
  name: string;
  phone: string;
  address: string;
  itemsSupplied: string;
  balanceOwed: number;
  productCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminDashboard {
  todayOrders: number;
  todaySales: number;
  pendingOrders: number;
  totalProducts: number;
  totalCustomers: number;
  lowStockProducts: Product[];
  recentOrders: OrderRecord[];
  lowStockThreshold: number;
}

export interface AdminAuthStatus {
  setupRequired: boolean;
  email: string;
  usesEnvPassword: boolean;
  authenticated: boolean;
}

export type DemandStatus = 'New' | 'Sourcing' | 'Added' | 'Closed';

export interface CustomerDemand {
  id: number;
  itemName: string;
  category: string;
  budgetPkr: number | null;
  details: string;
  customerName: string;
  phone: string;
  waNumber: string;
  status: DemandStatus;
  createdAt: string;
}

export interface CustomerFeedback {
  id: number;
  customerName: string;
  city: string;
  rating: number;
  message: string;
  orderNumber?: string;
  isApproved?: boolean;
  createdAt: string;
}

export interface TrackedOrder {
  orderNumber: string;
  customerName: string;
  city: string;
  status: OrderStatus;
  subtotal: number;
  discount: number;
  couponCode?: string;
  couponDiscount?: number;
  courierName?: string;
  trackingNumber?: string;
  deliveryFee: number;
  total: number;
  createdAt: string;
  updatedAt: string;
  items: Array<{
    productTitle: string;
    productImage: string;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
  }>;
}

export interface AnalyticsData {
  range: '7d' | '30d' | '90d' | 'all';
  summary: {
    revenue: number;
    cogs: number;
    grossProfit: number;
    profitMarginPercent: number;
    costTrackedRevenue: number;
    missingCostItems: number;
    totalDiscounts: number;
    totalOrders: number;
    validOrders: number;
    cancelledOrders: number;
    deliveredOrders: number;
    averageOrderValue: number;
    cancellationRate: number;
    unitsSold: number;
    totalStockValue: number;
    supplierBalanceOwed: number;
    newDemandsCount: number;
    pendingFeedbackCount: number;
    approvedFeedbackCount: number;
    averageRating: number;
  };
  statusCounts: Record<OrderStatus, number>;
  dailySeries: Array<{
    date: string;
    label: string;
    revenue: number;
    profit: number;
    orders: number;
  }>;
  topProducts: Array<{
    productTitle: string;
    unitsSold: number;
    revenue: number;
    profit: number;
    hasCostData: boolean;
  }>;
  categoryBreakdown: Array<{
    categoryName: string;
    revenue: number;
    unitsSold: number;
  }>;
  topCities: Array<{
    city: string;
    orders: number;
    revenue: number;
  }>;
}

export interface AiProductDraft {
  title: string;
  description: string;
  categoryId: number;
  categoryName: string;
  costPrice: number | null;
  suggestedPrice: number;
  suggestedDiscountPrice: number | null;
  suggestedStock: number;
  isSeasonalPick: boolean;
  reasoning: string;
  images: string[];
  estimatedProfitPerUnit: number | null;
  marketingHooks?: string[];
}

export interface ProductVideoScene {
  label: string;
  headline: string;
  caption: string;
}

export interface ProductVideoScript {
  scenes: ProductVideoScene[];
  ctaLine: string;
}

export type DropshippingPlatform = 'hhc' | 'arabia';

export interface DropshippingPlatformStatus {
  platform: DropshippingPlatform;
  name: string;
  configured: boolean;
  apiBaseUrl: string;
  currency: string;
  supportsOpenCatalogApi: boolean;
  note: string;
}

export interface DropshippingStatus {
  hhc: DropshippingPlatformStatus;
  arabia: DropshippingPlatformStatus;
  geminiConfigured: boolean;
}

export interface DropshippingCatalogItem {
  platform: DropshippingPlatform;
  sku: string;
  title: string;
  description: string;
  costPrice: number | null;
  currency: 'PKR' | 'AED' | 'SAR' | 'USD';
  stock: number | null;
  category: string;
  images: string[];
  sourceUrl: string;
}

export interface DropshippingDraft extends AiProductDraft {
  sourcePlatform: DropshippingPlatform;
  sourceSku: string;
  sourceUrl: string;
  sourceCurrency: 'PKR' | 'AED' | 'SAR' | 'USD';
  sourceCost: number | null;
  supplierId: number | null;
}



