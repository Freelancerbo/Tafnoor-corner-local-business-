import net from 'node:net';
import { db } from './db.ts';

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

export interface FetchedProductPage {
  platform: DropshippingPlatform;
  sourceUrl: string;
  title: string;
  description: string;
  price: number | null;
  currency: 'PKR' | 'AED' | 'SAR' | 'USD';
  sku: string;
  images: string[];
  textSnippet: string;
}

const DEFAULT_HHC_BASE = 'https://api.hhcdropshipping.com/api/dropshipper/open';
const DEFAULT_USER_AGENT = 'TafnoorCorner-Integration/1.0';
const MAX_FETCH_BYTES = 1.5 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 12000;
const MAX_REDIRECTS = 4;

const ALLOWED_PRODUCT_HOSTS: ReadonlyArray<{ suffix: string; platform: DropshippingPlatform }> = [
  { suffix: 'hhcdropshipping.com', platform: 'hhc' },
  { suffix: 'arabiadropshipping.com', platform: 'arabia' },
  { suffix: 'arabiadropship.com', platform: 'arabia' },
];

export function isPrivateOrLoopbackHost(rawHostname: string): boolean {
  const host = rawHostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    return true;
  }

  const ipVersion = net.isIP(host);
  if (ipVersion === 4) {
    const parts = host.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }

  if (ipVersion === 6) {
    if (host === '::' || host === '::1') return true;
    if (
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe8') ||
      host.startsWith('fe9') ||
      host.startsWith('fea') ||
      host.startsWith('feb') ||
      host.startsWith('::ffff:127.') ||
      host.startsWith('::ffff:10.') ||
      host.startsWith('::ffff:192.168.') ||
      host.startsWith('::ffff:169.254.')
    ) {
      return true;
    }
    return false;
  }

  return false;
}

export function matchAllowedDropshippingHost(hostname: string): DropshippingPlatform | null {
  const lower = hostname.trim().toLowerCase();
  if (isPrivateOrLoopbackHost(lower)) return null;
  for (const entry of ALLOWED_PRODUCT_HOSTS) {
    if (lower === entry.suffix || lower.endsWith(`.${entry.suffix}`)) {
      return entry.platform;
    }
  }
  return null;
}

export function isSafeExternalUrl(
  rawUrl: string,
  options?: { requireHttps?: boolean; allowlistOnly?: boolean }
): URL | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }
  if (options?.requireHttps) {
    if (parsed.protocol !== 'https:') return null;
  } else if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }
  if (parsed.username || parsed.password) return null;
  if (isPrivateOrLoopbackHost(parsed.hostname)) return null;
  if (options?.allowlistOnly && !matchAllowedDropshippingHost(parsed.hostname)) {
    return null;
  }
  return parsed;
}

export function sanitizeRemoteImageUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = isSafeExternalUrl(trimmed);
  if (!parsed) return null;
  return parsed.toString().slice(0, 500);
}

function normalizeCurrency(raw: unknown, fallback: 'PKR' | 'AED' | 'SAR' | 'USD'): 'PKR' | 'AED' | 'SAR' | 'USD' {
  const s = String(raw || '').trim().toUpperCase();
  if (s === 'AED' || s.includes('DIRHAM') || s.includes('DH')) return 'AED';
  if (s === 'SAR' || s.includes('RIYAL')) return 'SAR';
  if (s === 'USD' || s === '$') return 'USD';
  if (s === 'PKR' || s === 'RS' || s === 'RS.' || s.includes('RUPEE')) return 'PKR';
  return fallback;
}

function parsePriceNumber(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
    return Math.round(val * 100) / 100;
  }
  if (typeof val === 'string') {
    const cleaned = val.replace(/,/g, '').match(/(\d+(?:\.\d{1,2})?)/);
    if (cleaned) {
      const n = Number(cleaned[1]);
      if (Number.isFinite(n) && n > 0) return Math.round(n * 100) / 100;
    }
  }
  return null;
}

