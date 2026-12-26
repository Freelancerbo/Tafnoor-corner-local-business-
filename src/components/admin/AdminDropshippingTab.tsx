import { useCallback, useEffect, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  ExternalLink,
  Globe,
  ImagePlus,
  Layers,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type {
  Category,
  DropshippingCatalogItem,
  DropshippingDraft,
  DropshippingPlatform,
  DropshippingStatus,
  Product,
  SupplierRecord,
} from '../../types';
import { formatPKR } from '../../lib/format';
import { SmartImage } from '../SmartImage';

interface AdminDropshippingTabProps {
  token: string;
  categories: Category[];
  suppliers: SupplierRecord[];
  products: Product[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
  onNavigateProducts: () => void;
}

type ImportMode = 'link' | 'text' | 'catalog';

interface EditableDropshipDraft extends DropshippingDraft {
  localId: string;
  costInput: string;
  priceInput: string;
  discountInput: string;
  stockInput: string;
  supplierInput: string;
  isActive: boolean;
  saving?: boolean;
  saved?: boolean;
  saveError?: string | null;
}

const MARGIN_OPTIONS = [25, 35, 45, 60];

export function AdminDropshippingTab({
  token,
  categories,
  suppliers,
  products,
  onRefresh,
  onToast,
  onNavigateProducts,
}: AdminDropshippingTabProps) {
  const [status, setStatus] = useState<DropshippingStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [linkingSuppliers, setLinkingSuppliers] = useState(false);

  const [mode, setMode] = useState<ImportMode>('link');
  const [platform, setPlatform] = useState<'both' | DropshippingPlatform>('both');

  // Owner command & inputs
  const [ownerCommand, setOwnerCommand] = useState('');
  const [productUrl, setProductUrl] = useState('');
  const [pastedText, setPastedText] = useState('');
  const [uploadedUrls, setUploadedUrls] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);

  // Live catalog search state
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogItems, setCatalogItems] = useState<DropshippingCatalogItem[]>([]);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());

  // Pricing & FX Studio
  const [pricingMode, setPricingMode] = useState<'fixed_pkr' | 'percent_margin'>('fixed_pkr');
  const [fixedMarkupPkr, setFixedMarkupPkr] = useState('550');
  const [targetMargin, setTargetMargin] = useState(35);
  const [includeComparePrice, setIncludeComparePrice] = useState(true);
  const [aedRate, setAedRate] = useState('76');
  const [sarRate, setSarRate] = useState('74');
  const [autoPublish, setAutoPublish] = useState(true);

  // AI run state
  const [runningAi, setRunningAi] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<EditableDropshipDraft[]>([]);
  const [savingAll, setSavingAll] = useState(false);

  const loadStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const res = await fetch('/api/admin/dropshipping/status', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setStatus((await res.json()) as DropshippingStatus);
      }
    } finally {
      setLoadingStatus(false);
    }
  }, [token]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  async function handleEnsureSuppliers() {
    setLinkingSuppliers(true);
    try {
      const res = await fetch('/api/admin/dropshipping/ensure-suppliers', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Could not link partner suppliers.');
      onToast('HHC Dropshipping & Dropshipping Arabia linked in Suppliers');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to link suppliers.');
    } finally {
      setLinkingSuppliers(false);
    }
  }

  async function handleUploadExtraPhotos(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    if (uploadedUrls.length + files.length > 8) {
      setError('You can attach up to 8 extra product photos.');
      e.target.value = '';
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const added: string[] = [];
      for (const file of files) {
        const fd = new FormData();
        fd.append('image', file);
        const res = await fetch('/api/admin/upload', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: fd,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Image upload failed.');
        added.push(data.url as string);
      }
      setUploadedUrls((prev) => [...prev, ...added]);
      onToast(`Uploaded ${added.length} photo${added.length === 1 ? '' : 's'}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function handleSearchCatalog() {
    setCatalogLoading(true);
    setCatalogError(null);
    setError(null);
    try {
      const params = new URLSearchParams({
        platform,
        page: '1',
        paginate: '24',
      });
      if (catalogSearch.trim()) params.set('search', catalogSearch.trim());
      const res = await fetch(`/api/admin/dropshipping/catalog?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setCatalogError(data.error || 'Could not load live catalog.');
        setCatalogItems([]);
        return;
      }
      const items = (data.items || []) as DropshippingCatalogItem[];
      setCatalogItems(items);
      setSelectedKeys(new Set());

      if (items.length === 0) {
        const notes: string[] = [];
        if (data.error) notes.push(data.error);
        if (data.hhc?.error) notes.push(`HHC: ${data.hhc.error}`);
        if (data.arabia?.error) notes.push(`Arabia: ${data.arabia.error}`);
        setCatalogError(
          notes.length > 0
            ? notes.join(' | ')
            : 'No products matched your search on the connected platform(s).'
        );
      }
    } catch {
      setCatalogError('Network error while checking live dropshipping catalog.');
    } finally {
      setCatalogLoading(false);
    }
  }

  function itemKey(it: DropshippingCatalogItem, idx: number): string {
    return `${it.platform}:${it.sku || it.title}:${idx}`;
  }

  function toggleSelectItem(key: string) {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else if (next.size < 12) next.add(key);
      return next;
    });
  }

  async function handleRunAi() {
    setError(null);
    setSummary(null);

    const selectedItems = catalogItems.filter((it, idx) => selectedKeys.has(itemKey(it, idx)));

    if (mode === 'link' && !productUrl.trim()) {
      setError('Paste a product link from HHC Dropshipping or Dropshipping Arabia first.');
      return;
    }
    if (mode === 'text' && !pastedText.trim()) {
      setError('Paste supplier product details (PKR, AED, or SAR) first.');
      return;
    }
    if (mode === 'catalog' && selectedItems.length === 0) {
      setError('Select at least one product from the live catalog search results.');
      return;
    }

    setRunningAi(true);
    try {
      const res = await fetch('/api/admin/dropshipping/import-ai', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          platform,
          ownerCommand: ownerCommand.trim(),
          productUrl: mode === 'link' ? productUrl.trim() : '',
          pastedText: mode === 'text' ? pastedText.trim() : '',
          selectedItems: mode === 'catalog' ? selectedItems : [],
          imageUrls: uploadedUrls,
          pricingMode,
          fixedMarkupPkr: Math.max(0, Math.round(Number(fixedMarkupPkr) || 0)),
          targetMarginPercent: targetMargin,
          includeComparePrice,
          aedToPkrRate: Number(aedRate) || 76,
          sarToPkrRate: Number(sarRate) || 74,
          usdToPkrRate: 278,
          autoPublish,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Dropshipping AI could not prepare this listing.');
        return;
      }

      const incoming = (data.drafts || []) as DropshippingDraft[];
      const mapped: EditableDropshipDraft[] = incoming.map((d, idx) => ({
        ...d,
        localId: `ds-${Date.now()}-${idx}`,
        costInput: d.costPrice !== null ? String(d.costPrice) : '',
        priceInput: String(d.suggestedPrice),
        discountInput: d.suggestedDiscountPrice !== null ? String(d.suggestedDiscountPrice) : '',
        stockInput: String(d.suggestedStock),
        supplierInput: d.supplierId ? String(d.supplierId) : '',
        isActive: true,
        saving: false,
        saved: Boolean(data.autoPublished),
        saveError: null,
      }));

      setDrafts(mapped);
      setSummary(data.summary || `Prepared ${mapped.length} listing(s).`);
      setUploadedUrls([]);
      if (mode === 'link') setProductUrl('');
      if (mode === 'text') setPastedText('');

      if (data.autoPublished) {
        const count = (data.publishedProducts || []).length || mapped.length;
        onToast(`AI listed ${count} product${count === 1 ? '' : 's'} live on Tafnoor Corner!`);
        await onRefresh();
      } else {
        onToast(`AI prepared ${mapped.length} draft${mapped.length === 1 ? '' : 's'} for review`);
      }
    } catch {
      setError('Network error while contacting Dropshipping AI.');
    } finally {
      setRunningAi(false);
    }
  }

  function updateDraft(localId: string, patch: Partial<EditableDropshipDraft>) {
    setDrafts((prev) =>
      prev.map((d) => (d.localId === localId ? { ...d, ...patch, saveError: null } : d))
    );
  }

  function removeDraft(localId: string) {
    setDrafts((prev) => prev.filter((d) => d.localId !== localId));
  }

  async function publishDraft(draft: EditableDropshipDraft): Promise<boolean> {
    const price = Number(draft.priceInput);
    const discountPrice = draft.discountInput.trim() ? Number(draft.discountInput) : null;
    const costPrice = draft.costInput.trim() ? Number(draft.costInput) : null;
    const stock = Number(draft.stockInput);

    if (!draft.title.trim()) {
      updateDraft(draft.localId, { saveError: 'Product title is required.' });
      return false;
    }
    if (!Number.isInteger(price) || price <= 0) {
      updateDraft(draft.localId, { saveError: 'Enter a valid whole-number PKR price.' });
      return false;
    }
    if (
      discountPrice !== null &&
      (!Number.isInteger(discountPrice) || discountPrice <= 0 || discountPrice >= price)
    ) {
      updateDraft(draft.localId, {
        saveError: 'Sale price must be lower than the crossed-out MRP.',
      });
      return false;
    }

    updateDraft(draft.localId, { saving: true, saveError: null });
    try {
      const res = await fetch('/api/admin/products', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          title: draft.title.trim(),
          description: draft.description.trim(),
          categoryId: draft.categoryId,
          supplierId: draft.supplierInput ? Number(draft.supplierInput) : null,
          price,
          discountPrice,
          costPrice,
          stock: Number.isInteger(stock) && stock >= 0 ? stock : 15,
          images: draft.images,
          isSeasonalPick: draft.isSeasonalPick,
          limitedOfferEnabled: false,
          offerStart: null,
          offerEnd: null,
          isActive: draft.isActive,
          sourcePlatform: draft.sourcePlatform,
          sourceSku: draft.sourceSku || '',
          sourceUrl: draft.sourceUrl || '',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        updateDraft(draft.localId, { saving: false, saveError: data.error || 'Could not publish.' });
        return false;
      }
      updateDraft(draft.localId, { saving: false, saved: true, saveError: null });
      return true;
    } catch {
      updateDraft(draft.localId, { saving: false, saveError: 'Network error saving product.' });
      return false;
    }
  }

  async function handlePublishOne(draft: EditableDropshipDraft) {
    const ok = await publishDraft(draft);
    if (ok) {
      onToast(`Published "${draft.title}" to store`);
      await onRefresh();
    }
  }

  async function handlePublishAll() {
    const pending = drafts.filter((d) => !d.saved);
    if (pending.length === 0) return;
    setSavingAll(true);
    let count = 0;
    for (const d of pending) {
      if (await publishDraft(d)) count += 1;
    }
    setSavingAll(false);
    if (count > 0) {
      onToast(`Published ${count} dropshipping product${count === 1 ? '' : 's'}!`);
      await onRefresh();
    }
  }

  const importedProducts = products.filter(
    (p) => p.sourcePlatform === 'hhc' || p.sourcePlatform === 'arabia'
  );
  const pendingCount = drafts.filter((d) => !d.saved).length;

  return (
    <div className="space-y-6 animate-settle">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-[#280726]">
            Dropshipping AI Hub
          </h1>
          <p className="text-sm text-[#3B0D38]/70 mt-1 max-w-2xl">
            Link <strong>HHC Dropshipping</strong> &amp; <strong>Dropshipping Arabia</strong> to list products directly into Tafnoor Corner — AI writes titles, descriptions, converts AED/SAR to PKR, adds your exact margin, and publishes automatically.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={linkingSuppliers}
            onClick={handleEnsureSuppliers}
            className="h-10 px-4 rounded-full bg-[#3B0D38] hover:bg-[#C2186A] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {linkingSuppliers ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Layers className="w-3.5 h-3.5 text-[#F5A623]" />
            )}
            Link Partner Suppliers
          </button>
          <button
            type="button"
            onClick={onNavigateProducts}
            className="h-10 px-4 rounded-full border border-[#3B0D38]/20 text-xs font-semibold text-[#3B0D38] hover:bg-[#F4E9F1] cursor-pointer whitespace-nowrap"
          >
            View Products
          </button>
        </div>
      </div>

      {/* Platform Connection Status Cards (Zero API key inputs in UI) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[status?.hhc, status?.arabia].map((p, idx) => {
          const isHhc = idx === 0;
          const label = p?.name || (isHhc ? 'HHC Dropshipping' : 'Dropshipping Arabia');
          const connected = Boolean(p?.configured);
          return (
            <div
              key={label}
              className={`rounded-2xl border p-5 space-y-2 ${
                connected
                  ? 'bg-emerald-50/60 border-emerald-200'
                  : 'bg-white border-[#3B0D38]/12'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Globe className={`w-5 h-5 ${isHhc ? 'text-[#C2186A]' : 'text-[#C97D06]'}`} />
                  <div>
                    <h2 className="font-display text-base font-bold text-[#280726] leading-tight">
                      {label}
                    </h2>
                    <p className="text-[11px] text-[#3B0D38]/60">
                      Currency: {p?.currency || (isHhc ? 'PKR' : 'AED / SAR')}
                    </p>
                  </div>
                </div>
                {loadingStatus ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#3B0D38]/40" />
                ) : (
                  <span
                    className={`text-xs font-semibold ${
                      connected ? 'text-emerald-700' : 'text-[#C97D06]'
                    }`}
                  >
                    {connected ? 'API Connected' : 'Link / Text Ready'}
                  </span>
                )}
              </div>
              <p className="text-xs text-[#3B0D38]/70 leading-relaxed">
                {p?.note ||
                  (isHhc
                    ? 'Add HHC_API_KEY in AI Studio Settings > Secrets for live catalog browsing.'
                    : 'Add ARABIA_API_KEY & ARABIA_API_BASE_URL in AI Studio Settings > Secrets when your vendor API is approved.')}
              </p>
              <div className="pt-1 flex items-center justify-between text-[11px]">
                <a
                  href={isHhc ? 'https://hhcdropshipping.com' : 'https://arabiadropship.com'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#C2186A] hover:underline"
                >
                  Open {isHhc ? 'hhcdropshipping.com' : 'arabiadropship.com'}
                  <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  onClick={loadStatus}
                  className="inline-flex items-center gap-1 text-[#3B0D38]/60 hover:text-[#280726] cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  Refresh Status
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Main AI Auto-Lister Workspace */}
      <div className="bg-white rounded-3xl border border-[#3B0D38]/12 p-5 md:p-7 space-y-5">
        {error && (
          <div className="flex items-start gap-2.5 rounded-2xl bg-[#FCE6F0] text-[#9E1255] text-xs md:text-sm px-4 py-3">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Mode Tabs & Platform Selector */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#3B0D38]/10">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#FAF5F8] border border-[#3B0D38]/10">
            {[
              { id: 'link' as ImportMode, label: 'Product Link', icon: Link2 },
              { id: 'text' as ImportMode, label: 'Paste Supplier Text', icon: ClipboardPaste },
              { id: 'catalog' as ImportMode, label: 'Live API Catalog', icon: Search },
            ].map((m) => {
              const Icon = m.icon;
              const active = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setMode(m.id);
                    setError(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#C2186A] text-white'
                      : 'text-[#3B0D38]/75 hover:text-[#280726]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {m.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-[#3B0D38]/60 font-medium">Platform:</span>
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value as 'both' | DropshippingPlatform)}
              aria-label="Target dropshipping platform"
              className="h-9 px-3 rounded-xl bg-[#FAF5F8] border border-[#3B0D38]/15 font-semibold text-[#280726] cursor-pointer"
            >
              <option value="both">Both (HHC + Arabia)</option>
              <option value="hhc">HHC Dropshipping (PKR)</option>
              <option value="arabia">Dropshipping Arabia (AED/SAR)</option>
            </select>
          </div>
        </div>

        {/* Mode-specific Input */}
        {mode === 'link' && (
          <div className="space-y-2">
            <label htmlFor="ds-url" className="block text-xs font-semibold text-[#3B0D38]">
              1. Paste HHC Dropshipping or Dropshipping Arabia Product Link
            </label>
            <input
              id="ds-url"
              type="url"
              value={productUrl}
              onChange={(e) => setProductUrl(e.target.value)}
              placeholder="https://hhcdropshipping.com/product/... or https://arabiadropship.com/..."
              className="w-full h-11 px-4 rounded-2xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
            />
            <p className="text-[11px] text-[#3B0D38]/60">
              Works instantly without API keys for public product pages. If a site requires login, switch to &ldquo;Paste Supplier Text&rdquo; and paste the details directly.
            </p>
          </div>
        )}

        {mode === 'text' && (
          <div className="space-y-2">
            <label htmlFor="ds-text" className="block text-xs font-semibold text-[#3B0D38]">
              1. Paste 1 or Multiple Products from HHC / Dropshipping Arabia
            </label>
            <textarea
              id="ds-text"
              rows={5}
              maxLength={6000}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder={`Examples:\n[HHC] Rechargeable Mini Blender 1350 PKR, SKU HHC-402, 25 pcs in stock\n[Arabia] Magnetic Car Phone Holder 18 AED, aluminum alloy, strong grip`}
              className="w-full px-4 py-3 rounded-2xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
            />
          </div>
        )}

        {mode === 'catalog' && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-[#3B0D38]/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSearchCatalog();
                  }}
                  placeholder="Search live HHC / Arabia catalog (e.g. blender, organizer, led lamp)"
                  className="w-full h-11 pl-10 pr-4 rounded-2xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
                />
              </div>
              <button
                type="button"
                disabled={catalogLoading}
                onClick={handleSearchCatalog}
                className="h-11 px-5 rounded-full bg-[#3B0D38] hover:bg-[#C2186A] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                {catalogLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                Search Live Catalog
              </button>
            </div>

            {catalogError && (
              <div className="rounded-2xl bg-[#FFF7E6] border border-[#F5A623]/40 text-[#7A4B00] text-xs px-4 py-3 leading-relaxed">
                {catalogError}
              </div>
            )}

            {catalogItems.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#3B0D38]">
                  Select up to 12 items to list ({selectedKeys.size} selected)
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[380px] overflow-y-auto pr-1">
                  {catalogItems.map((item, idx) => {
                    const key = itemKey(item, idx);
                    const checked = selectedKeys.has(key);
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => toggleSelectItem(key)}
                        className={`text-left rounded-2xl border p-3 flex gap-3 transition-colors cursor-pointer ${
                          checked
                            ? 'bg-[#FCE6F0]/55 border-[#C2186A]'
                            : 'bg-[#FCF9FA] border-[#3B0D38]/12 hover:border-[#C2186A]/40'
                        }`}
                      >
                        <div className="w-16 h-16 rounded-xl overflow-hidden bg-white border border-[#3B0D38]/10 shrink-0">
                          {item.images[0] ? (
                            <SmartImage src={item.images[0]} alt={item.title} className="w-full h-full" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[10px] text-[#3B0D38]/40">
                              No photo
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold uppercase text-[#C2186A]">
                              {item.platform === 'hhc' ? 'HHC' : 'Arabia'}
                            </span>
                            {checked && <CheckCircle2 className="w-4 h-4 text-[#C2186A] shrink-0" />}
                          </div>
                          <p className="text-xs font-semibold text-[#280726] line-clamp-2 leading-snug">
                            {item.title}
                          </p>
                          <p className="text-[11px] font-bold tabular-nums text-[#3B0D38]">
                            {item.costPrice !== null
                              ? `${item.currency} ${item.costPrice}`
                              : 'Price on request'}
                            {item.stock !== null ? ` · ${item.stock} left` : ''}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Owner AI Order / Command */}
        <div className="space-y-1.5">
          <label htmlFor="ds-command" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3B0D38]">
            <Sparkles className="w-4 h-4 text-[#C2186A]" />
            2. AI Command (Optional — Roman Urdu or English)
          </label>
          <input
            id="ds-command"
            type="text"
            maxLength={1000}
            value={ownerCommand}
            onChange={(e) => setOwnerCommand(e.target.value)}
            placeholder="e.g. Is ko Kitchen & Dining category me attractive description ke saath +550 profit par direct list kr do"
            className="w-full h-10 px-4 rounded-2xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
          />
        </div>

        {/* Pricing, Currency Conversion & Auto-Publish Controls */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 rounded-2xl bg-[#FAF5F8] border border-[#3B0D38]/10">
          <div className="lg:col-span-4 space-y-2">
            <span className="block text-xs font-semibold text-[#3B0D38]">
              3. PKR Margin Rule
            </span>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-white border border-[#3B0D38]/10">
              <button
                type="button"
                onClick={() => setPricingMode('fixed_pkr')}
                className={`flex-1 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  pricingMode === 'fixed_pkr' ? 'bg-[#C2186A] text-white' : 'text-[#3B0D38]/75'
                }`}
              >
                + Fixed PKR
              </button>
              <button
                type="button"
                onClick={() => setPricingMode('percent_margin')}
                className={`flex-1 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  pricingMode === 'percent_margin' ? 'bg-[#3B0D38] text-white' : 'text-[#3B0D38]/75'
                }`}
              >
                % Margin
              </button>
            </div>
          </div>

          {pricingMode === 'fixed_pkr' ? (
            <div className="lg:col-span-3 space-y-2">
              <label htmlFor="ds-markup" className="block text-xs font-semibold text-[#3B0D38]">
                Add Profit (PKR)
              </label>
              <input
                id="ds-markup"
                type="number"
                min={0}
                step={10}
                value={fixedMarkupPkr}
                onChange={(e) => setFixedMarkupPkr(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-white border border-[#3B0D38]/20 text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
              />
            </div>
          ) : (
            <div className="lg:col-span-3 space-y-2">
              <span className="block text-xs font-semibold text-[#3B0D38]">Target Margin %</span>
              <div className="flex items-center gap-1 p-1 rounded-xl bg-white border border-[#3B0D38]/10">
                {MARGIN_OPTIONS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setTargetMargin(m)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-semibold tabular-nums cursor-pointer ${
                      targetMargin === m ? 'bg-[#3B0D38] text-white' : 'text-[#3B0D38]/70'
                    }`}
                  >
                    {m}%
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="lg:col-span-5 grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <label htmlFor="ds-aed" className="block text-xs font-semibold text-[#3B0D38]">
                1 AED → PKR
              </label>
              <input
                id="ds-aed"
                type="number"
                min={10}
                step={0.5}
                value={aedRate}
                onChange={(e) => setAedRate(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-white border border-[#3B0D38]/20 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="ds-sar" className="block text-xs font-semibold text-[#3B0D38]">
                1 SAR → PKR
              </label>
              <input
                id="ds-sar"
                type="number"
                min={10}
                step={0.5}
                value={sarRate}
                onChange={(e) => setSarRate(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-white border border-[#3B0D38]/20 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
              />
            </div>
          </div>

          <div className="lg:col-span-12 flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#3B0D38]/8">
            <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-[#3B0D38]">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeComparePrice}
                  onChange={(e) => setIncludeComparePrice(e.target.checked)}
                  className="accent-[#C2186A]"
                />
                Show crossed-out MRP
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-[#C2186A]">
                <input
                  type="checkbox"
                  checked={autoPublish}
                  onChange={(e) => setAutoPublish(e.target.checked)}
                  className="accent-[#C2186A]"
                />
                Direct Auto-Publish to Store (skip manual click)
              </label>
            </div>

            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white border border-[#3B0D38]/20 hover:bg-[#FCE6F0] text-xs font-semibold text-[#3B0D38] cursor-pointer">
              {uploading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ImagePlus className="w-3.5 h-3.5 text-[#C2186A]" />
              )}
              Attach Photos ({uploadedUrls.length}/8)
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                multiple
                disabled={uploading}
                onChange={handleUploadExtraPhotos}
                className="hidden"
              />
            </label>
          </div>

          {uploadedUrls.length > 0 && (
            <div className="lg:col-span-12 flex flex-wrap gap-2">
              {uploadedUrls.map((url, idx) => (
                <div
                  key={`${url}-${idx}`}
                  className="relative w-14 h-14 rounded-xl overflow-hidden border border-[#3B0D38]/15 bg-white"
                >
                  <SmartImage src={url} alt="" className="w-full h-full" />
                  <button
                    type="button"
                    aria-label="Remove attached photo"
                    onClick={() => setUploadedUrls((prev) => prev.filter((_, i) => i !== idx))}
                    className="absolute top-0 right-0 w-4 h-4 bg-[#280726]/85 text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-[#3B0D38]/60">
            Example: <strong>20 AED</strong> × {aedRate || 76} ={' '}
            <strong>PKR {Math.round(20 * (Number(aedRate) || 76)).toLocaleString('en-PK')}</strong>{' '}
            {pricingMode === 'fixed_pkr'
              ? `+ PKR ${fixedMarkupPkr || 550}`
              : `+ ${targetMargin}%`}{' '}
            → Sale Price computed automatically.
          </p>
          <button
            type="button"
            disabled={runningAi || uploading}
            onClick={handleRunAi}
            className="h-11 px-6 rounded-full bg-[#C2186A] hover:bg-[#9E1255] text-white text-sm font-semibold inline-flex items-center gap-2 transition-all active:scale-[0.98] cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {runningAi ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
            {runningAi
              ? autoPublish
                ? 'AI Auto-Listing Live...'
                : 'AI Building Drafts...'
              : autoPublish
              ? 'AI Auto-List Directly to Store'
              : 'AI Prepare Drafts for Review'}
          </button>
        </div>
      </div>

      {/* Drafts / Published Results */}
      {drafts.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-[#280726]">
                AI Listing Results ({drafts.length})
              </h2>
              {summary && <p className="text-xs text-[#3B0D38]/65 mt-0.5">{summary}</p>}
            </div>
            {pendingCount > 1 && (
              <button
                type="button"
                disabled={savingAll}
                onClick={handlePublishAll}
                className="h-10 px-5 rounded-full bg-[#3B0D38] hover:bg-[#C2186A] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {savingAll ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                Publish All ({pendingCount})
              </button>
            )}
          </div>

          <div className="space-y-4">
            {drafts.map((draft) => {
              const effPrice = draft.discountInput.trim()
                ? Number(draft.discountInput)
                : Number(draft.priceInput);
              const costNum = draft.costInput.trim() ? Number(draft.costInput) : null;
              const unitProfit =
                costNum !== null && Number.isFinite(costNum) && Number.isFinite(effPrice) && effPrice > 0
                  ? Math.round(effPrice - costNum)
                  : null;

              return (
                <article
                  key={draft.localId}
                  className={`rounded-3xl border p-5 md:p-6 space-y-4 ${
                    draft.saved
                      ? 'bg-emerald-50/60 border-emerald-200'
                      : 'bg-white border-[#3B0D38]/12'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 max-w-2xl">
                      <p className="text-xs font-semibold text-[#3B0D38]/80">{draft.reasoning}</p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                        <span className="font-bold text-[#3B0D38]">
                          Source: {draft.sourcePlatform === 'hhc' ? 'HHC Dropshipping' : 'Dropshipping Arabia'}
                        </span>
                        {unitProfit !== null && (
                          <span className="font-bold tabular-nums text-[#C2186A]">
                            Profit / unit: {formatPKR(unitProfit)}
                          </span>
                        )}
                        {draft.sourceSku && (
                          <span className="text-[#3B0D38]/60">SKU: {draft.sourceSku}</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {draft.saved ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                          <CheckCircle2 className="w-4 h-4" />
                          Live on Store
                        </span>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => removeDraft(draft.localId)}
                            aria-label="Discard draft"
                            className="p-2 rounded-full text-[#3B0D38]/45 hover:bg-[#FCE6F0] hover:text-[#9E1255] cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={draft.saving}
                            onClick={() => handlePublishOne(draft)}
                            className="h-9 px-4 rounded-full bg-[#C2186A] hover:bg-[#9E1255] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                          >
                            {draft.saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                            Publish Now
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {draft.saveError && (
                    <div className="text-xs text-[#9E1255] bg-[#FCE6F0] rounded-xl px-3.5 py-2.5">
                      {draft.saveError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
                    <div className="md:col-span-6">
                      <label className="block text-[11px] font-semibold text-[#3B0D38]/75 mb-1">
                        Title
                      </label>
                      <input
                        type="text"
                        disabled={draft.saved}
                        value={draft.title}
                        onChange={(e) => updateDraft(draft.localId, { title: e.target.value })}
                        className="w-full h-10 px-3 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm disabled:opacity-60"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-[11px] font-semibold text-[#3B0D38]/75 mb-1">
                        Category
                      </label>
                      <select
                        disabled={draft.saved}
                        value={draft.categoryId}
                        onChange={(e) => updateDraft(draft.localId, { categoryId: Number(e.target.value) })}
                        className="w-full h-10 px-3 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-xs disabled:opacity-60"
                      >
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-[11px] font-semibold text-[#3B0D38]/75 mb-1">
                        Supplier
                      </label>
                      <select
                        disabled={draft.saved}
                        value={draft.supplierInput}
                        onChange={(e) => updateDraft(draft.localId, { supplierInput: e.target.value })}
                        className="w-full h-10 px-3 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-xs disabled:opacity-60"
                      >
                        <option value="">None</option>
                        {suppliers.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="md:col-span-3">
                      <label className="block text-[11px] font-semibold text-[#3B0D38]/75 mb-1">
                        Wholesale Cost (PKR)
                      </label>
                      <input
                        type="number"
                        disabled={draft.saved}
                        value={draft.costInput}
                        onChange={(e) => updateDraft(draft.localId, { costInput: e.target.value })}
                        className="w-full h-10 px-3 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm tabular-nums disabled:opacity-60"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-[11px] font-semibold text-[#3B0D38]/75 mb-1">
                        {draft.discountInput.trim() ? 'MRP (Crossed-Out)' : 'Sale Price (PKR)'}
                      </label>
                      <input
                        type="number"
                        disabled={draft.saved}
                        value={draft.priceInput}
                        onChange={(e) => updateDraft(draft.localId, { priceInput: e.target.value })}
                        className="w-full h-10 px-3 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm tabular-nums disabled:opacity-60"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-[11px] font-semibold text-[#C2186A] mb-1">
                        Final Sale Price (PKR)
                      </label>
                      <input
                        type="number"
                        disabled={draft.saved}
                        value={draft.discountInput}
                        onChange={(e) => updateDraft(draft.localId, { discountInput: e.target.value })}
                        className="w-full h-10 px-3 rounded-xl bg-[#FCE6F0]/35 border border-[#C2186A]/30 text-sm font-bold tabular-nums disabled:opacity-60"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-[11px] font-semibold text-[#3B0D38]/75 mb-1">
                        Stock
                      </label>
                      <input
                        type="number"
                        disabled={draft.saved}
                        value={draft.stockInput}
                        onChange={(e) => updateDraft(draft.localId, { stockInput: e.target.value })}
                        className="w-full h-10 px-3 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm tabular-nums disabled:opacity-60"
                      />
                    </div>

                    <div className="md:col-span-12">
                      <label className="block text-[11px] font-semibold text-[#3B0D38]/75 mb-1">
                        Description
                      </label>
                      <textarea
                        rows={2}
                        disabled={draft.saved}
                        value={draft.description}
                        onChange={(e) => updateDraft(draft.localId, { description: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm disabled:opacity-60"
                      />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* Imported Dropshipping Products Tracker (for Order Fulfillment) */}
      <div className="bg-white rounded-3xl border border-[#3B0D38]/10 p-5 md:p-6 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-[#280726]">
            Linked Dropshipping Listings ({importedProducts.length})
          </h2>
          <span className="text-xs text-[#3B0D38]/60">Private owner fulfillment view</span>
        </div>
        {importedProducts.length === 0 ? (
          <p className="text-sm text-[#3B0D38]/60 py-6 text-center">
            No products imported from HHC Dropshipping or Dropshipping Arabia yet. Use any mode above to let AI list your first item!
          </p>
        ) : (
          <ul className="divide-y divide-[#3B0D38]/8">
            {importedProducts.map((p) => (
              <li key={p.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-xl overflow-hidden bg-[#FAF5F8] border border-[#3B0D38]/10 shrink-0">
                    {p.images[0] ? (
                      <SmartImage src={p.images[0]} alt={p.title} className="w-full h-full" />
                    ) : null}
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-[#280726] truncate">{p.title}</p>
                    <p className="text-xs text-[#3B0D38]/60 tabular-nums">
                      {p.sourcePlatform === 'hhc' ? 'HHC Dropshipping' : 'Dropshipping Arabia'}
                      {p.sourceSku ? ` · SKU ${p.sourceSku}` : ''} · Sale {formatPKR(p.effectivePrice)}
                      {p.costPrice !== null && p.costPrice !== undefined
                        ? ` · Cost ${formatPKR(p.costPrice)}`
                        : ''}
                    </p>
                  </div>
                </div>
                {p.sourceUrl ? (
                  <a
                    href={p.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#FAF5F8] hover:bg-[#FCE6F0] text-xs font-semibold text-[#C2186A] whitespace-nowrap"
                  >
                    Open Source Page
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
