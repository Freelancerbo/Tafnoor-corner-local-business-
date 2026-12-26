import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  Film,
  FolderPlus,
  ImagePlus,
  Loader2,
  Minus,
  Plus,
  Search,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type { Category, Product, SupplierRecord } from '../../types';
import { formatPKR, safeUrl } from '../../lib/format';
import {
  VOICE_OPTIONS,
  generateAndUploadProductVideo,
  type TtsVoiceName,
  type VideoAspect,
  type VideoDurationSec,
} from '../../lib/videoGenerator';
import { SmartImage } from '../SmartImage';
import { VideoShareToolkit } from './VideoShareToolkit';

interface AdminProductsTabProps {
  token: string;
  products: Product[];
  categories: Category[];
  suppliers: SupplierRecord[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
  onOpenAiImporter?: () => void;
}

interface ProductFormState {
  id: number | null;
  title: string;
  description: string;
  categoryId: number;
  supplierId: string;
  price: string;
  discountPrice: string;
  costPrice: string;
  stock: string;
  images: string[];
  videoUrl: string;
  imageUrlInput: string;
  isSeasonalPick: boolean;
  limitedOfferEnabled: boolean;
  offerStart: string;
  offerEnd: string;
  isActive: boolean;
}

function toDatetimeLocal(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function AdminProductsTab({
  token,
  products,
  categories,
  suppliers,
  onRefresh,
  onToast,
  onOpenAiImporter,
}: AdminProductsTabProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [catManagerOpen, setCatManagerOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatImage, setNewCatImage] = useState('');
  const [catBusy, setCatBusy] = useState(false);
  const [catUploading, setCatUploading] = useState(false);
  const [catError, setCatError] = useState<string | null>(null);

  const [prodSearch, setProdSearch] = useState('');
  const [prodFilter, setProdFilter] = useState<'all' | 'low' | 'out' | 'seasonal' | 'offers' | 'hidden'>('all');
  const [quickBusyId, setQuickBusyId] = useState<number | null>(null);

  const [form, setForm] = useState<ProductFormState>({
    id: null,
    title: '',
    description: '',
    categoryId: categories[0]?.id || 0,
    supplierId: '',
    price: '',
    discountPrice: '',
    costPrice: '',
    stock: '1',
    images: [],
    videoUrl: '',
    imageUrlInput: '',
    isSeasonalPick: false,
    limitedOfferEnabled: false,
    offerStart: '',
    offerEnd: '',
    isActive: true,
  });
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  // Automatic & One-Click How-To-Use Video Studio
  const [autoVideoOnSave, setAutoVideoOnSave] = useState(true);
  const [videoDuration, setVideoDuration] = useState<VideoDurationSec>(15);
  const [videoAspect, setVideoAspect] = useState<VideoAspect>('9:16');
  const [voiceoverEnabled, setVoiceoverEnabled] = useState(true);
  const [voiceName, setVoiceName] = useState<TtsVoiceName>('Kore');
  const [videoBusyText, setVideoBusyText] = useState<string | null>(null);
  const [videoBusyPercent, setVideoBusyPercent] = useState(0);
  const [rowVideoBusyId, setRowVideoBusyId] = useState<number | null>(null);
  const [previewVideoProduct, setPreviewVideoProduct] = useState<Product | null>(null);

  const authHeaders = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };

  function openNewProduct() {
    setError(null);
    setForm({
      id: null,
      title: '',
      description: '',
      categoryId: categories[0]?.id || 0,
      supplierId: '',
      price: '',
      discountPrice: '',
      costPrice: '',
      stock: '10',
      images: [],
      videoUrl: '',
      imageUrlInput: '',
      isSeasonalPick: false,
      limitedOfferEnabled: false,
      offerStart: '',
      offerEnd: '',
      isActive: true,
    });
    setVideoBusyText(null);
    setFormOpen(true);
  }

  function openEditProduct(p: Product) {
    setError(null);
    setForm({
      id: p.id,
      title: p.title,
      description: p.description,
      categoryId: p.categoryId,
      supplierId: p.supplierId ? String(p.supplierId) : '',
      price: String(p.price),
      discountPrice: p.discountPrice ? String(p.discountPrice) : '',
      costPrice: p.costPrice !== null && p.costPrice !== undefined ? String(p.costPrice) : '',
      stock: String(p.stock),
      images: [...p.images],
      videoUrl: p.videoUrl || '',
      imageUrlInput: '',
      isSeasonalPick: p.isSeasonalPick,
      limitedOfferEnabled: p.limitedOfferEnabled,
      offerStart: toDatetimeLocal(p.offerStart),
      offerEnd: toDatetimeLocal(p.offerEnd),
      isActive: p.isActive,
    });
    setVideoBusyText(null);
    setFormOpen(true);
  }

  function openDuplicateProduct(p: Product) {
    setError(null);
    setForm({
      id: null,
      title: `${p.title} (Copy)`.slice(0, 140),
      description: p.description,
      categoryId: p.categoryId,
      supplierId: p.supplierId ? String(p.supplierId) : '',
      price: String(p.price),
      discountPrice: p.discountPrice ? String(p.discountPrice) : '',
      costPrice: p.costPrice !== null && p.costPrice !== undefined ? String(p.costPrice) : '',
      stock: String(p.stock),
      images: [...p.images],
      videoUrl: '',
      imageUrlInput: '',
      isSeasonalPick: p.isSeasonalPick,
      limitedOfferEnabled: false,
      offerStart: '',
      offerEnd: '',
      isActive: true,
    });
    setVideoBusyText(null);
    setFormOpen(true);
  }

  async function handleQuickPatch(p: Product, patch: { stock?: number; isActive?: boolean; isSeasonalPick?: boolean }, msg: string) {
    setQuickBusyId(p.id);
    try {
      const res = await fetch(`/api/admin/products/${p.id}/quick`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        onToast(data.error || 'Update failed.');
        return;
      }
      onToast(msg);
      await onRefresh();
    } finally {
      setQuickBusyId(null);
    }
  }

  async function handleCategoryPhotoUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCatUploading(true);
    setCatError(null);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed.');
      setNewCatImage(data.url as string);
      onToast('Category photo uploaded');
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setCatUploading(false);
      e.target.value = '';
    }
  }

  async function handleImageUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (form.images.length >= 8) {
      setError('Maximum 8 images per product.');
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed.');
      setForm((prev) => ({ ...prev, images: [...prev.images, data.url as string] }));
      onToast('Image uploaded');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  function addImageUrl() {
    const cleaned = safeUrl(form.imageUrlInput);
    if (!cleaned) {
      setError('Please enter a valid https:// image URL.');
      return;
    }
    if (form.images.length >= 8) {
      setError('Maximum 8 images per product.');
      return;
    }
    setError(null);
    setForm((prev) => ({
      ...prev,
      images: [...prev.images, cleaned],
      imageUrlInput: '',
    }));
  }

  async function handleSaveProduct(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const price = Number(form.price);
    const discountPrice = form.discountPrice.trim() ? Number(form.discountPrice) : null;
    const stock = Number(form.stock);

    if (!Number.isInteger(price) || price <= 0) {
      setError('Enter a valid whole-number price in PKR.');
      return;
    }
    if (discountPrice !== null && (!Number.isInteger(discountPrice) || discountPrice <= 0 || discountPrice >= price)) {
      setError('Discount price must be a whole number lower than the regular price.');
      return;
    }
    if (!Number.isInteger(stock) || stock < 0) {
      setError('Stock must be 0 or greater.');
      return;
    }

    const costPrice = form.costPrice.trim() ? Number(form.costPrice) : null;
    if (costPrice !== null && (!Number.isInteger(costPrice) || costPrice < 0)) {
      setError('Cost price must be 0 or a positive whole number.');
      return;
    }

    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      categoryId: Number(form.categoryId),
      supplierId: form.supplierId ? Number(form.supplierId) : null,
      price,
      discountPrice,
      costPrice,
      stock,
      images: form.images,
      videoUrl: form.videoUrl || '',
      isSeasonalPick: form.isSeasonalPick,
      limitedOfferEnabled: form.limitedOfferEnabled,
      offerStart: form.limitedOfferEnabled && form.offerStart ? new Date(form.offerStart).toISOString() : null,
      offerEnd: form.limitedOfferEnabled && form.offerEnd ? new Date(form.offerEnd).toISOString() : null,
      isActive: form.isActive,
    };

    const isCreatingNew = !form.id;
    const shouldAutoVideo = isCreatingNew && autoVideoOnSave && !form.videoUrl;

    setSaving(true);
    try {
      const url = form.id ? `/api/admin/products/${form.id}` : '/api/admin/products';
      const method = form.id ? 'PUT' : 'POST';
      const res = await fetch(url, { method, headers: authHeaders, body: JSON.stringify(payload) });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not save product.');
        return;
      }

      if (shouldAutoVideo && data.product?.id) {
        try {
          setVideoBusyText(`Creating ${videoDuration}s How-To video...`);
          setVideoBusyPercent(5);
          const vid = await generateAndUploadProductVideo({
            token,
            productId: Number(data.product.id),
            title: form.title.trim(),
            description: form.description.trim(),
            categoryName: categories.find((c) => c.id === Number(form.categoryId))?.name || 'Home Items',
            pricePkr: price,
            discountPricePkr: discountPrice,
            images: form.images,
            aspect: videoAspect,
            durationSeconds: videoDuration,
            voiceoverEnabled,
            voiceName,
            onProgress: (pct, stage) => {
              setVideoBusyPercent(pct);
              setVideoBusyText(stage);
            },
          });
          onToast(
            vid.voiceWarning
              ? `Product saved with video! Note: ${vid.voiceWarning}`
              : vid.hasVoiceover
              ? `Product added with AI Voice Reel (${vid.durationSeconds}s)!`
              : `Product added with ${vid.durationSeconds}s How-To video!`
          );
        } catch (vidErr) {
          onToast(
            vidErr instanceof Error
              ? `Product saved! Video skipped: ${vidErr.message}`
              : 'Product saved! Video could not be created right now.'
          );
        } finally {
          setVideoBusyText(null);
          setVideoBusyPercent(0);
        }
      } else {
        onToast(form.id ? 'Product updated' : 'Product added');
      }

      setFormOpen(false);
      await onRefresh();
    } catch {
      setError('Network error while saving product.');
    } finally {
      setSaving(false);
    }
  }

  async function handleGenerateVideoInsideModal() {
    setError(null);
    const price = Number(form.price);
    const discountPrice = form.discountPrice.trim() ? Number(form.discountPrice) : null;
    if (!form.title.trim() || !Number.isInteger(price) || price <= 0) {
      setError('Please enter Product Name and valid PKR Price first.');
      return;
    }
    try {
      setVideoBusyText(`Creating ${videoDuration}s How-To video...`);
      setVideoBusyPercent(5);
      const vid = await generateAndUploadProductVideo({
        token,
        productId: form.id || undefined,
        title: form.title.trim(),
        description: form.description.trim(),
        categoryName: categories.find((c) => c.id === Number(form.categoryId))?.name || 'Home Items',
        pricePkr: price,
        discountPricePkr: discountPrice && discountPrice > 0 && discountPrice < price ? discountPrice : null,
        images: form.images,
        aspect: videoAspect,
        durationSeconds: videoDuration,
        voiceoverEnabled,
        voiceName,
        onProgress: (pct, stage) => {
          setVideoBusyPercent(pct);
          setVideoBusyText(stage);
        },
      });
      setForm((prev) => ({ ...prev, videoUrl: vid.url }));
      onToast(
        vid.voiceWarning
          ? `Video ready! Note: ${vid.voiceWarning}`
          : vid.hasVoiceover
          ? `AI Voice Reel ready (${vid.durationSeconds}s)!`
          : `${vid.durationSeconds}s How-To video ready!`
      );
      if (form.id) await onRefresh();
    } catch (vidErr) {
      setError(vidErr instanceof Error ? vidErr.message : 'Could not create product video.');
    } finally {
      setVideoBusyText(null);
      setVideoBusyPercent(0);
    }
  }

  async function handleGenerateVideoForRow(p: Product) {
    setRowVideoBusyId(p.id);
    onToast(`Creating ${videoDuration}s How-To video for "${p.title}"...`);
    try {
      const vid = await generateAndUploadProductVideo({
        token,
        productId: p.id,
        title: p.title,
        description: p.description,
        categoryName: p.categoryName,
        pricePkr: p.price,
        discountPricePkr: p.discountPrice,
        images: p.images,
        aspect: videoAspect,
        durationSeconds: videoDuration,
        voiceoverEnabled,
        voiceName,
      });
      onToast(
        vid.voiceWarning
          ? `Video ready for "${p.title}" (no voice: ${vid.voiceWarning})`
          : vid.hasVoiceover
          ? `AI Voice Reel ready for "${p.title}"!`
          : `Video ready for "${p.title}"!`
      );
      await onRefresh();
      setPreviewVideoProduct({ ...p, videoUrl: vid.url });
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not create video.');
    } finally {
      setRowVideoBusyId(null);
    }
  }

  async function handleDeleteProduct(id: number) {
    try {
      const res = await fetch(`/api/admin/products/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || 'Could not delete product.');
        return;
      }
      setConfirmDeleteId(null);
      onToast('Product deleted');
      await onRefresh();
    } catch {
      onToast('Failed to delete product.');
    }
  }

  async function handleToggleSeasonal(p: Product) {
    await handleQuickPatch(
      p,
      { isSeasonalPick: !p.isSeasonalPick },
      !p.isSeasonalPick ? 'Added to Seasonal Picks' : 'Removed from Seasonal Picks'
    );
  }

  async function handleAddCategory(e: FormEvent) {
    e.preventDefault();
    setCatError(null);
    if (!newCatName.trim()) return;
    setCatBusy(true);
    try {
      const res = await fetch('/api/admin/categories', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          name: newCatName.trim(),
          imageUrl: newCatImage.trim(),
          sortOrder: categories.length + 1,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCatError(data.error || 'Could not add category.');
        return;
      }
      setNewCatName('');
      setNewCatImage('');
      onToast('Category added');
      await onRefresh();
    } finally {
      setCatBusy(false);
    }
  }

  async function handleDeleteCategory(id: number) {
    setCatError(null);
    const res = await fetch(`/api/admin/categories/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (!res.ok) {
      setCatError(data.error || 'Cannot delete category.');
      return;
    }
    onToast('Category deleted');
    await onRefresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#280726]">Products & Categories</h2>
          <p className="text-sm text-[#3B0D38]/65">
            {products.length} product(s) across {categories.length} categories
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onOpenAiImporter && (
            <button
              type="button"
              onClick={onOpenAiImporter}
              className="h-10 px-4 rounded-full bg-[#3B0D38] hover:bg-[#4F164B] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Wand2 className="w-4 h-4 text-[#F5A623]" />
              WhatsApp AI
            </button>
          )}
          <button
            type="button"
            onClick={() => setCatManagerOpen(true)}
            className="h-10 px-4 rounded-full border border-[#3B0D38]/20 text-xs font-semibold text-[#3B0D38] hover:bg-[#F4E9F1] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <FolderPlus className="w-4 h-4" />
            Categories
          </button>
          <button
            type="button"
            onClick={openNewProduct}
            className="h-10 px-4 rounded-full bg-[#C2186A] hover:bg-[#9E1255] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Product
          </button>
        </div>
      </div>

      {/* Quick Search & Filter Bar */}
      {products.length > 0 && (
        <div className="bg-white rounded-2xl border border-[#3B0D38]/10 p-4 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#3B0D38]/45 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={prodSearch}
              onChange={(e) => setProdSearch(e.target.value)}
              placeholder="Search products by title, category, or supplier..."
              className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/15 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
            />
          </div>
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'all', label: `All (${products.length})` },
                { id: 'low', label: `Low Stock (${products.filter((p) => p.stock > 0 && p.stock <= 5).length})` },
                { id: 'out', label: `Sold Out (${products.filter((p) => p.stock === 0).length})` },
                { id: 'seasonal', label: `Seasonal (${products.filter((p) => p.isSeasonalPick).length})` },
                { id: 'offers', label: `Offers (${products.filter((p) => p.isLimitedOfferActive).length})` },
                { id: 'hidden', label: `Hidden (${products.filter((p) => !p.isActive).length})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setProdFilter(f.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer tabular-nums transition-colors ${
                  prodFilter === f.id
                    ? 'bg-[#3B0D38] text-white'
                    : 'bg-[#FAF5F8] text-[#3B0D38]/75 hover:bg-[#FCE6F0]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Products Table / Cards */}
      {products.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#3B0D38]/10 p-12 text-center">
          <p className="font-display text-xl font-bold text-[#280726]">No products yet</p>
          <p className="text-sm text-[#3B0D38]/65 mt-1">
            Add your first product manually or paste a WhatsApp supplier message in WhatsApp AI.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2.5">
            {onOpenAiImporter && (
              <button
                type="button"
                onClick={onOpenAiImporter}
                className="h-10 px-5 rounded-full bg-[#3B0D38] text-white text-xs font-semibold hover:bg-[#4F164B] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Wand2 className="w-4 h-4 text-[#F5A623]" />
                Import From WhatsApp AI
              </button>
            )}
            <button
              type="button"
              onClick={openNewProduct}
              className="h-10 px-5 rounded-full bg-[#C2186A] text-white text-xs font-semibold hover:bg-[#9E1255] cursor-pointer"
            >
              Add First Product
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#3B0D38]/10 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-[#3B0D38]/10 text-xs text-[#3B0D38]/65 bg-[#FAF5F8]">
                <th className="py-3 px-4 font-semibold">Product</th>
                <th className="py-3 px-4 font-semibold">Category</th>
                <th className="py-3 px-4 font-semibold text-right">Price</th>
                <th className="py-3 px-4 font-semibold text-center">Quick Stock</th>
                <th className="py-3 px-4 font-semibold text-center">Seasonal</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#3B0D38]/8">
              {products
                .filter((p) => {
                  const q = prodSearch.trim().toLowerCase();
                  if (q) {
                    const hit =
                      p.title.toLowerCase().includes(q) ||
                      p.categoryName.toLowerCase().includes(q) ||
                      (p.supplierName || '').toLowerCase().includes(q);
                    if (!hit) return false;
                  }
                  if (prodFilter === 'low') return p.stock > 0 && p.stock <= 5;
                  if (prodFilter === 'out') return p.stock === 0;
                  if (prodFilter === 'seasonal') return p.isSeasonalPick;
                  if (prodFilter === 'offers') return p.isLimitedOfferActive;
                  if (prodFilter === 'hidden') return !p.isActive;
                  return true;
                })
                .map((p) => (
                <tr key={p.id} className={`hover:bg-[#FAF5F8]/60 ${!p.isActive ? 'opacity-65' : ''}`}>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3 min-w-[200px]">
                      <SmartImage
                        src={p.images[0]}
                        alt={p.title}
                        className="w-11 h-11 rounded-xl shrink-0 bg-[#F6EFF3]"
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-[#280726] truncate max-w-[220px]">{p.title}</p>
                        <p className="text-xs text-[#3B0D38]/55 truncate">
                          {p.isActive ? 'Visible' : 'Hidden'}
                          {p.costPrice !== null && p.costPrice !== undefined
                            ? ` · Profit ${formatPKR(p.effectivePrice - p.costPrice)}`
                            : ''}
                          {p.isLimitedOfferActive ? ' · Active Offer' : ''}
                          {p.supplierName ? ` · ${p.supplierName}` : ''}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-[#3B0D38]/80 whitespace-nowrap">{p.categoryName}</td>
                  <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap">
                    <span className="font-semibold text-[#280726]">{formatPKR(p.effectivePrice)}</span>
                    {p.hasDiscount && (
                      <span className="block text-xs text-[#3B0D38]/45 line-through">{formatPKR(p.price)}</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-center whitespace-nowrap">
                    <div className="inline-flex items-center gap-1 rounded-full border border-[#3B0D38]/15 bg-[#FCF9FA] px-1 py-0.5">
                      <button
                        type="button"
                        disabled={quickBusyId === p.id || p.stock <= 0}
                        aria-label={`Decrease stock for ${p.title}`}
                        onClick={() => handleQuickPatch(p, { stock: Math.max(0, p.stock - 1) }, `Stock set to ${Math.max(0, p.stock - 1)}`)}
                        className="w-6 h-6 rounded-full flex items-center justify-center text-[#3B0D38]/70 hover:bg-[#F4E9F1] disabled:opacity-35 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span
                        className={`min-w-[2.2rem] text-center text-xs font-bold tabular-nums ${
                          p.stock <= 0
                            ? 'text-[#9E1255]'
                            : p.stock <= 5
                            ? 'text-[#C97D06]'
                            : 'text-[#280726]'
                        }`}
                      >
                        {p.stock}
                      </span>
                      <button
                        type="button"
                        disabled={quickBusyId === p.id}
                        aria-label={`Increase stock for ${p.title}`}
                        onClick={() => handleQuickPatch(p, { stock: p.stock + 1 }, `Stock set to ${p.stock + 1}`)}
                        className="w-6 h-6 rounded-full flex items-center justify-center text-[#3B0D38]/70 hover:bg-[#F4E9F1] disabled:opacity-35 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-center">
                    <button
                      type="button"
                      disabled={quickBusyId === p.id}
                      onClick={() => handleToggleSeasonal(p)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                        p.isSeasonalPick
                          ? 'bg-[#FEF3D9] text-[#280726]'
                          : 'bg-[#F4E9F1] text-[#3B0D38]/55 hover:text-[#3B0D38]'
                      }`}
                    >
                      {p.isSeasonalPick ? 'Shown' : 'Off'}
                    </button>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-0.5">
                      {p.videoUrl ? (
                        <button
                          type="button"
                          onClick={() => setPreviewVideoProduct(p)}
                          title="Watch / Download How-To Video"
                          className="inline-flex items-center gap-1 px-2.5 py-1 mr-1 rounded-full bg-[#FCE6F0] text-[#9E1255] hover:bg-[#C2186A] hover:text-white text-[11px] font-semibold cursor-pointer transition-colors"
                        >
                          <Film className="w-3 h-3" />
                          Video / Share
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={rowVideoBusyId !== null}
                          onClick={() => handleGenerateVideoForRow(p)}
                          title={`Create ${videoDuration}s AI How-To Video`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 mr-1 rounded-full bg-[#F4E9F1] text-[#3B0D38] hover:bg-[#3B0D38] hover:text-white disabled:opacity-50 text-[11px] font-semibold cursor-pointer transition-colors"
                        >
                          {rowVideoBusyId === p.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Film className="w-3 h-3" />
                          )}
                          {rowVideoBusyId === p.id ? 'Making...' : 'Make Video'}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={quickBusyId === p.id}
                        aria-label={p.isActive ? `Hide ${p.title}` : `Show ${p.title}`}
                        onClick={() => handleQuickPatch(p, { isActive: !p.isActive }, p.isActive ? 'Product hidden from store' : 'Product visible on store')}
                        className="p-2 rounded-lg text-[#3B0D38]/65 hover:bg-[#F4E9F1] hover:text-[#3B0D38] cursor-pointer"
                      >
                        {p.isActive ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4 text-[#9E1255]" />}
                      </button>
                      <button
                        type="button"
                        aria-label={`Duplicate ${p.title}`}
                        onClick={() => openDuplicateProduct(p)}
                        className="p-2 rounded-lg text-[#3B0D38]/65 hover:bg-[#F4E9F1] hover:text-[#3B0D38] cursor-pointer"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Edit ${p.title}`}
                        onClick={() => openEditProduct(p)}
                        className="p-2 rounded-lg text-[#3B0D38]/70 hover:bg-[#F4E9F1] hover:text-[#3B0D38] cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      {confirmDeleteId === p.id ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteProduct(p.id)}
                          className="px-2.5 py-1 rounded-lg bg-[#C2186A] text-white text-xs font-semibold cursor-pointer"
                        >
                          Confirm
                        </button>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Delete ${p.title}`}
                          onClick={() => setConfirmDeleteId(p.id)}
                          className="p-2 rounded-lg text-[#3B0D38]/50 hover:bg-[#FCE6F0] hover:text-[#9E1255] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Product Add/Edit Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#280726]/55 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-[#FCF9FA] rounded-3xl shadow-2xl p-6">
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-display text-2xl font-bold text-[#280726]">
                {form.id ? 'Edit Product' : 'Add Product'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[#F4E9F1] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && (
              <div className="mb-4 flex items-start gap-2 rounded-xl bg-[#FCE6F0] text-[#9E1255] text-xs px-3.5 py-3">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSaveProduct} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#3B0D38] mb-1">Product Name *</label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full h-11 px-3.5 rounded-xl bg-white border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#3B0D38] mb-1">Category *</label>
                  <select
                    required
                    value={form.categoryId}
                    onChange={(e) => setForm({ ...form, categoryId: Number(e.target.value) })}
                    className="w-full h-11 px-3 rounded-xl bg-white border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#3B0D38] mb-1">Supplier (optional)</label>
                  <select
                    value={form.supplierId}
                    onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
                    className="w-full h-11 px-3 rounded-xl bg-white border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
                  >
                    <option value="">None</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#3B0D38] mb-1">Price (PKR) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    step={1}
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                    className="w-full h-11 px-3 rounded-xl bg-white border border-[#3B0D38]/20 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#3B0D38] mb-1">Discount (PKR)</label>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={form.discountPrice}
                    onChange={(e) => setForm({ ...form, discountPrice: e.target.value })}
                    placeholder="Optional"
                    className="w-full h-11 px-3 rounded-xl bg-white border border-[#3B0D38]/20 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#3B0D38] mb-1">Cost Price (PKR)</label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={form.costPrice}
                    onChange={(e) => setForm({ ...form, costPrice: e.target.value })}
                    placeholder="For profit"
                    className="w-full h-11 px-3 rounded-xl bg-white border border-[#3B0D38]/20 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#3B0D38] mb-1">Stock *</label>
                  <input
                    type="number"
                    required
                    min={0}
                    step={1}
                    value={form.stock}
                    onChange={(e) => setForm({ ...form, stock: e.target.value })}
                    className="w-full h-11 px-3 rounded-xl bg-white border border-[#3B0D38]/20 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
                  />
                </div>
              </div>

              {/* Live Profit Preview */}
              {(() => {
                const effPrice = form.discountPrice.trim() ? Number(form.discountPrice) : Number(form.price);
                const cost = form.costPrice.trim() ? Number(form.costPrice) : null;
                if (cost === null || !Number.isFinite(cost) || !Number.isFinite(effPrice) || effPrice <= 0) {
                  return null;
                }
                const profit = Math.round(effPrice - cost);
                const marginPct = Math.round((profit / effPrice) * 100);
                return (
                  <div className="rounded-xl bg-[#FAF3F7] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                    <span className="text-[#3B0D38]/75">
                      Live Margin Preview (at {formatPKR(effPrice)})
                    </span>
                    <span className={`font-bold ${profit >= 0 ? 'text-[#3B0D38]' : 'text-[#9E1255]'}`}>
                      Net Profit: {formatPKR(profit)} / unit ({marginPct}% margin)
                    </span>
                  </div>
                );
              })()}

              <div>
                <label className="block text-xs font-semibold text-[#3B0D38] mb-1">Description</label>
                <textarea
                  rows={3}
                  maxLength={2500}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Size, material, how it helps in daily life..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
                />
              </div>

              {/* Multiple Images */}
              <div className="space-y-2.5 p-4 rounded-2xl bg-white border border-[#3B0D38]/10">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#3B0D38]">Product Images ({form.images.length}/8)</span>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F4E9F1] hover:bg-[#FCE6F0] text-[#3B0D38] text-xs font-semibold cursor-pointer">
                    {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />}
                    Upload Photo
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={handleImageUpload}
                      disabled={uploading}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="flex gap-2">
                  <input
                    type="url"
                    value={form.imageUrlInput}
                    onChange={(e) => setForm({ ...form, imageUrlInput: e.target.value })}
                    placeholder="Or paste https:// image URL"
                    className="flex-1 h-9 px-3 rounded-lg bg-[#FCF9FA] border border-[#3B0D38]/15 text-xs focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
                  />
                  <button
                    type="button"
                    onClick={addImageUrl}
                    className="h-9 px-3.5 rounded-lg bg-[#3B0D38] text-white text-xs font-semibold hover:bg-[#C2186A] cursor-pointer"
                  >
                    Add URL
                  </button>
                </div>

                {form.images.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {form.images.map((img, i) => (
                      <div key={`${img}-${i}`} className="relative w-16 h-16 rounded-xl overflow-hidden border border-[#3B0D38]/15">
                        <SmartImage src={img} alt={`Preview ${i + 1}`} className="w-full h-full" />
                        <button
                          type="button"
                          aria-label="Remove image"
                          onClick={() => setForm((prev) => ({ ...prev, images: prev.images.filter((_, idx) => idx !== i) }))}
                          className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-[#280726]/80 text-white flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* AI How-To-Use Product Video Studio */}
              <div className="space-y-3 p-4 rounded-2xl bg-[#FAF5F8] border border-[#3B0D38]/12">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#280726]">
                      <Film className="w-4 h-4 text-[#C2186A]" />
                      AI &quot;How to Use&quot; Reel with Voiceover
                    </span>
                    <p className="text-[11px] text-[#3B0D38]/60">
                      Reads every caption out loud with AI voice — ready to download for Instagram, Facebook &amp; TikTok.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <select
                      value={videoDuration}
                      onChange={(e) => setVideoDuration(Number(e.target.value) as VideoDurationSec)}
                      className="h-8 px-2.5 rounded-lg bg-white border border-[#3B0D38]/20 font-semibold text-[#3B0D38]"
                    >
                      <option value={10}>10 sec</option>
                      <option value={15}>15 sec</option>
                      <option value={20}>20 sec</option>
                    </select>
                    <select
                      value={videoAspect}
                      onChange={(e) => setVideoAspect(e.target.value as VideoAspect)}
                      className="h-8 px-2.5 rounded-lg bg-white border border-[#3B0D38]/20 font-semibold text-[#3B0D38]"
                    >
                      <option value="9:16">9:16 Reel (IG/FB/TikTok)</option>
                      <option value="1:1">1:1 Square</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <label className="inline-flex items-center gap-2 font-semibold text-[#3B0D38] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={voiceoverEnabled}
                      onChange={(e) => setVoiceoverEnabled(e.target.checked)}
                      className="w-4 h-4 accent-[#C2186A]"
                    />
                    Include AI Voiceover (reads exact captions)
                  </label>
                  {voiceoverEnabled && (
                    <select
                      value={voiceName}
                      onChange={(e) => setVoiceName(e.target.value as TtsVoiceName)}
                      aria-label="Voiceover speaker voice"
                      className="h-8 px-2.5 rounded-lg bg-white border border-[#3B0D38]/20 font-semibold text-[#3B0D38]"
                    >
                      {VOICE_OPTIONS.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {!form.id && !form.videoUrl && (
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#3B0D38] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoVideoOnSave}
                      onChange={(e) => setAutoVideoOnSave(e.target.checked)}
                      className="w-4 h-4 accent-[#C2186A]"
                    />
                    Auto-create How-To Reel when I save this product
                  </label>
                )}

                {videoBusyText && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-[#C2186A]">
                      <span className="inline-flex items-center gap-1.5">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        {videoBusyText}
                      </span>
                      <span className="tabular-nums">{videoBusyPercent}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-white overflow-hidden">
                      <div
                        className="h-full bg-[#C2186A] transition-all duration-200"
                        style={{ width: `${videoBusyPercent}%` }}
                      />
                    </div>
                  </div>
                )}

                {form.videoUrl ? (
                  <div className="space-y-3 pt-1">
                    <div className="flex flex-wrap items-start gap-3">
                      <video
                        src={form.videoUrl}
                        controls
                        playsInline
                        className="w-28 h-44 rounded-xl bg-[#280726] object-cover border border-[#3B0D38]/15 shrink-0"
                      />
                      <div className="flex-1 min-w-[200px] space-y-2">
                        <VideoShareToolkit
                          compact
                          videoUrl={form.videoUrl}
                          title={form.title || 'Tafnoor Corner Product'}
                          pricePkr={Number(form.price) || 0}
                          discountPricePkr={form.discountPrice.trim() ? Number(form.discountPrice) : null}
                          categoryName={categories.find((c) => c.id === Number(form.categoryId))?.name}
                          onToast={onToast}
                        />
                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          <button
                            type="button"
                            disabled={Boolean(videoBusyText)}
                            onClick={handleGenerateVideoInsideModal}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#3B0D38]/20 hover:bg-[#F4E9F1] text-[#3B0D38] text-xs font-semibold cursor-pointer"
                          >
                            <Wand2 className="w-3.5 h-3.5 text-[#C2186A]" />
                            Regenerate ({videoDuration}s)
                          </button>
                          <button
                            type="button"
                            onClick={() => setForm((prev) => ({ ...prev, videoUrl: '' }))}
                            className="text-left text-xs font-medium text-[#9E1255] hover:underline cursor-pointer"
                          >
                            Remove video
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div>
                    <button
                      type="button"
                      disabled={Boolean(videoBusyText) || saving}
                      onClick={handleGenerateVideoInsideModal}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#3B0D38] hover:bg-[#C2186A] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Wand2 className="w-3.5 h-3.5 text-[#F5A623]" />
                      Generate {videoDuration}s AI Video Now
                    </button>
                  </div>
                )}
              </div>

              {/* Toggles */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-white border border-[#3B0D38]/10 cursor-pointer">
                  <span className="text-sm font-medium text-[#280726]">Show in Seasonal Picks</span>
                  <input
                    type="checkbox"
                    checked={form.isSeasonalPick}
                    onChange={(e) => setForm({ ...form, isSeasonalPick: e.target.checked })}
                    className="w-4 h-4 accent-[#C2186A]"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-white border border-[#3B0D38]/10 cursor-pointer">
                  <span className="text-sm font-medium text-[#280726]">Visible on Storefront</span>
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                    className="w-4 h-4 accent-[#3B0D38]"
                  />
                </label>
              </div>

              {/* Limited Time Offer */}
              <div className="p-4 rounded-2xl bg-white border border-[#3B0D38]/10 space-y-3">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <p className="text-sm font-semibold text-[#280726]">Limited Time Offer</p>
                    <p className="text-xs text-[#3B0D38]/60">Shows live countdown timer between start and end date.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={form.limitedOfferEnabled}
                    onChange={(e) => setForm({ ...form, limitedOfferEnabled: e.target.checked })}
                    className="w-4 h-4 accent-[#C2186A]"
                  />
                </label>

                {form.limitedOfferEnabled && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-xs font-semibold text-[#3B0D38] mb-1">Offer Start *</label>
                      <input
                        type="datetime-local"
                        required
                        value={form.offerStart}
                        onChange={(e) => setForm({ ...form, offerStart: e.target.value })}
                        className="w-full h-10 px-3 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-xs focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#3B0D38] mb-1">Offer End *</label>
                      <input
                        type="datetime-local"
                        required
                        value={form.offerEnd}
                        onChange={(e) => setForm({ ...form, offerEnd: e.target.value })}
                        className="w-full h-10 px-3 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-xs focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="h-11 px-5 rounded-full border border-[#3B0D38]/20 text-sm font-semibold text-[#3B0D38] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-11 px-6 rounded-full bg-[#C2186A] hover:bg-[#9E1255] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  {form.id ? 'Save Changes' : 'Add Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Categories Modal */}
      {catManagerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#280726]/55 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-[#FCF9FA] rounded-3xl shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-bold text-[#280726]">Manage Categories</h3>
              <button
                type="button"
                onClick={() => setCatManagerOpen(false)}
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[#F4E9F1] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {catError && (
              <div className="text-xs text-[#9E1255] bg-[#FCE6F0] rounded-xl px-3.5 py-2.5">{catError}</div>
            )}

            <form onSubmit={handleAddCategory} className="space-y-2.5">
              <input
                type="text"
                required
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="New category name (e.g., Ramadan Special)"
                className="w-full h-10 px-3.5 rounded-xl bg-white border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
              />
              <div className="flex gap-2">
                <input
                  type="url"
                  value={newCatImage}
                  onChange={(e) => setNewCatImage(e.target.value)}
                  placeholder="Optional image URL"
                  className="flex-1 h-10 px-3.5 rounded-xl bg-white border border-[#3B0D38]/20 text-xs focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
                />
                <label className="h-10 px-3 rounded-xl bg-[#F4E9F1] hover:bg-[#FCE6F0] text-[#3B0D38] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0">
                  {catUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={handleCategoryPhotoUpload}
                    disabled={catUploading}
                    className="hidden"
                  />
                </label>
                <button
                  type="submit"
                  disabled={catBusy || catUploading}
                  className="h-10 px-4 rounded-xl bg-[#3B0D38] text-white text-xs font-semibold hover:bg-[#C2186A] cursor-pointer"
                >
                  Add
                </button>
              </div>
            </form>

            <ul className="divide-y divide-[#3B0D38]/10 bg-white rounded-2xl border border-[#3B0D38]/10 max-h-64 overflow-y-auto">
              {categories.map((c) => (
                <li key={c.id} className="flex items-center justify-between px-3.5 py-2.5 text-sm">
                  <div>
                    <p className="font-semibold text-[#280726]">{c.name}</p>
                    <p className="text-xs text-[#3B0D38]/55 tabular-nums">{c.productCount || 0} products</p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete ${c.name}`}
                    onClick={() => handleDeleteCategory(c.id)}
                    className="p-2 text-[#3B0D38]/45 hover:text-[#9E1255] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Video Preview & Download Modal */}
      {previewVideoProduct && previewVideoProduct.videoUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#280726]/65 p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewVideoProduct(null);
          }}
        >
          <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-[#FCF9FA] rounded-3xl shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#C2186A]">How-to-Use Product Reel · Share &amp; Post</p>
                <h3 className="font-display text-lg font-bold text-[#280726] truncate">
                  {previewVideoProduct.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewVideoProduct(null)}
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[#F4E9F1] cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-2xl overflow-hidden bg-[#280726] max-h-[46vh] flex items-center justify-center">
              <video
                src={previewVideoProduct.videoUrl}
                controls
                playsInline
                autoPlay
                className="w-full max-h-[46vh] object-contain"
              />
            </div>

            <VideoShareToolkit
              videoUrl={previewVideoProduct.videoUrl}
              title={previewVideoProduct.title}
              slug={previewVideoProduct.slug}
              pricePkr={previewVideoProduct.price}
              discountPricePkr={previewVideoProduct.discountPrice}
              categoryName={previewVideoProduct.categoryName}
              onToast={onToast}
            />

            <div className="pt-1 border-t border-[#3B0D38]/10 flex justify-end">
              <button
                type="button"
                disabled={rowVideoBusyId !== null}
                onClick={() => {
                  const target = previewVideoProduct;
                  setPreviewVideoProduct(null);
                  handleGenerateVideoForRow(target);
                }}
                className="h-9 px-4 rounded-full border border-[#3B0D38]/20 text-xs font-semibold text-[#3B0D38] hover:bg-[#F4E9F1] cursor-pointer inline-flex items-center gap-1.5"
              >
                <Wand2 className="w-3.5 h-3.5 text-[#C2186A]" />
                Regenerate Video
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