function parseStockNumber(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
    return Math.floor(val);
  }
  if (typeof val === 'string') {
    const n = Number(val.replace(/[^\d]/g, ''));
    if (Number.isFinite(n) && n >= 0) return Math.floor(n);
  }
  return null;
}

function stripHtmlTags(raw: string): string {
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function readHhcBaseUrl(): string {
  const envBase = process.env.HHC_API_BASE_URL?.trim();
  if (envBase) {
    const valid = isSafeExternalUrl(envBase, { requireHttps: true });
    if (valid) return valid.toString().replace(/\/+$/, '');
  }
  return DEFAULT_HHC_BASE;
}

function readArabiaBaseUrl(): string {
  const envBase = process.env.ARABIA_API_BASE_URL?.trim();
  if (!envBase) return '';
  const valid = isSafeExternalUrl(envBase, { requireHttps: true });
  return valid ? valid.toString().replace(/\/+$/, '') : '';
}

export function getDropshippingStatus(): DropshippingStatus {
  const hhcKey = Boolean(process.env.HHC_API_KEY?.trim());
  const hhcBase = readHhcBaseUrl();
  const arabiaKey = Boolean(process.env.ARABIA_API_KEY?.trim());
  const arabiaBase = readArabiaBaseUrl();
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());

  return {
    hhc: {
      platform: 'hhc',
      name: 'HHC Dropshipping',
      configured: hhcKey,
      apiBaseUrl: hhcBase,
      currency: 'PKR',
      supportsOpenCatalogApi: true,
      note: hhcKey
        ? 'Live HHC Open API key detected. You can search & import products directly.'
        : 'Add HHC_API_KEY in Settings > Secrets for live catalog sync — or use Product Link / Paste Text mode right now.',
    },
    arabia: {
      platform: 'arabia',
      name: 'Dropshipping Arabia',
      configured: Boolean(arabiaKey && arabiaBase),
      apiBaseUrl: arabiaBase,
      currency: 'AED / SAR',
      supportsOpenCatalogApi: Boolean(arabiaBase),
      note:
        arabiaKey && arabiaBase
          ? 'Live Dropshipping Arabia endpoint detected. Prices auto-convert to PKR.'
          : 'Dropshipping Arabia issues private vendor API endpoints. Add ARABIA_API_KEY & ARABIA_API_BASE_URL in Settings > Secrets when approved — or paste a product link / text right now.',
    },
    geminiConfigured,
  };
}

async function readResponseTextCapped(res: Response, maxBytes = MAX_FETCH_BYTES): Promise<string> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      const overflow = maxBytes - (total - value.byteLength);
      if (overflow > 0) chunks.push(value.subarray(0, overflow));
      break;
    }
    chunks.push(value);
  }

  const combined = new Uint8Array(chunks.reduce((acc, c) => acc + c.byteLength, 0));
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(combined);
}

