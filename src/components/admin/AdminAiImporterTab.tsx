import { useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Film,
  ImagePlus,
  Loader2,
  MessageSquareText,
  Plus,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type { AiProductDraft, Category, SupplierRecord } from '../../types';
import { formatPKR } from '../../lib/format';
import { enhanceProductImage } from '../../lib/imageEnhancer';
import {
  VOICE_OPTIONS,
  generateAndUploadProductVideo,
  type TtsVoiceName,
  type VideoAspect,
  type VideoDurationSec,
} from '../../lib/videoGenerator';
import { SmartImage } from '../SmartImage';

interface AdminAiImporterTabProps {
  token: string;
  categories: Category[];
  suppliers: SupplierRecord[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
  onNavigateProducts: () => void;
}

interface EditableDraft extends AiProductDraft {
  localId: string;
  supplierId: string;
  costInput: string;
  priceInput: string;
  discountInput: string;
  stockInput: string;
  isActive: boolean;
  saving?: boolean;
  saved?: boolean;
  savedProductId?: number;
  videoUrl?: string;
  videoStatus?: string | null;
  saveError?: string | null;
}

const MARGIN_OPTIONS = [25, 35, 45, 60];

export function AdminAiImporterTab({
  token,
  categories,
  suppliers,
  onRefresh,
  onToast,
  onNavigateProducts,
}: AdminAiImporterTabProps) {
  const [message, setMessage] = useState('');
  const [uploadedUrls, setUploadedUrls] = useState<string[]>([]);
  const [pricingMode, setPricingMode] = useState<'fixed_pkr' | 'percent_margin'>('fixed_pkr');
  const [fixedMarkupPkr, setFixedMarkupPkr] = useState('550');
  const [includeComparePrice, setIncludeComparePrice] = useState(true);
  const [targetMargin, setTargetMargin] = useState(35);
  const [defaultSupplierId, setDefaultSupplierId] = useState('');

  // Auto-Enhance & Marketing Hook Overlay Controls
  const [autoEnhance, setAutoEnhance] = useState(true);
  const [hookFreeShipping, setHookFreeShipping] = useState(true);
  const [hookLimitedOffer, setHookLimitedOffer] = useState(true);
  const [hookBestQuality, setHookBestQuality] = useState(true);

  // Automatic AI How-To-Use Video Controls
  const [autoMakeVideo, setAutoMakeVideo] = useState(true);
  const [videoDuration, setVideoDuration] = useState<VideoDurationSec>(15);
  const [videoAspect, setVideoAspect] = useState<VideoAspect>('9:16');
  const [voiceoverEnabled, setVoiceoverEnabled] = useState(true);
  const [voiceName, setVoiceName] = useState<TtsVoiceName>('Kore');

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<EditableDraft[]>([]);
  const [savingAll, setSavingAll] = useState(false);

  async function uploadSingleFile(file: File): Promise<string> {
    const fd = new FormData();
    fd.append('image', file);
    const res = await fetch('/api/admin/upload', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: fd,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Image upload failed.');
    return data.url as string;
  }

  async function handleMainUpload(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    if (uploadedUrls.length + files.length > 20) {
      setError('You can batch upload up to 20 photos at once.');
      e.target.value = '';
      return;
    }

    setUploading(true);
    setError(null);
    const shouldProcess = autoEnhance || hookFreeShipping || hookLimitedOffer || hookBestQuality;

    try {
      const added: string[] = [];
      for (let i = 0; i < files.length; i += 1) {
        const raw = files[i];
        setUploadProgress(`Enhancing & uploading ${i + 1}/${files.length}...`);
        const fileToUpload = shouldProcess
          ? await enhanceProductImage(raw, {
              autoEnhance,
              freeShipping: hookFreeShipping,
              limitedOffer: hookLimitedOffer,
              bestQuality: hookBestQuality,
            })
          : raw;
        const url = await uploadSingleFile(fileToUpload);
        added.push(url);
      }
      setUploadedUrls((prev) => [...prev, ...added]);
      onToast(
        shouldProcess
          ? `Enhanced & uploaded ${added.length} photo${added.length === 1 ? '' : 's'} with hooks`
          : `Uploaded ${added.length} photo${added.length === 1 ? '' : 's'}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Batch upload failed.');
    } finally {
      setUploading(false);
      setUploadProgress(null);
      e.target.value = '';
    }
  }

  async function handleDraftPhotoUpload(localId: string, e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setError(null);
    const draft = drafts.find((d) => d.localId === localId);
    const effPrice = draft
      ? draft.discountInput.trim()
        ? Number(draft.discountInput)
        : Number(draft.priceInput)
      : null;

    try {
      const urls: string[] = [];
      for (const file of files) {
        const enhanced = await enhanceProductImage(file, {
          autoEnhance,
          freeShipping: hookFreeShipping,
          limitedOffer: hookLimitedOffer,
          bestQuality: hookBestQuality,
          priceStampPkr: effPrice && effPrice > 0 ? effPrice : null,
        });
        const url = await uploadSingleFile(enhanced);
        urls.push(url);
      }
      setDrafts((prev) =>
        prev.map((d) =>
          d.localId === localId ? { ...d, images: [...d.images, ...urls].slice(0, 8) } : d
        )
      );
      onToast(`Added ${urls.length} enhanced photo${urls.length === 1 ? '' : 's'}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      e.target.value = '';
    }
  }

  async function handleAnalyze() {
    setError(null);
    setSummary(null);
    if (!message.trim() && uploadedUrls.length === 0) {
      setError('Please paste a WhatsApp supplier message or upload product photos.');
      return;
    }

    const parsedMarkup = Math.max(0, Math.round(Number(fixedMarkupPkr) || 0));

    setAnalyzing(true);
    try {
      const res = await fetch('/api/admin/ai/parse-whatsapp', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: message.trim(),
          imageUrls: uploadedUrls,
          pricingMode,
          fixedMarkupPkr: parsedMarkup,
          targetMarginPercent: targetMargin,
          includeComparePrice,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'AI could not analyze this message right now.');
        return;
      }

      const incoming = (data.drafts || []) as AiProductDraft[];
      const mapped: EditableDraft[] = incoming.map((d, idx) => ({
        ...d,
        localId: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        supplierId: defaultSupplierId,
        costInput: d.costPrice !== null ? String(d.costPrice) : '',
        priceInput: String(d.suggestedPrice),
        discountInput: d.suggestedDiscountPrice !== null ? String(d.suggestedDiscountPrice) : '',
        stockInput: String(d.suggestedStock),
        isActive: true,
        saving: false,
        saved: false,
        saveError: null,
      }));
      setSummary(data.summary || `Ready: ${mapped.length} draft(s) generated.`);
      setDrafts(mapped);
      onToast(`Generated ${mapped.length} PKR product draft${mapped.length === 1 ? '' : 's'}`);
    } catch {
      setError('Network error while contacting the AI assistant.');
    } finally {
      setAnalyzing(false);
    }
  }

  function updateDraft(localId: string, patch: Partial<EditableDraft>) {
    setDrafts((prev) =>
      prev.map((d) => (d.localId === localId ? { ...d, ...patch, saveError: null } : d))
    );
  }

  function removeDraft(localId: string) {
    setDrafts((prev) => prev.filter((d) => d.localId !== localId));
  }

  async function saveDraft(draft: EditableDraft): Promise<boolean> {
    const price = Number(draft.priceInput);
    const discountPrice = draft.discountInput.trim() ? Number(draft.discountInput) : null;
    const costPrice = draft.costInput.trim() ? Number(draft.costInput) : null;
    const stock = Number(draft.stockInput);

    if (!draft.title.trim()) {
      updateDraft(draft.localId, { saveError: 'Product title is required.' });
      return false;
    }
    if (!Number.isInteger(price) || price <= 0) {
      updateDraft(draft.localId, { saveError: 'Enter a valid whole-number selling price in PKR.' });
      return false;
    }
    if (
      discountPrice !== null &&
      (!Number.isInteger(discountPrice) || discountPrice <= 0 || discountPrice >= price)
    ) {
      updateDraft(draft.localId, {
        saveError: 'Sale price must be lower than the crossed-out regular price.',
      });
      return false;
    }
    if (costPrice !== null && (!Number.isInteger(costPrice) || costPrice < 0)) {
      updateDraft(draft.localId, { saveError: 'Cost price must be 0 or higher.' });
      return false;
    }
    if (!Number.isInteger(stock) || stock < 0) {
      updateDraft(draft.localId, { saveError: 'Stock must be 0 or higher.' });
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
          supplierId: draft.supplierId ? Number(draft.supplierId) : null,
          price,
          discountPrice,
          costPrice,
          stock,
          images: draft.images,
          isSeasonalPick: draft.isSeasonalPick,
          limitedOfferEnabled: false,
          offerStart: null,
          offerEnd: null,
          isActive: draft.isActive,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        updateDraft(draft.localId, {
          saving: false,
          saveError: data.error || 'Could not save product.',
        });
        return false;
      }
      updateDraft(draft.localId, {
        saving: autoMakeVideo,
        saved: true,
        savedProductId: data.product?.id,
        videoStatus: autoMakeVideo ? `Creating ${videoDuration}s How-To video...` : null,
        saveError: null,
      });

      if (autoMakeVideo && data.product?.id) {
        try {
          const vid = await generateAndUploadProductVideo({
            token,
            productId: Number(data.product.id),
            title: draft.title.trim(),
            description: draft.description.trim(),
            categoryName:
              categories.find((c) => c.id === draft.categoryId)?.name || draft.categoryName || 'Home Items',
            pricePkr: price,
            discountPricePkr: discountPrice,
            images: draft.images,
            aspect: videoAspect,
            durationSeconds: videoDuration,
            voiceoverEnabled,
            voiceName,
            onProgress: (_pct, stage) => {
              updateDraft(draft.localId, { videoStatus: stage });
            },
          });
          updateDraft(draft.localId, {
            saving: false,
            videoUrl: vid.url,
            videoStatus: null,
            saveError: vid.voiceWarning || null,
          });
        } catch (vidErr) {
          updateDraft(draft.localId, {
            saving: false,
            videoStatus: null,
            saveError:
              vidErr instanceof Error
                ? `Product saved, but video failed: ${vidErr.message}`
                : 'Product saved, but video could not be created.',
          });
        }
      }
      return true;
    } catch {
      updateDraft(draft.localId, { saving: false, videoStatus: null, saveError: 'Network error saving product.' });
      return false;
    }
  }

  async function handleSaveOne(draft: EditableDraft) {
    const ok = await saveDraft(draft);
    if (ok) {
      onToast(`Added "${draft.title}" to store`);
      await onRefresh();
    }
  }

  async function handleSaveAll() {
    const pending = drafts.filter((d) => !d.saved);
    if (pending.length === 0) return;
    setSavingAll(true);
    let addedCount = 0;
    for (const d of pending) {
      const ok = await saveDraft(d);
      if (ok) addedCount += 1;
    }
    setSavingAll(false);
    if (addedCount > 0) {
      onToast(`Added ${addedCount} product${addedCount === 1 ? '' : 's'} to store`);
      await onRefresh();
    }
  }

  const pendingDraftsCount = drafts.filter((d) => !d.saved).length;

  return (
    <div className="space-y-6 animate-settle">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-[#280726]">
            AI Auto-Lister &amp; Photo Studio
          </h1>
          <p className="text-sm text-[#3B0D38]/70 mt-1 max-w-2xl">
            Paste supplier prices in PKR and select up to 20 photos at once. Photos are auto-enhanced with crisp marketing hooks (<strong>Free Shipping</strong>, <strong>Limited Time Offer</strong>, <strong>Best Quality</strong>) and uploaded together — then AI automatically adds <strong>+{fixedMarkupPkr || 550} PKR</strong> to calculate your sale price!
          </p>
        </div>
        <button
          type="button"
          onClick={onNavigateProducts}
          className="h-10 px-4 rounded-full border border-[#3B0D38]/20 text-xs font-semibold text-[#3B0D38] hover:bg-[#F4E9F1] cursor-pointer whitespace-nowrap"
        >
          View Products
        </button>
      </div>

      {/* Main Input Card */}
      <div className="bg-white rounded-3xl border border-[#3B0D38]/10 p-5 md:p-7 space-y-5">
        {error && (
          <div className="flex items-start gap-2.5 rounded-2xl bg-[#FCE6F0] text-[#9E1255] text-xs md:text-sm px-4 py-3">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Step 1: WhatsApp Message */}
        <div className="space-y-1.5">
          <label
            htmlFor="ai-wa-msg"
            className="inline-flex items-center gap-2 text-xs font-semibold text-[#3B0D38]"
          >
            <MessageSquareText className="w-4 h-4 text-[#C2186A]" />
            1. Paste Supplier WhatsApp Message(s) (PKR)
          </label>
          <textarea
            id="ai-wa-msg"
            rows={4}
            maxLength={6000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={`Example:\nMini rechargeable bag sealer 450 rs, 20 pcs available\nWinter fleece socks 280 rs, thermal warm pair`}
            className="w-full px-4 py-3 rounded-2xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
          />
        </div>

        {/* Step 2: Pricing Rule (+550 PKR default!) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 rounded-2xl bg-[#FAF5F8] border border-[#3B0D38]/10">
          <div className="lg:col-span-5 space-y-2">
            <span className="block text-xs font-semibold text-[#3B0D38]">
              2. Automatic PKR Pricing Rule
            </span>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-white border border-[#3B0D38]/10">
              <button
                type="button"
                onClick={() => setPricingMode('fixed_pkr')}
                className={`flex-1 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  pricingMode === 'fixed_pkr'
                    ? 'bg-[#C2186A] text-white'
                    : 'text-[#3B0D38]/75 hover:text-[#280726]'
                }`}
              >
                + Fixed PKR (Default +550)
              </button>
              <button
                type="button"
                onClick={() => setPricingMode('percent_margin')}
                className={`flex-1 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  pricingMode === 'percent_margin'
                    ? 'bg-[#3B0D38] text-white'
                    : 'text-[#3B0D38]/75 hover:text-[#280726]'
                }`}
              >
                % Margin
              </button>
            </div>
          </div>

          {pricingMode === 'fixed_pkr' ? (
            <div className="lg:col-span-4 space-y-2">
              <label htmlFor="ai-fixed-markup" className="block text-xs font-semibold text-[#3B0D38]">
                Add to Supplier Price (PKR)
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="ai-fixed-markup"
                  type="number"
                  min={0}
                  step={10}
                  value={fixedMarkupPkr}
                  onChange={(e) => setFixedMarkupPkr(e.target.value)}
                  className="w-28 h-10 px-3 rounded-xl bg-white border border-[#3B0D38]/20 text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
                />
                <label className="inline-flex items-center gap-1.5 text-xs text-[#3B0D38]/80 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeComparePrice}
                    onChange={(e) => setIncludeComparePrice(e.target.checked)}
                    className="accent-[#C2186A]"
                  />
                  Show crossed-out MRP
                </label>
              </div>
            </div>
          ) : (
            <div className="lg:col-span-4 space-y-2">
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

          <div className="lg:col-span-3 space-y-2">
            <label htmlFor="ai-supplier" className="block text-xs font-semibold text-[#3B0D38]">
              Default Supplier
            </label>
            <select
              id="ai-supplier"
              value={defaultSupplierId}
              onChange={(e) => setDefaultSupplierId(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-white border border-[#3B0D38]/20 text-xs focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
            >
              <option value="">None (choose later)</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Step 3: Batch Photo Auto-Enhancer & Marketing Hooks */}
        <div className="p-4 rounded-2xl bg-[#FCF9FA] border border-[#3B0D38]/10 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3B0D38]">
                <Sparkles className="w-4 h-4 text-[#C2186A]" />
                3. Batch Photo Studio ({uploadedUrls.length}/20 ready)
              </p>
              <p className="text-[11px] text-[#3B0D38]/60">
                Select multiple photos at once — automatically cropped, brightened, stamped with hooks, and uploaded together.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#3B0D38] hover:bg-[#C2186A] text-white text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap">
              {uploading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ImagePlus className="w-4 h-4 text-[#F5A623]" />
              )}
              {uploadProgress || 'Upload All Photos at Once'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                multiple
                onChange={handleMainUpload}
                disabled={uploading}
                className="hidden"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-3 text-xs font-medium text-[#3B0D38]">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={autoEnhance}
                onChange={(e) => setAutoEnhance(e.target.checked)}
                className="accent-[#3B0D38]"
              />
              Auto-Fix Lighting &amp; Square Crop
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={hookFreeShipping}
                onChange={(e) => setHookFreeShipping(e.target.checked)}
                className="accent-[#3B0D38]"
              />
              Hook: Free Shipping
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={hookLimitedOffer}
                onChange={(e) => setHookLimitedOffer(e.target.checked)}
                className="accent-[#C2186A]"
              />
              Hook: Limited Time Offer
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={hookBestQuality}
                onChange={(e) => setHookBestQuality(e.target.checked)}
                className="accent-[#C97D06]"
              />
              Hook: Best Quality
            </label>
          </div>

          {uploadedUrls.length > 0 && (
            <div className="flex flex-wrap gap-2.5 pt-2">
              {uploadedUrls.map((url, idx) => (
                <div
                  key={`${url}-${idx}`}
                  className="relative group w-20 h-20 rounded-xl overflow-hidden border border-[#3B0D38]/15 bg-white"
                >
                  <SmartImage src={url} alt={`Enhanced photo ${idx + 1}`} className="w-full h-full" />
                  <a
                    href={url}
                    download={`tafnoor-ad-${idx + 1}.jpg`}
                    aria-label="Download ad image"
                    className="absolute bottom-1 left-1 w-6 h-6 rounded-full bg-[#3B0D38]/85 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <Download className="w-3 h-3" />
                  </a>
                  <button
                    type="button"
                    aria-label="Remove uploaded photo"
                    onClick={() => setUploadedUrls((prev) => prev.filter((_, i) => i !== idx))}
                    className="absolute top-1 right-1 w-5 h-5 rounded-full bg-[#280726]/85 text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Step 4: Auto How-To-Use Video Option */}
        <div className="p-4 rounded-2xl bg-[#FAF5F8] border border-[#3B0D38]/10 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#280726] cursor-pointer">
              <input
                type="checkbox"
                checked={autoMakeVideo}
                onChange={(e) => setAutoMakeVideo(e.target.checked)}
                className="w-4 h-4 accent-[#C2186A]"
              />
              <Film className="w-4 h-4 text-[#C2186A]" />
              4. Auto-create AI &quot;How to Use&quot; Reel with Voiceover on Publish
            </label>
            {autoMakeVideo && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={videoDuration}
                  onChange={(e) => setVideoDuration(Number(e.target.value) as VideoDurationSec)}
                  className="h-9 px-3 rounded-xl bg-white border border-[#3B0D38]/20 font-semibold text-[#3B0D38] cursor-pointer"
                >
                  <option value={10}>10 sec</option>
                  <option value={15}>15 sec (Recommended)</option>
                  <option value={20}>20 sec</option>
                </select>
                <select
                  value={videoAspect}
                  onChange={(e) => setVideoAspect(e.target.value as VideoAspect)}
                  className="h-9 px-3 rounded-xl bg-white border border-[#3B0D38]/20 font-semibold text-[#3B0D38] cursor-pointer"
                >
                  <option value="9:16">9:16 Reel (IG / FB / TikTok)</option>
                  <option value="1:1">1:1 Square Feed</option>
                </select>
              </div>
            )}
          </div>
          {autoMakeVideo && (
            <div className="flex flex-wrap items-center gap-3 text-xs pt-1 border-t border-[#3B0D38]/8">
              <label className="inline-flex items-center gap-2 font-semibold text-[#3B0D38] cursor-pointer">
                <input
                  type="checkbox"
                  checked={voiceoverEnabled}
                  onChange={(e) => setVoiceoverEnabled(e.target.checked)}
                  className="w-4 h-4 accent-[#C2186A]"
                />
                Include AI Voiceover (reads exact on-screen captions)
              </label>
              {voiceoverEnabled && (
                <select
                  value={voiceName}
                  onChange={(e) => setVoiceName(e.target.value as TtsVoiceName)}
                  aria-label="Voiceover speaker voice"
                  className="h-8 px-2.5 rounded-lg bg-white border border-[#3B0D38]/20 font-semibold text-[#3B0D38] cursor-pointer"
                >
                  {VOICE_OPTIONS.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#3B0D38]/10">
          <p className="text-xs text-[#3B0D38]/60">
            Example: Supplier price <strong>PKR 450</strong> + <strong>PKR {fixedMarkupPkr || 550}</strong> = Sale Price <strong>PKR {(450 + (Number(fixedMarkupPkr) || 0)).toLocaleString('en-PK')}</strong>.
          </p>
          <button
            type="button"
            disabled={analyzing || uploading}
            onClick={handleAnalyze}
            className="h-11 px-6 rounded-full bg-[#C2186A] hover:bg-[#9E1255] text-white text-sm font-semibold inline-flex items-center gap-2 transition-all active:scale-[0.98] cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {analyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
            {analyzing ? 'Generating PKR Listings...' : 'Analyze & Build Listings'}
          </button>
        </div>
      </div>

      {/* Drafts Review Section */}
      {drafts.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-[#280726]">
                Review Draft Products ({drafts.length})
              </h2>
              {summary && <p className="text-xs text-[#3B0D38]/65 mt-0.5">{summary}</p>}
            </div>
            {pendingDraftsCount > 1 && (
              <button
                type="button"
                disabled={savingAll}
                onClick={handleSaveAll}
                className="h-10 px-5 rounded-full bg-[#3B0D38] hover:bg-[#C2186A] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                {savingAll ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                Add All ({pendingDraftsCount})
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
                  className={`rounded-3xl border p-5 md:p-6 space-y-4 transition-colors ${
                    draft.saved ? 'bg-emerald-50/60 border-emerald-200' : 'bg-white border-[#3B0D38]/12'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 max-w-2xl">
                      <p className="text-xs text-[#3B0D38]/65">{draft.reasoning}</p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                        {unitProfit !== null && (
                          <span className="font-bold tabular-nums text-[#C2186A]">
                            Profit / unit: {formatPKR(unitProfit)}
                          </span>
                        )}
                        {draft.marketingHooks && draft.marketingHooks.length > 0 && (
                          <span className="text-[#3B0D38]/55">
                            Hooks: {draft.marketingHooks.join(' · ')}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {draft.saved ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                            <CheckCircle2 className="w-4 h-4" />
                            Live on Store
                          </span>
                          {draft.videoStatus && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C2186A]">
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              {draft.videoStatus}
                            </span>
                          )}
                          {draft.videoUrl && (
                            <a
                              href={draft.videoUrl}
                              download={`${draft.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)}-howto.${draft.videoUrl.endsWith('.mp4') ? 'mp4' : 'webm'}`}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#3B0D38] hover:bg-[#C2186A] text-white text-xs font-semibold whitespace-nowrap"
                            >
                              <Download className="w-3 h-3" />
                              Download Video
                            </a>
                          )}
                        </div>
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
                            onClick={() => handleSaveOne(draft)}
                            className="h-9 px-4 rounded-full bg-[#C2186A] hover:bg-[#9E1255] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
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
                      <label className="block text-[11px] font-semibold text-[#3B0D38]/75 mb-1">Product Title *</label>
                      <input
                        type="text"
                        disabled={draft.saved}
                        value={draft.title}
                        onChange={(e) => updateDraft(draft.localId, { title: e.target.value })}
                        className="w-full h-10 px-3 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A] disabled:opacity-60"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-[11px] font-semibold text-[#3B0D38]/75 mb-1">Category</label>
                      <select
                        disabled={draft.saved}
                        value={draft.categoryId}
                        onChange={(e) => updateDraft(draft.localId, { categoryId: Number(e.target.value) })}
                        className="w-full h-10 px-3 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-xs focus:outline-none focus:ring-2 focus:ring-[#C2186A] disabled:opacity-60"
                      >
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-[11px] font-semibold text-[#3B0D38]/75 mb-1">Supplier</label>
                      <select
                        disabled={draft.saved}
                        value={draft.supplierId}
                        onChange={(e) => updateDraft(draft.localId, { supplierId: e.target.value })}
                        className="w-full h-10 px-3 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-xs focus:outline-none focus:ring-2 focus:ring-[#C2186A] disabled:opacity-60"
                      >
                        <option value="">None</option>
                        {suppliers.map((s) => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                    </div>

                    <div className="md:col-span-3">
                      <label className="block text-[11px] font-semibold text-[#3B0D38]/75 mb-1">Supplier Cost (PKR)</label>
                      <input
                        type="number"
                        min={0}
                        step={1}
                        disabled={draft.saved}
                        value={draft.costInput}
                        onChange={(e) => updateDraft(draft.localId, { costInput: e.target.value })}
                        placeholder="Private"
                        className="w-full h-10 px-3 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C2186A] disabled:opacity-60"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-[11px] font-semibold text-[#3B0D38]/75 mb-1">
                        {draft.discountInput.trim() ? 'Crossed-Out MRP (PKR)' : 'Sale Price (PKR) *'}
                      </label>
                      <input
                        type="number"
                        min={1}
                        step={1}
                        disabled={draft.saved}
                        value={draft.priceInput}
                        onChange={(e) => updateDraft(draft.localId, { priceInput: e.target.value })}
                        className="w-full h-10 px-3 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C2186A] disabled:opacity-60"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-[11px] font-semibold text-[#C2186A] mb-1">
                        Final Sale Price (PKR)
                      </label>
                      <input
                        type="number"
                        min={1}
                        step={1}
                        disabled={draft.saved}
                        value={draft.discountInput}
                        onChange={(e) => updateDraft(draft.localId, { discountInput: e.target.value })}
                        placeholder="Optional"
                        className="w-full h-10 px-3 rounded-xl bg-[#FCE6F0]/35 border border-[#C2186A]/30 text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C2186A] disabled:opacity-60"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-[11px] font-semibold text-[#3B0D38]/75 mb-1">Stock *</label>
                      <input
                        type="number"
                        min={0}
                        step={1}
                        disabled={draft.saved}
                        value={draft.stockInput}
                        onChange={(e) => updateDraft(draft.localId, { stockInput: e.target.value })}
                        className="w-full h-10 px-3 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C2186A] disabled:opacity-60"
                      />
                    </div>

                    <div className="md:col-span-12">
                      <label className="block text-[11px] font-semibold text-[#3B0D38]/75 mb-1">Description</label>
                      <textarea
                        rows={2}
                        disabled={draft.saved}
                        value={draft.description}
                        onChange={(e) => updateDraft(draft.localId, { description: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A] disabled:opacity-60"
                      />
                    </div>
                  </div>

                  {/* Per-draft images & switches */}
                  <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[#3B0D38]/8">
                    <div className="flex flex-wrap items-center gap-2">
                      {draft.images.map((img, i) => (
                        <div
                          key={`${draft.localId}-${i}`}
                          className="relative group w-14 h-14 rounded-xl overflow-hidden border border-[#3B0D38]/15"
                        >
                          <SmartImage src={img} alt="" className="w-full h-full" />
                          <a
                            href={img}
                            download={`${draft.title.slice(0, 20).replace(/\s+/g, '-')}-${i + 1}.jpg`}
                            aria-label="Download photo"
                            className="absolute bottom-0.5 left-0.5 w-5 h-5 rounded-full bg-[#3B0D38]/85 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <Download className="w-2.5 h-2.5" />
                          </a>
                          {!draft.saved && (
                            <button
                              type="button"
                              aria-label="Remove draft photo"
                              onClick={() =>
                                updateDraft(draft.localId, {
                                  images: draft.images.filter((_, idx) => idx !== i),
                                })
                              }
                              className="absolute top-0 right-0 w-4 h-4 bg-[#280726]/85 text-white flex items-center justify-center cursor-pointer"
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>
                      ))}
                      {!draft.saved && (
                        <label className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#F4E9F1] hover:bg-[#FCE6F0] text-[#3B0D38] text-xs font-semibold cursor-pointer">
                          <ImagePlus className="w-3.5 h-3.5" />
                          Add Photo (+ Price Stamp)
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/gif"
                            multiple
                            onChange={(e) => handleDraftPhotoUpload(draft.localId, e)}
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>

                    <div className="flex items-center gap-4 text-xs font-medium text-[#3B0D38]">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={draft.saved}
                          checked={draft.isSeasonalPick}
                          onChange={(e) => updateDraft(draft.localId, { isSeasonalPick: e.target.checked })}
                          className="accent-[#C2186A]"
                        />
                        Seasonal Pick
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={draft.saved}
                          checked={draft.isActive}
                          onChange={(e) => updateDraft(draft.localId, { isActive: e.target.checked })}
                          className="accent-[#3B0D38]"
                        />
                        Show on Store
                      </label>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
