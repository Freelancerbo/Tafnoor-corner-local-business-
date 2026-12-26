import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Share2,
  ShieldCheck,
} from 'lucide-react';
import { formatPKR } from '../../lib/format';

interface VideoShareToolkitProps {
  videoUrl: string;
  title: string;
  slug?: string;
  pricePkr: number;
  discountPricePkr?: number | null;
  categoryName?: string;
  storeName?: string;
  whatsappDisplay?: string;
  onToast?: (msg: string) => void;
  compact?: boolean;
}

export function buildSocialCaption(params: {
  title: string;
  pricePkr: number;
  discountPricePkr?: number | null;
  categoryName?: string;
  storeName?: string;
  whatsappDisplay?: string;
}): string {
  const storeName = params.storeName || 'Tafnoor Corner';
  const whatsapp = params.whatsappDisplay || '03099709880';
  const effective =
    params.discountPricePkr && params.discountPricePkr > 0 && params.discountPricePkr < params.pricePkr
      ? params.discountPricePkr
      : params.pricePkr;
  const hasDiscount = effective < params.pricePkr;

  const lines = [
    `${params.title} — ab ${storeName} par!`,
    hasDiscount
      ? `Special Price: ${formatPKR(effective)} (Regular: ${formatPKR(params.pricePkr)})`
      : `Price: ${formatPKR(effective)}`,
    'Free Cash on Delivery across Pakistan (No Advance Payment!)',
    `Order on WhatsApp: ${whatsapp}`,
    'Quality Checked in Gujrat · 7-Day Damage Replacement',
    '',
    `#TafnoorCorner #PakistanShopping #CashOnDelivery #OnlineShoppingPakistan #Gujrat ${
      params.categoryName ? `#${params.categoryName.replace(/[^a-zA-Z0-9]/g, '')}` : '#HomeEssentials'
    } #ReelsPakistan #TikTokPakistan`,
  ];
  return lines.join('\n');
}

export function VideoShareToolkit({
  videoUrl,
  title,
  slug,
  pricePkr,
  discountPricePkr,
  categoryName,
  storeName = 'Tafnoor Corner',
  whatsappDisplay = '03099709880',
  onToast,
  compact = false,
}: VideoShareToolkitProps) {
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);

  const ext = videoUrl.toLowerCase().endsWith('.mp4') ? 'mp4' : 'webm';
  const fileName = `${(slug || title || 'tafnoor-product')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 28)}-reel.${ext}`;

  const caption = useMemo(
    () =>
      buildSocialCaption({
        title,
        pricePkr,
        discountPricePkr,
        categoryName,
        storeName,
        whatsappDisplay,
      }),
    [title, pricePkr, discountPricePkr, categoryName, storeName, whatsappDisplay]
  );

  async function copyCaption(silentLabel?: string) {
    try {
      await navigator.clipboard.writeText(caption);
      setCopied(true);
      onToast?.(silentLabel || 'Caption & hashtags copied!');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast?.('Could not copy caption automatically.');
    }
  }

  async function handleNativeShare() {
    setSharing(true);
    try {
      await navigator.clipboard.writeText(caption).catch(() => undefined);
      const res = await fetch(videoUrl);
      if (!res.ok) throw new Error('Could not load video file.');
      const blob = await res.blob();
      const file = new File([blob], fileName, { type: blob.type || `video/${ext}` });

      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        const shareData: ShareData = {
          title: `${title} — ${storeName}`,
          text: caption,
        };
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          shareData.files = [file];
        }
        await navigator.share(shareData);
        onToast?.('Shared! Choose Facebook, Instagram, or TikTok.');
      } else {
        onToast?.('Direct file share is best on phone browsers. Caption copied — use Download + Upload buttons below!');
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      onToast?.('Caption copied! Download the video and upload via the platform buttons below.');
    } finally {
      setSharing(false);
    }
  }

  return (
    <div className={`space-y-3 ${compact ? 'text-xs' : 'text-sm'}`}>
      {/* Primary Actions: Download + One-Tap Share */}
      <div className="flex flex-wrap items-center gap-2">
        <a
          href={videoUrl}
          download={fileName}
          className="h-9 px-4 rounded-full bg-[#220620] hover:bg-[#C2186A] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Download Video
        </a>

        <button
          type="button"
          disabled={sharing}
          onClick={handleNativeShare}
          className="h-9 px-4 rounded-full bg-[#C2186A] hover:bg-[#9E1255] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Share2 className="w-3.5 h-3.5" />
          {sharing ? 'Preparing...' : 'Share Video'}
        </button>

        <button
          type="button"
          onClick={() => copyCaption()}
          className="h-9 px-3.5 rounded-full bg-white border border-[#300B2E]/20 hover:bg-[#F3E9F0] text-[#220620] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-[#9E1255]" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Copied' : 'Copy Caption'}
        </button>
      </div>

      {/* Platform Quick-Post Buttons (auto-copy caption + open official creator studio) */}
      <div className="space-y-1.5">
        <p className="text-[11px] font-semibold text-[#300B2E]/65">
          Tap a platform (copies caption automatically &amp; opens upload page):
        </p>
        <div className="grid grid-cols-3 gap-2">
          <a
            href="https://www.facebook.com/reels/create"
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => copyCaption('Caption copied! Paste on Facebook Reels.')}
            className="h-9 px-2.5 rounded-xl bg-[#1877F2]/10 hover:bg-[#1877F2]/20 text-[#1877F2] text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap"
          >
            <span>Facebook</span>
            <ExternalLink className="w-3 h-3 shrink-0" />
          </a>

          <a
            href="https://www.instagram.com/"
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => copyCaption('Caption copied! Paste on Instagram Reels.')}
            className="h-9 px-2.5 rounded-xl bg-[#C2186A]/10 hover:bg-[#C2186A]/20 text-[#9E1255] text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap"
          >
            <span>Instagram</span>
            <ExternalLink className="w-3 h-3 shrink-0" />
          </a>

          <a
            href="https://www.tiktok.com/tiktokstudio/upload"
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => copyCaption('Caption copied! Paste on TikTok Studio.')}
            className="h-9 px-2.5 rounded-xl bg-[#220620]/8 hover:bg-[#220620]/15 text-[#220620] text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap"
          >
            <span>TikTok</span>
            <ExternalLink className="w-3 h-3 shrink-0" />
          </a>
        </div>
      </div>

      {/* Ready Caption Preview */}
      {!compact && (
        <div className="rounded-xl bg-white border border-[#300B2E]/12 p-3">
          <p className="text-[11px] font-semibold text-[#300B2E]/60 mb-1">Ready Caption &amp; Hashtags</p>
          <p className="text-[11px] text-[#220620]/80 whitespace-pre-line leading-relaxed max-h-28 overflow-y-auto">
            {caption}
          </p>
        </div>
      )}

      {/* Honest Account Security Note */}
      <p className="flex items-start gap-1.5 text-[11px] text-[#300B2E]/65 leading-snug bg-[#FAF0DB]/60 rounded-xl px-3 py-2 border border-[#B88628]/25">
        <ShieldCheck className="w-3.5 h-3.5 text-[#8C6214] shrink-0 mt-0.5" />
        <span>
          Kabhi bhi apna Facebook, Instagram ya TikTok password yahan ya kisi website mein save na karein. Direct auto-posting ke liye official Meta / TikTok OAuth connection use hoti hai.
        </span>
      </p>
    </div>
  );
}