function normalizeCatalogArray(
  payload: unknown,
  platform: DropshippingPlatform,
  defaultCurrency: 'PKR' | 'AED' | 'SAR' | 'USD'
): { items: DropshippingCatalogItem[]; page: number; lastPage: number; total: number } {
  const root = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
  const dataObj =
    root.data && typeof root.data === 'object' && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : root;

  let rawList: unknown[] = [];
  if (Array.isArray(payload)) rawList = payload;
  else if (Array.isArray(dataObj.data)) rawList = dataObj.data;
  else if (Array.isArray(dataObj.products)) rawList = dataObj.products;
  else if (Array.isArray(dataObj.items)) rawList = dataObj.items;
  else if (Array.isArray(root.products)) rawList = root.products;
  else if (Array.isArray(root.data)) rawList = root.data;

  const items: DropshippingCatalogItem[] = [];
  for (const entry of rawList.slice(0, 60)) {
    if (!entry || typeof entry !== 'object') continue;
    const r = entry as Record<string, unknown>;
    const title = String(r.name || r.title || r.product_name || '').trim().slice(0, 180);
    if (!title) continue;

    const rawDesc = String(r.description || r.short_description || r.details || '').trim();
    const description = stripHtmlTags(rawDesc).slice(0, 1500);
    const sku = String(r.sku || r.product_code || r.code || r.id || '').trim().slice(0, 80);

    const priceCandidate =
      r.price ??
      r.wholesale_price ??
      r.dropship_price ??
      r.cost_price ??
      r.supplier_price ??
      r.reseller_price ??
      r.sale_price;
    const costPrice = parsePriceNumber(priceCandidate);
    const currency = normalizeCurrency(r.currency || r.currency_code, defaultCurrency);

    const stock = parseStockNumber(r.stock ?? r.quantity ?? r.available_stock ?? r.qty);
    const category = String(
      (r.category && typeof r.category === 'object'
        ? (r.category as Record<string, unknown>).name
        : r.category) ||
        r.category_name ||
        ''
    )
      .trim()
      .slice(0, 80);

    const imgs: string[] = [];
    const addImg = (u: unknown) => {
      const clean = sanitizeRemoteImageUrl(u);
      if (clean && !imgs.includes(clean)) imgs.push(clean);
    };
    addImg(r.thumbnail);
    addImg(r.image);
    addImg(r.image_url);
    addImg(r.featured_image);
    if (Array.isArray(r.images)) {
      for (const im of r.images) {
        if (typeof im === 'string') addImg(im);
        else if (im && typeof im === 'object') {
          const io = im as Record<string, unknown>;
          addImg(io.url || io.src || io.image_url || io.image || io.path);
        }
      }
    }

    const rawUrl = String(r.url || r.product_url || r.link || r.permalink || '').trim();
    const safeUrl = isSafeExternalUrl(rawUrl, { allowlistOnly: true })?.toString() || '';

    items.push({
      platform,
      sku,
      title,
      description,
      costPrice,
      currency,
      stock,
      category,
      images: imgs.slice(0, 8),
      sourceUrl: safeUrl,
    });
  }

  const page = Number(dataObj.current_page ?? root.current_page ?? 1) || 1;
  const lastPage = Number(dataObj.last_page ?? root.last_page ?? page) || page;
  const total = Number(dataObj.total ?? root.total ?? items.length) || items.length;

  return { items, page, lastPage, total };
}

