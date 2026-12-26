import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export interface DbSettings {
  id: number;
  store_name: string;
  tagline: string;
  logo_url: string;
  whatsapp_display: string;
  whatsapp_link: string;
  delivery_text: string;
  city: string;
  low_stock_threshold: number;
  theme_template?: string;
  updated_at: string;
}

export interface DbCategory {
  id: number;
  name: string;
  slug: string;
  image_url: string;
  sort_order: number;
  created_at: string;
}

export interface DbProduct {
  id: number;
  title: string;
  slug: string;
  description: string;
  category_id: number;
  supplier_id: number | null;
  price: number;
  discount_price: number | null;
  cost_price: number | null;
  stock: number;
  images_json: string;
  video_url: string;
  is_seasonal_pick: number;
  limited_offer_enabled: number;
  offer_start: string | null;
  offer_end: string | null;
  is_active: number;
  source_platform?: string;
  source_sku?: string;
  source_url?: string;
  created_at: string;
  updated_at: string;
}

export interface DbSupplier {
  id: number;
  name: string;
  phone: string;
  address: string;
  items_supplied: string;
  balance_owed: number;
  created_at: string;
  updated_at: string;
}

export interface DbOrder {
  id: number;
  order_number: string;
  idempotency_key: string;
  fingerprint: string;
  customer_id: number;
  customer_name: string;
  customer_email?: string;
  phone: string;
  address: string;
  city: string;
  note: string;
  subtotal: number;
  discount: number;
  coupon_code?: string;
  coupon_discount?: number;
  courier_name?: string;
  tracking_number?: string;
  delivery_fee: number;
  total: number;
  status: string;
  stock_deducted: number;
  created_at: string;
  updated_at: string;
}

export interface DbCoupon {
  id: number;
  code: string;
  discount_type: 'fixed' | 'percent';
  discount_value: number;
  min_order_pkr: number;
  max_uses: number | null;
  used_count: number;
  expires_at: string | null;
  is_active: number;
  created_at: string;
  updated_at: string;
}

export interface DbOrderItem {
  id: number;
  order_id: number;
  product_id: number | null;
  product_title: string;
  product_image: string;
  original_price: number;
  unit_price: number;
  cost_price: number | null;
  quantity: number;
  line_total: number;
}

export interface DbDemand {
  id: number;
  item_name: string;
  category: string;
  budget_pkr: number | null;
  details: string;
  customer_name: string;
  phone: string;
  status: string;
  created_at: string;
}

export interface DbFeedback {
  id: number;
  customer_name: string;
  city: string;
  rating: number;
  message: string;
  order_number: string;
  is_approved: number;
  created_at: string;
}

const DB_PATH = process.env.DATABASE_PATH
  ? path.resolve(process.env.DATABASE_PATH)
  : path.resolve(process.cwd(), 'data', 'tafnoor.db');