export async function fetchHhcCatalog(params: {
  page?: number;
  paginate?: number;
  search?: string;
}): Promise<{
  configured: boolean;
  items: DropshippingCatalogItem[];
  page: number;
  lastPage: number;
  total: number;
  error?: string;
}> {
  const apiKey = process.env.HHC_API_KEY?.trim();
  if (!apiKey) {
    return {
      configured: false,
      items: [],
      page: 1,
      lastPage: 1,
      total: 0,
      error:
        'HHC_API_KEY is not configured yet. Add it in AI Studio Settings > Secrets to browse HHC Dropshipping live.',
    };
  }

  const base = readHhcBaseUrl();
  const page = Math.max(1, Math.min(500, Math.floor(params.page || 1)));
  const paginate = Math.max(5, Math.min(50, Math.floor(params.paginate || 24)));
  const url = new URL(`${base}/products`);
  url.searchParams.set('page', String(page));
  url.searchParams.set('paginate', String(paginate));
  if (params.search?.trim()) {
    url.searchParams.set('search', params.search.trim().slice(0, 100));
  }

  const safeUrl = isSafeExternalUrl(url.toString(), { requireHttps: true });
  if (!safeUrl) {
    return {
      configured: true,
      items: [],
      page: 1,
      lastPage: 1,
      total: 0,
      error: 'Configured HHC_API_BASE_URL is invalid or blocked.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(safeUrl.toString(), {
      method: 'GET',
      headers: {
        'app-key': apiKey,
        'User-Agent': DEFAULT_USER_AGENT,
        Accept: 'application/json',
      },
      redirect: 'error',
      signal: controller.signal,
    });

    if (res.status === 401 || res.status === 403) {
      return {
        configured: true,
        items: [],
        page: 1,
        lastPage: 1,
        total: 0,
        error: 'HHC Dropshipping rejected the API key (401/403). Please verify HHC_API_KEY in Settings > Secrets.',
      };
    }
    if (res.status === 429) {
      return {
        configured: true,
        items: [],
        page: 1,
        lastPage: 1,
        total: 0,
        error: 'HHC API rate limit reached (429). Please wait a few seconds and try again.',
      };
    }
    if (!res.ok) {
      return {
        configured: true,
        items: [],
        page: 1,
        lastPage: 1,
        total: 0,
        error: `HHC Dropshipping API returned HTTP ${res.status}.`,
      };
    }

    const bodyText = await readResponseTextCapped(res);
    const json = JSON.parse(bodyText);
    const normalized = normalizeCatalogArray(json, 'hhc', 'PKR');

    // Optional client-side filter in case API ignores ?search=
    const q = params.search?.trim().toLowerCase() || '';
    const filtered =
      q && normalized.items.length > 0
        ? normalized.items.filter(
            (it) =>
              it.title.toLowerCase().includes(q) ||
              it.description.toLowerCase().includes(q) ||
              it.category.toLowerCase().includes(q) ||
              it.sku.toLowerCase().includes(q)
          )
        : normalized.items;

    return {
      configured: true,
      items: filtered.length > 0 ? filtered : normalized.items,
      page: normalized.page,
      lastPage: normalized.lastPage,
      total: normalized.total,
    };
  } catch (err) {
    return {
      configured: true,
      items: [],
      page: 1,
      lastPage: 1,
      total: 0,
      error:
        err instanceof Error && err.name === 'AbortError'
          ? 'HHC Dropshipping API timed out. Please try again.'
          : 'Unable to reach HHC Dropshipping API right now.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchArabiaCatalog(params: {
  page?: number;
  paginate?: number;
  search?: string;
}): Promise<{
  configured: boolean;
  items: DropshippingCatalogItem[];
  page: number;
  lastPage: number;
  total: number;
  error?: string;
}> {
  const apiKey = process.env.ARABIA_API_KEY?.trim();
  const base = readArabiaBaseUrl();
  if (!apiKey || !base) {
    return {
      configured: false,
      items: [],
      page: 1,
      lastPage: 1,
      total: 0,
      error:
        'Dropshipping Arabia API credentials are not configured yet. Add ARABIA_API_KEY and ARABIA_API_BASE_URL in AI Studio Settings > Secrets — or use Product Link / Paste Text mode right now.',
    };
  }

  const page = Math.max(1, Math.min(500, Math.floor(params.page || 1)));
  const paginate = Math.max(5, Math.min(50, Math.floor(params.paginate || 24)));
  const target = base.endsWith('/products') ? base : `${base}/products`;
  const url = new URL(target);
  url.searchParams.set('page', String(page));
  url.searchParams.set('limit', String(paginate));
  if (params.search?.trim()) {
    url.searchParams.set('search', params.search.trim().slice(0, 100));
  }

  const safeUrl = isSafeExternalUrl(url.toString(), { requireHttps: true });
  if (!safeUrl) {
    return {
      configured: true,
      items: [],
      page: 1,
      lastPage: 1,
      total: 0,
      error: 'Configured ARABIA_API_BASE_URL must be a public HTTPS URL.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(safeUrl.toString(), {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'x-api-key': apiKey,
        'User-Agent': DEFAULT_USER_AGENT,
        Accept: 'application/json',
      },
      redirect: 'error',
      signal: controller.signal,
    });

    if (res.status === 401 || res.status === 403) {
      return {
        configured: true,
        items: [],
        page: 1,
        lastPage: 1,
        total: 0,
        error: 'Dropshipping Arabia rejected the API key (401/403). Please verify ARABIA_API_KEY in Settings > Secrets.',
      };
    }
    if (!res.ok) {
      return {
        configured: true,
        items: [],
        page: 1,
        lastPage: 1,
        total: 0,
        error: `Dropshipping Arabia API returned HTTP ${res.status}.`,
      };
    }

    const bodyText = await readResponseTextCapped(res);
    const json = JSON.parse(bodyText);
    const normalized = normalizeCatalogArray(json, 'arabia', 'AED');
    return {
      configured: true,
      ...normalized,
    };
  } catch (err) {
    return {
      configured: true,
      items: [],
      page: 1,
      lastPage: 1,
      total: 0,
      error:
        err instanceof Error && err.name === 'AbortError'
          ? 'Dropshipping Arabia API timed out. Please try again.'
          : 'Unable to reach Dropshipping Arabia API right now.',
    };
  } finally {
    clearTimeout(timer);
  }
}