export const UPLOADS_DIR = path.resolve(path.dirname(DB_PATH), 'uploads');

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;
`);

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_credentials (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      email TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_sessions (
      token_hash TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS store_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      store_name TEXT NOT NULL,
      tagline TEXT NOT NULL,
      logo_url TEXT NOT NULL DEFAULT '',
      whatsapp_display TEXT NOT NULL,
      whatsapp_link TEXT NOT NULL,
      delivery_text TEXT NOT NULL,
      city TEXT NOT NULL,
      low_stock_threshold INTEGER NOT NULL DEFAULT 5,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      image_url TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      items_supplied TEXT NOT NULL DEFAULT '',
      balance_owed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      category_id INTEGER NOT NULL,
      supplier_id INTEGER NULL,
      price INTEGER NOT NULL CHECK (price > 0),
      discount_price INTEGER NULL CHECK (discount_price IS NULL OR (discount_price > 0 AND discount_price < price)),
      cost_price INTEGER NULL CHECK (cost_price IS NULL OR cost_price >= 0),
      stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
      images_json TEXT NOT NULL DEFAULT '[]',
      video_url TEXT NOT NULL DEFAULT '',
      is_seasonal_pick INTEGER NOT NULL DEFAULT 0,
      limited_offer_enabled INTEGER NOT NULL DEFAULT 0,
      offer_start TEXT NULL,
      offer_end TEXT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT,
      FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phone_normalized TEXT NOT NULL UNIQUE,
      phone_display TEXT NOT NULL,
      name TEXT NOT NULL,
      address TEXT NOT NULL,
      city TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      idempotency_key TEXT NOT NULL UNIQUE,
      fingerprint TEXT NOT NULL,
      customer_id INTEGER NOT NULL,
      customer_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      address TEXT NOT NULL,
      city TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      subtotal INTEGER NOT NULL CHECK (subtotal >= 0),
      discount INTEGER NOT NULL DEFAULT 0 CHECK (discount >= 0),
      delivery_fee INTEGER NOT NULL DEFAULT 0 CHECK (delivery_fee = 0),
      total INTEGER NOT NULL CHECK (total >= 0),
      status TEXT NOT NULL DEFAULT 'New' CHECK (status IN ('New', 'Confirmed', 'Packed', 'Out for Delivery', 'Delivered', 'Cancelled')),
      stock_deducted INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      product_id INTEGER NULL,
      product_title TEXT NOT NULL,
      product_image TEXT NOT NULL DEFAULT '',
      original_price INTEGER NOT NULL,
      unit_price INTEGER NOT NULL,
      cost_price INTEGER NULL,
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      line_total INTEGER NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS order_sequence (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      next_num INTEGER NOT NULL DEFAULT 1001
    );

    CREATE TABLE IF NOT EXISTS customer_demands (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'General',
      budget_pkr INTEGER NULL,
      details TEXT NOT NULL DEFAULT '',
      customer_name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'New' CHECK (status IN ('New', 'Sourcing', 'Added', 'Closed')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customer_feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_name TEXT NOT NULL,
      city TEXT NOT NULL DEFAULT '',
      rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
      message TEXT NOT NULL,
      order_number TEXT NOT NULL DEFAULT '',
      is_approved INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customer_sessions (
      token_hash TEXT PRIMARY KEY,
      customer_id INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS coupons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      discount_type TEXT NOT NULL CHECK (discount_type IN ('fixed', 'percent')),
      discount_value INTEGER NOT NULL CHECK (discount_value > 0),
      min_order_pkr INTEGER NOT NULL DEFAULT 0 CHECK (min_order_pkr >= 0),
      max_uses INTEGER NULL CHECK (max_uses IS NULL OR max_uses > 0),
      used_count INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0),
      expires_at TEXT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
    CREATE INDEX IF NOT EXISTS idx_products_active ON products(is_active);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
    CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at);
    CREATE INDEX IF NOT EXISTS idx_orders_fingerprint ON orders(fingerprint);
    CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
    CREATE INDEX IF NOT EXISTS idx_demands_status ON customer_demands(status);
    CREATE INDEX IF NOT EXISTS idx_feedback_approved ON customer_feedback(is_approved);
    CREATE INDEX IF NOT EXISTS idx_customer_sessions_exp ON customer_sessions(expires_at);
    CREATE INDEX IF NOT EXISTS idx_coupons_code ON coupons(code);
  `);

  // Safe migrations for existing databases created before cost_price was added
  const productCols = db.prepare(`PRAGMA table_info(products)`).all() as Array<{ name: string }>;
  if (!productCols.some((c) => c.name === 'cost_price')) {
    db.exec(`ALTER TABLE products ADD COLUMN cost_price INTEGER NULL`);
  }
  if (!productCols.some((c) => c.name === 'video_url')) {
    db.exec(`ALTER TABLE products ADD COLUMN video_url TEXT NOT NULL DEFAULT ''`);
  }
  if (!productCols.some((c) => c.name === 'source_platform')) {
    db.exec(`ALTER TABLE products ADD COLUMN source_platform TEXT NOT NULL DEFAULT ''`);
  }
  if (!productCols.some((c) => c.name === 'source_sku')) {
    db.exec(`ALTER TABLE products ADD COLUMN source_sku TEXT NOT NULL DEFAULT ''`);
  }
  if (!productCols.some((c) => c.name === 'source_url')) {
    db.exec(`ALTER TABLE products ADD COLUMN source_url TEXT NOT NULL DEFAULT ''`);
  }
  const orderItemCols = db.prepare(`PRAGMA table_info(order_items)`).all() as Array<{ name: string }>;
  if (!orderItemCols.some((c) => c.name === 'cost_price')) {
    db.exec(`ALTER TABLE order_items ADD COLUMN cost_price INTEGER NULL`);
  }
  const orderCols = db.prepare(`PRAGMA table_info(orders)`).all() as Array<{ name: string }>;
  if (!orderCols.some((c) => c.name === 'coupon_code')) {
    db.exec(`ALTER TABLE orders ADD COLUMN coupon_code TEXT NOT NULL DEFAULT ''`);
  }
  if (!orderCols.some((c) => c.name === 'coupon_discount')) {
    db.exec(`ALTER TABLE orders ADD COLUMN coupon_discount INTEGER NOT NULL DEFAULT 0`);
  }
  if (!orderCols.some((c) => c.name === 'courier_name')) {
    db.exec(`ALTER TABLE orders ADD COLUMN courier_name TEXT NOT NULL DEFAULT ''`);
  }
  if (!orderCols.some((c) => c.name === 'tracking_number')) {
    db.exec(`ALTER TABLE orders ADD COLUMN tracking_number TEXT NOT NULL DEFAULT ''`);
  }
  if (!orderCols.some((c) => c.name === 'customer_email')) {
    db.exec(`ALTER TABLE orders ADD COLUMN customer_email TEXT NOT NULL DEFAULT ''`);
  }

  const settingsCols = db.prepare(`PRAGMA table_info(store_settings)`).all() as Array<{ name: string }>;
  if (!settingsCols.some((c) => c.name === 'theme_template')) {
    db.exec(`ALTER TABLE store_settings ADD COLUMN theme_template TEXT NOT NULL DEFAULT 'royal_atelier'`);
  }

  const customerCols = db.prepare(`PRAGMA table_info(customers)`).all() as Array<{ name: string }>;
  if (!customerCols.some((c) => c.name === 'email')) {
    db.exec(`ALTER TABLE customers ADD COLUMN email TEXT NOT NULL DEFAULT ''`);
  }

  const now = new Date().toISOString();

  // Seed sequence counter (starts at 1001)
  db.prepare(`INSERT OR IGNORE INTO order_sequence (id, next_num) VALUES (1, 1001)`).run();

  // Seed default store settings (no fake products, orders, reviews, customers, or suppliers!)
  db.prepare(`
    INSERT OR IGNORE INTO store_settings
      (id, store_name, tagline, logo_url, whatsapp_display, whatsapp_link, delivery_text, city, low_stock_threshold, theme_template, updated_at)
    VALUES
      (1, 'Tafnoor Corner', 'Ghar ki har zaroorat, ek jagah', '', '03099709880', '923099709880', 'Free Cash on Delivery across Pakistan', 'Gujrat, Punjab, Pakistan', 5, 'royal_atelier', ?)
  `).run(now);

  // Idempotently ensure the 10 flagship departments exist (never overwrites owner edits)
  const ensureCat = db.prepare(`
    INSERT OR IGNORE INTO categories (name, slug, image_url, sort_order, created_at)
    VALUES (?, ?, ?, ?, ?)
  `);
  ensureCat.run('Home Items', 'home-items', '/src/assets/images/category_home_items_1797931064268.jpg', 1, now);
  ensureCat.run('Daily Use', 'daily-use', '/src/assets/images/category_daily_use_1797931064106.jpg', 2, now);
  ensureCat.run('Problem Solvers', 'problem-solvers', '/src/assets/images/category_problem_solvers_1797931064920.jpg', 3, now);
  ensureCat.run('Seasonal', 'seasonal', '/src/assets/images/category_seasonal_1797931065739.jpg', 4, now);
  ensureCat.run('Electronics & Gadgets', 'electronics-gadgets', '/src/assets/images/cat_electronics_gadgets_1798272213546.jpg', 5, now);
  ensureCat.run('Accessories', 'accessories', '/src/assets/images/cat_accessories_1798272214530.jpg', 6, now);
  ensureCat.run('Kitchen & Dining', 'kitchen-dining', '/src/assets/images/cat_kitchen_dining_1798272217216.jpg', 7, now);
  ensureCat.run('Personal Care & Beauty', 'personal-care', '/src/assets/images/cat_personal_care_1798272216402.jpg', 8, now);
  ensureCat.run('Home Usage', 'home-usage', '/src/assets/images/cat_home_usage_1798272215885.jpg', 9, now);
  ensureCat.run('Gift Sets & Combos', 'gift-sets', '/src/assets/images/cat_gift_sets_1798272218195.jpg', 10, now);
}

export function runInTransaction<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback failure if connection closed
    }
    throw err;
  }
}