function extractMetaContent(html: string, key: string): string {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern1 = new RegExp(
    `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["']`,
    'i'
  );
  const pattern2 = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["']`,
    'i'
  );
  const match = html.match(pattern1) || html.match(pattern2);
  return match ? stripHtmlTags(match[1]) : '';
}

function extractJsonLdProduct(html: string): Record<string, unknown> | null {
  const regex = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    const raw = match[1].trim();
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw);
      const candidates = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as Record<string, unknown>)['@graph'])
        ? ((parsed as Record<string, unknown>)['@graph'] as unknown[])
        : [parsed];
      for (const c of candidates) {
        if (!c || typeof c !== 'object') continue;
        const typeVal = String((c as Record<string, unknown>)['@type'] || '').toLowerCase();
        if (typeVal === 'product' || typeVal.includes('product')) {
          return c as Record<string, unknown>;
        }
      }
    } catch {
      // ignore invalid JSON-LD block
    }
  }
  return null;
}

export async function fetchDropshippingProductUrl(rawUrl: string): Promise<FetchedProductPage> {
  let currentUrl = isSafeExternalUrl(rawUrl, { requireHttps: false, allowlistOnly: true });
  if (!currentUrl) {
    const err = new Error(
      'Only product links from HHC Dropshipping (hhcdropshipping.com) or Dropshipping Arabia (arabiadropshipping.com / arabiadropship.com) are allowed.'
    ) as Error & { statusCode?: number };
    err.statusCode = 400;
    throw err;
  }

  let res: Response | null = null;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      res = await fetch(currentUrl.toString(), {
        method: 'GET',
        headers: {
          'User-Agent': DEFAULT_USER_AGENT,
          Accept: 'text/html,application/xhtml+xml;q=0.9',
        },
        redirect: 'manual',
        signal: controller.signal,
      });
    } catch (err) {
      const wrapped = new Error(
        err instanceof Error && err.name === 'AbortError'
          ? 'Product page took too long to load. Paste the product details below instead.'
          : 'Could not open that product link right now. Paste the product details below instead.'
      ) as Error & { statusCode?: number };
      wrapped.statusCode = 502;
      throw wrapped;
    } finally {
      clearTimeout(timer);
    }

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location || hop === MAX_REDIRECTS) {
        const err = new Error('Too many redirects from product link.') as Error & {
          statusCode?: number;
        };
        err.statusCode = 502;
        throw err;
      }
      const nextUrl = new URL(location, currentUrl.toString());
      const validated = isSafeExternalUrl(nextUrl.toString(), { allowlistOnly: true });
      if (!validated) {
        const err = new Error(
          'Product link redirected outside allowed dropshipping domains and was blocked.'
        ) as Error & { statusCode?: number };
        err.statusCode = 400;
        throw err;
      }
      currentUrl = validated;
      continue;
    }
    break;
  }

  if (!res || !res.ok) {
    const err = new Error(
      `Could not read product page (HTTP ${res?.status ?? 'error'}). The site may require login — paste the product text below instead.`
    ) as Error & { statusCode?: number };
    err.statusCode = 502;
    throw err;
  }

  const html = await readResponseTextCapped(res);
  const platform = matchAllowedDropshippingHost(currentUrl.hostname) || 'hhc';
  const defaultCurrency = platform === 'arabia' ? 'AED' : 'PKR';

  const jsonLd = extractJsonLdProduct(html);
  const titleTagMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = stripHtmlTags(
    String(
      jsonLd?.name ||
        extractMetaContent(html, 'og:title') ||
        extractMetaContent(html, 'twitter:title') ||
        (titleTagMatch ? titleTagMatch[1] : '')
    )
  ).slice(0, 180);

  const description = stripHtmlTags(
    String(
      jsonLd?.description ||
        extractMetaContent(html, 'og:description') ||
        extractMetaContent(html, 'description') ||
        ''
    )
  ).slice(0, 1500);

  const offers =
    jsonLd?.offers && typeof jsonLd.offers === 'object'
      ? Array.isArray(jsonLd.offers)
        ? (jsonLd.offers[0] as Record<string, unknown>)
        : (jsonLd.offers as Record<string, unknown>)
      : null;

  const metaPrice =
    extractMetaContent(html, 'product:price:amount') ||
    extractMetaContent(html, 'og:price:amount');
  const price = parsePriceNumber(offers?.price ?? metaPrice);

  const metaCurr =
    extractMetaContent(html, 'product:price:currency') ||
    extractMetaContent(html, 'og:price:currency');
  const currency = normalizeCurrency(offers?.priceCurrency || metaCurr, defaultCurrency);
  const sku = String(jsonLd?.sku || jsonLd?.productID || '').trim().slice(0, 80);

  const images: string[] = [];
  const pushImg = (raw: unknown) => {
    const clean = sanitizeRemoteImageUrl(raw);
    if (clean && !images.includes(clean)) images.push(clean);
  };
  if (Array.isArray(jsonLd?.image)) {
    for (const im of jsonLd.image) pushImg(im);
  } else {
    pushImg(jsonLd?.image);
  }
  pushImg(extractMetaContent(html, 'og:image'));
  pushImg(extractMetaContent(html, 'twitter:image'));

  const textSnippet = stripHtmlTags(html).slice(0, 2600);

  return {
    platform,
    sourceUrl: currentUrl.toString().slice(0, 500),
    title,
    description,
    price,
    currency,
    sku,
    images: images.slice(0, 8),
    textSnippet,
  };
}

export function ensureDropshippingSupplier(platform: DropshippingPlatform): number {
  const name = platform === 'hhc' ? 'HHC Dropshipping' : 'Dropshipping Arabia';
  const existing = db
    .prepare(`SELECT id FROM suppliers WHERE LOWER(name) = LOWER(?) LIMIT 1`)
    .get(name) as { id: number } | undefined;
  if (existing) return existing.id;

  const now = new Date().toISOString();
  const address =
    platform === 'hhc'
      ? 'https://hhcdropshipping.com (Pakistan Dropshipping Partner)'
      : 'https://arabiadropship.com (GCC / Arabia Dropshipping Partner)';
  const itemsSupplied =
    platform === 'hhc'
      ? 'HHC Dropshipping catalog products (PKR)'
      : 'Dropshipping Arabia catalog products (AED/SAR converted to PKR)';

  const info = db
    .prepare(`
      INSERT INTO suppliers (name, phone, address, items_supplied, balance_owed, created_at, updated_at)
      VALUES (?, '', ?, ?, 0, ?, ?)
    `)
    .run(name, address, itemsSupplied, now, now);

  return Number(info.lastInsertRowid);
}
