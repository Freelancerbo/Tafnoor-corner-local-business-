import type { ProductVideoScript } from '../types';

export type VideoAspect = '9:16' | '1:1';
export type VideoDurationSec = 10 | 15 | 20;
export type TtsVoiceName = 'Kore' | 'Puck' | 'Zephyr' | 'Charon' | 'Fenrir';

export const VOICE_OPTIONS: Array<{ id: TtsVoiceName; label: string }> = [
  { id: 'Kore', label: 'Female (Clear & Crisp)' },
  { id: 'Zephyr', label: 'Female (Warm & Friendly)' },
  { id: 'Puck', label: 'Male (Energetic Host)' },
  { id: 'Charon', label: 'Male (Deep & Calm)' },
];

export interface VoiceoverClip {
  /** -1 indicates a single continuous full-reel narration track; 0..4 maps to individual scene indexes */
  sceneIndex: number;
  audioBase64: string;
  mimeType: string;
  spokenText?: string;
}

export interface RenderProductVideoOptions {
  title: string;
  pricePkr: number;
  discountPricePkr: number | null;
  images: string[];
  script: ProductVideoScript;
  voiceClips?: VoiceoverClip[];
  storeName?: string;
  whatsappDisplay?: string;
  aspect?: VideoAspect;
  durationSeconds?: VideoDurationSec;
  onProgress?: (percent: number, stage: string) => void;
}

export interface RenderedVideoResult {
  blob: Blob;
  file: File;
  ext: 'webm' | 'mp4';
  mimeType: string;
  durationSeconds: number;
  hasVoiceover: boolean;
}

function getRecorderCandidates(withAudio: boolean): Array<{ mimeType: string; ext: 'webm' | 'mp4' }> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video recording is not supported in this browser. Please use Chrome, Edge, or Safari.');
  }
  const all: Array<{ mimeType: string; ext: 'webm' | 'mp4' }> = withAudio
    ? [
        { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
        { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
        { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
        { mimeType: 'video/mp4;codecs=avc1,mp4a.40.2', ext: 'mp4' },
        { mimeType: 'video/mp4', ext: 'mp4' },
        { mimeType: 'video/webm;codecs=vp9', ext: 'webm' },
        { mimeType: 'video/webm;codecs=vp8', ext: 'webm' },
        { mimeType: 'video/webm', ext: 'webm' },
      ]
    : [
        { mimeType: 'video/webm;codecs=vp9', ext: 'webm' },
        { mimeType: 'video/webm;codecs=vp8', ext: 'webm' },
        { mimeType: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
        { mimeType: 'video/mp4', ext: 'mp4' },
        { mimeType: 'video/webm', ext: 'webm' },
      ];

  const supported = all.filter((c) => {
    try {
      return MediaRecorder.isTypeSupported(c.mimeType);
    } catch {
      return false;
    }
  });
  return supported.length > 0 ? supported : [{ mimeType: '', ext: 'webm' }];
}

function createSafeMediaRecorder(
  stream: MediaStream,
  withAudio: boolean
): { recorder: MediaRecorder; mimeType: string; ext: 'webm' | 'mp4' } {
  const candidates = getRecorderCandidates(withAudio);
  let lastError: unknown = null;

  for (const cand of candidates) {
    try {
      const opts: MediaRecorderOptions = { videoBitsPerSecond: 2_000_000 };
      if (cand.mimeType) opts.mimeType = cand.mimeType;
      if (withAudio && cand.mimeType.includes('opus')) opts.audioBitsPerSecond = 128_000;
      if (withAudio && cand.mimeType.includes('mp4a')) opts.audioBitsPerSecond = 128_000;
      const recorder = new MediaRecorder(stream, opts);
      const actualMime = recorder.mimeType || cand.mimeType || 'video/webm';
      const actualExt: 'webm' | 'mp4' = actualMime.toLowerCase().includes('mp4') ? 'mp4' : 'webm';
      return { recorder, mimeType: actualMime, ext: actualExt };
    } catch (err) {
      lastError = err;
    }
  }

  // Final bare fallback (lets browser pick default codec)
  try {
    const recorder = new MediaRecorder(stream);
    const actualMime = recorder.mimeType || 'video/webm';
    const actualExt: 'webm' | 'mp4' = actualMime.toLowerCase().includes('mp4') ? 'mp4' : 'webm';
    return { recorder, mimeType: actualMime, ext: actualExt };
  } catch (err) {
    throw lastError instanceof Error
      ? lastError
      : err instanceof Error
      ? err
      : new Error('This browser could not start video recording.');
  }
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = window.atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function loadSafeImage(url: string): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 5000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img.naturalWidth > 0 ? img : null);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
  zoom: number,
  panX: number,
  panY: number
) {
  const imgRatio = img.naturalWidth / img.naturalHeight;
  const canvasRatio = w / h;
  let drawW = w;
  let drawH = h;
  if (imgRatio > canvasRatio) {
    drawH = h;
    drawW = h * imgRatio;
  } else {
    drawW = w;
    drawH = w / imgRatio;
  }
  const scaledW = drawW * zoom;
  const scaledH = drawH * zoom;
  const x = (w - scaledW) / 2 + panX;
  const y = (h - scaledH) / 2 + panY;
  ctx.drawImage(img, x, y, scaledW, scaledH);
}

function drawStudioBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, sceneIdx: number) {
  const grad = ctx.createLinearGradient(0, 0, w, h);
  if (sceneIdx % 2 === 0) {
    grad.addColorStop(0, '#300B2E');
    grad.addColorStop(0.55, '#631F5F');
    grad.addColorStop(1, '#220620');
  } else {
    grad.addColorStop(0, '#220620');
    grad.addColorStop(0.5, '#9E1255');
    grad.addColorStop(1, '#300B2E');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(w * 0.5, h * 0.36, 10, w * 0.5, h * 0.36, w * 0.72);
  glow.addColorStop(0, 'rgba(231, 191, 113, 0.26)');
  glow.addColorStop(1, 'rgba(231, 191, 113, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
}

function drawVoiceWaveBars(
  ctx: CanvasRenderingContext2D,
  x: number,
  centerY: number,
  elapsedMs: number,
  color: string
) {
  const barCount = 4;
  const barW = 4;
  const gap = 4;
  ctx.fillStyle = color;
  for (let i = 0; i < barCount; i += 1) {
    const phase = elapsedMs * 0.012 + i * 1.4;
    const h = 8 + Math.abs(Math.sin(phase)) * 14;
    drawRoundedRect(ctx, x + i * (barW + gap), centerY - h / 2, barW, h, 2);
    ctx.fill();
  }
}

export async function renderHowToProductVideo(
  options: RenderProductVideoOptions
): Promise<RenderedVideoResult> {
  const {
    title,
    pricePkr,
    discountPricePkr,
    images,
    script,
    voiceClips = [],
    storeName = 'Tafnoor Corner',
    whatsappDisplay = '03099709880',
    aspect = '9:16',
    durationSeconds = 15,
    onProgress,
  } = options;

  const width = 720;
  const height = aspect === '9:16' ? 1280 : 720;
  const isVertical = aspect === '9:16';

  onProgress?.(22, 'Preparing product visuals...');
  const uniqueUrls = Array.from(new Set(images.filter(Boolean))).slice(0, 6);
  const loadedRaw = await Promise.all(uniqueUrls.map((u) => loadSafeImage(u)));
  const loadedImages = loadedRaw.filter((img): img is HTMLImageElement => Boolean(img));

  const scenes = script.scenes.slice(0, 5);
  const sceneCount = Math.max(1, scenes.length);
  const fallbackSceneMs = (durationSeconds * 1000) / sceneCount;

  // Decode AI voiceover WAV buffer(s): supports either 1 continuous track (sceneIndex: -1) or per-scene tracks
  let audioCtx: AudioContext | null = null;
  let audioDest: MediaStreamAudioDestinationNode | null = null;
  let fullTrackBuffer: AudioBuffer | null = null;
  const decodedBuffers = new Map<number, AudioBuffer>();

  if (voiceClips.length > 0 && typeof window !== 'undefined') {
    const AudioCtxClass =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtxClass) {
      try {
        audioCtx = new AudioCtxClass();
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume().catch(() => undefined);
        }
        for (const clip of voiceClips) {
          try {
            const ab = base64ToArrayBuffer(clip.audioBase64);
            const buf = await audioCtx.decodeAudioData(ab.slice(0));
            if (clip.sceneIndex === -1) {
              fullTrackBuffer = buf;
            } else {
              decodedBuffers.set(clip.sceneIndex, buf);
            }
          } catch {
            // Skip malformed individual clip safely
          }
        }
        if (fullTrackBuffer || decodedBuffers.size > 0) {
          audioDest = audioCtx.createMediaStreamDestination();
        } else {
          await audioCtx.close().catch(() => undefined);
          audioCtx = null;
        }
      } catch {
        audioCtx = null;
        audioDest = null;
      }
    }
  }

  const hasVoiceover = Boolean(audioCtx && audioDest && (fullTrackBuffer || decodedBuffers.size > 0));

  // Sync scene timings to audio duration so captions & narration never cut off early
  const sceneDurationsMs: number[] = [];
  const sceneStartsMs: number[] = [];
  let runningMs = 0;

  if (fullTrackBuffer) {
    const totalAudioMs = Math.max(durationSeconds * 1000, Math.round(fullTrackBuffer.duration * 1000) + 600);
    const perScene = totalAudioMs / sceneCount;
    for (let i = 0; i < sceneCount; i += 1) {
      sceneStartsMs.push(runningMs);
      sceneDurationsMs.push(perScene);
      runningMs += perScene;
    }
  } else {
    for (let i = 0; i < sceneCount; i += 1) {
      const buf = decodedBuffers.get(i);
      const durMs = buf ? Math.max(2600, Math.round(buf.duration * 1000) + 450) : fallbackSceneMs;
      sceneStartsMs.push(runningMs);
      sceneDurationsMs.push(durMs);
      runningMs += durMs;
    }
  }

  const totalMs = Math.max(4000, runningMs);
  const actualDurationSeconds = Math.round(totalMs / 1000);

  const effectivePrice =
    discountPricePkr && discountPricePkr > 0 && discountPricePkr < pricePkr
      ? discountPricePkr
      : pricePkr;
  const hasDiscount = effectivePrice < pricePkr;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    if (audioCtx) await audioCtx.close().catch(() => undefined);
    throw new Error('Could not initialize video canvas.');
  }

  // Test stream creation cleanly
  const canvasStream = canvas.captureStream(25);
  const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
  if (audioDest) {
    combinedTracks.push(...audioDest.stream.getAudioTracks());
  }
  const combinedStream = new MediaStream(combinedTracks);

  const { recorder, mimeType, ext } = createSafeMediaRecorder(combinedStream, hasVoiceover);
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const recordingDone = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      const finalType = mimeType.split(';')[0] || `video/${ext}`;
      resolve(new Blob(chunks, { type: finalType }));
    };
    recorder.onerror = () => {
      reject(new Error('Video recording failed in this browser. Please try Chrome or Edge.'));
    };
  });

  const pad = isVertical ? 48 : 42;
  const findSceneAt = (elapsedMs: number): { sceneIdx: number; localT: number } => {
    for (let i = sceneCount - 1; i >= 0; i -= 1) {
      if (elapsedMs >= sceneStartsMs[i]) {
        const dur = sceneDurationsMs[i] || 1;
        return {
          sceneIdx: i,
          localT: Math.min(1, Math.max(0, (elapsedMs - sceneStartsMs[i]) / dur)),
        };
      }
    }
    return { sceneIdx: 0, localT: 0 };
  };

  const drawFrame = (elapsedMs: number) => {
    const clamped = Math.min(elapsedMs, totalMs - 1);
    const { sceneIdx, localT } = findSceneAt(clamped);
    const scene = scenes[sceneIdx];
    const isFinal = sceneIdx === sceneCount - 1;
    const activeBuf = decodedBuffers.get(sceneIdx);
    const isSpeakingNow = Boolean(
      (fullTrackBuffer && clamped < fullTrackBuffer.duration * 1000) ||
        (activeBuf && clamped - sceneStartsMs[sceneIdx] < activeBuf.duration * 1000)
    );

    ctx.clearRect(0, 0, width, height);
    drawStudioBackdrop(ctx, width, height, sceneIdx);

    // Draw background photo with smooth Ken Burns zoom/pan (never crash on tainted image)
    const img = loadedImages.length > 0 ? loadedImages[sceneIdx % loadedImages.length] : null;
    let drewPhoto = false;
    if (img) {
      try {
        const zoom = 1.03 + localT * 0.08;
        const panX = (sceneIdx % 2 === 0 ? 1 : -1) * (localT - 0.5) * 24;
        const panY = (localT - 0.5) * 12;
        ctx.save();
        drawCoverImage(ctx, img, width, height, zoom, panX, panY);
        ctx.restore();
        drewPhoto = true;
      } catch {
        drewPhoto = false;
      }
    }

    if (!drewPhoto) {
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      drawRoundedRect(ctx, width * 0.14, height * 0.22, width * 0.72, isVertical ? 460 : 280, 42);
      ctx.fill();
      ctx.fillStyle = '#E7BF71';
      ctx.font = `700 ${isVertical ? 88 : 64}px Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(storeName.slice(0, 1).toUpperCase(), width / 2, isVertical ? height * 0.35 : height * 0.34);
      ctx.fillStyle = 'rgba(255,255,255,0.94)';
      ctx.font = `700 ${isVertical ? 32 : 24}px system-ui, sans-serif`;
      const titleLines = wrapTextLines(ctx, title, width * 0.62, 2);
      titleLines.forEach((ln, i) => {
        ctx.fillText(ln, width / 2, height * 0.44 + i * 38);
      });
      ctx.restore();
    }

    // Top dark gradient scrim
    const topGrad = ctx.createLinearGradient(0, 0, 0, isVertical ? 190 : 120);
    topGrad.addColorStop(0, 'rgba(34,6,32,0.72)');
    topGrad.addColorStop(1, 'rgba(34,6,32,0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, width, isVertical ? 190 : 120);

    // Bottom deep-plum gradient scrim
    const bottomStart = isFinal ? height * 0.26 : height * (isVertical ? 0.46 : 0.36);
    const botGrad = ctx.createLinearGradient(0, bottomStart, 0, height);
    botGrad.addColorStop(0, 'rgba(34,6,32,0)');
    botGrad.addColorStop(0.36, 'rgba(34,6,32,0.78)');
    botGrad.addColorStop(1, 'rgba(34,6,32,0.97)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, bottomStart, width, height - bottomStart);

    // Soft crossfade dip at start of each scene
    if (localT < 0.1) {
      ctx.fillStyle = `rgba(34,6,32,${(1 - localT / 0.1) * 0.38})`;
      ctx.fillRect(0, 0, width, height);
    }

    // Top 5-segment progress bar
    const barY = isVertical ? 36 : 24;
    const barGap = 8;
    const totalBarW = width - pad * 2;
    const segW = (totalBarW - barGap * (sceneCount - 1)) / sceneCount;
    for (let i = 0; i < sceneCount; i += 1) {
      const sx = pad + i * (segW + barGap);
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      drawRoundedRect(ctx, sx, barY, segW, 6, 3);
      ctx.fill();
      const fillRatio = i < sceneIdx ? 1 : i === sceneIdx ? localT : 0;
      if (fillRatio > 0) {
        ctx.fillStyle = '#E7BF71';
        drawRoundedRect(ctx, sx, barY, Math.max(4, segW * fillRatio), 6, 3);
        ctx.fill();
      }
    }

    // Brand Pill (top-left)
    const pillY = barY + 24;
    ctx.font = '700 22px system-ui, -apple-system, sans-serif';
    const brandText = storeName;
    const brandW = ctx.measureText(brandText).width + 38;
    ctx.fillStyle = 'rgba(48,11,46,0.9)';
    drawRoundedRect(ctx, pad, pillY, brandW, 44, 22);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(brandText, pad + 19, pillY + 23);

    // Quality tag (top-right)
    const badgeText = 'CASH ON DELIVERY';
    ctx.font = '800 16px system-ui, -apple-system, sans-serif';
    const badgeW = ctx.measureText(badgeText).width + 28;
    ctx.fillStyle = '#E7BF71';
    drawRoundedRect(ctx, width - pad - badgeW, pillY, badgeW, 44, 22);
    ctx.fill();
    ctx.fillStyle = '#220620';
    ctx.textAlign = 'center';
    ctx.fillText(badgeText, width - pad - badgeW / 2, pillY + 23);

    // Content animation slide-up ease
    const ease = Math.min(1, localT / 0.14);
    const eased = 1 - Math.pow(1 - ease, 3);
    const slideOffset = (1 - eased) * 24;
    ctx.save();
    ctx.globalAlpha = 0.3 + eased * 0.7;
    ctx.translate(0, slideOffset);

    if (isFinal) {
      const centerX = width / 2;
      const baseY = isVertical ? height * 0.50 : height * 0.39;

      const offLabel = 'FREE DELIVERY ALL OVER PAKISTAN';
      ctx.font = '800 19px system-ui, -apple-system, sans-serif';
      const offW = Math.min(width - pad * 2, ctx.measureText(offLabel).width + 42);
      ctx.fillStyle = '#C2186A';
      drawRoundedRect(ctx, centerX - offW / 2, baseY - 10, offW, 46, 23);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(offLabel, centerX, baseY + 14);

      ctx.fillStyle = '#E7BF71';
      ctx.font = `800 ${isVertical ? 80 : 62}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(`PKR ${effectivePrice.toLocaleString('en-PK')}`, centerX, baseY + (isVertical ? 110 : 88));

      if (hasDiscount) {
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.font = `600 ${isVertical ? 32 : 24}px system-ui, -apple-system, sans-serif`;
        const oldStr = `PKR ${pricePkr.toLocaleString('en-PK')}`;
        ctx.fillText(oldStr, centerX, baseY + (isVertical ? 166 : 134));
        const ow = ctx.measureText(oldStr).width;
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(centerX - ow / 2 - 4, baseY + (isVertical ? 166 : 134));
        ctx.lineTo(centerX + ow / 2 + 4, baseY + (isVertical ? 166 : 134));
        ctx.stroke();
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 ${isVertical ? 32 : 24}px Georgia, serif`;
      const finLines = wrapTextLines(ctx, title, width - pad * 2, 2);
      finLines.forEach((ln, i) => {
        ctx.fillText(ln, centerX, baseY + (isVertical ? 230 : 178) + i * 38);
      });

      const spokenCta = (script.ctaLine || scene.caption || '').trim();
      let ctaBtnY = baseY + (isVertical ? 358 : 272);
      if (spokenCta) {
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        const ctaFontSize = isVertical ? 26 : 20;
        ctx.font = `600 ${ctaFontSize}px system-ui, -apple-system, sans-serif`;
        const ctaLines = wrapTextLines(ctx, spokenCta, width - pad * 2, 2);
        const startCtaY = baseY + (isVertical ? 316 : 236);
        ctaLines.forEach((ln, i) => {
          ctx.fillText(ln, centerX, startCtaY + i * (ctaFontSize * 1.3));
        });
        ctaBtnY = startCtaY + ctaLines.length * (ctaFontSize * 1.3) + (isVertical ? 40 : 26);
      }

      const ctaStr = `Order on WhatsApp: ${whatsappDisplay}`;
      ctx.font = `800 ${isVertical ? 24 : 20}px system-ui, -apple-system, sans-serif`;
      const ctaW = Math.min(width - pad * 2, ctx.measureText(ctaStr).width + 52);
      ctx.fillStyle = '#FFFFFF';
      drawRoundedRect(ctx, centerX - ctaW / 2, ctaBtnY, ctaW, 58, 29);
      ctx.fill();
      ctx.fillStyle = '#220620';
      ctx.fillText(ctaStr, centerX, ctaBtnY + 30);
    } else {
      const maxTextW = width - pad * 2;
      const headFontSize = isVertical ? 48 : 38;
      const capFontSize = isVertical ? 29 : 22;

      ctx.font = `700 ${headFontSize}px Georgia, serif`;
      const headLines = wrapTextLines(ctx, scene.headline, maxTextW, 2);

      ctx.font = `600 ${capFontSize}px system-ui, -apple-system, sans-serif`;
      const capLines = wrapTextLines(ctx, scene.caption, maxTextW, 3);

      const totalBlockH =
        48 + 20 + headLines.length * (headFontSize * 1.15) + 14 + capLines.length * (capFontSize * 1.34) + (isVertical ? 84 : 46);
      let cursorY = height - pad - totalBlockH;

      const lbl = scene.label.toUpperCase();
      ctx.font = '800 20px system-ui, -apple-system, sans-serif';
      const lblW = ctx.measureText(lbl).width + 36;
      ctx.fillStyle = sceneIdx === 0 ? '#E7BF71' : '#C2186A';
      drawRoundedRect(ctx, pad, cursorY, lblW, 44, 22);
      ctx.fill();
      ctx.fillStyle = sceneIdx === 0 ? '#220620' : '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(lbl, pad + lblW / 2, cursorY + 23);

      if (isSpeakingNow) {
        drawVoiceWaveBars(ctx, pad + lblW + 16, cursorY + 22, clamped, '#E7BF71');
      }

      cursorY += 66;

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 ${headFontSize}px Georgia, serif`;
      for (const ln of headLines) {
        ctx.fillText(ln, pad, cursorY);
        cursorY += headFontSize * 1.15;
      }

      cursorY += 14;

      ctx.fillStyle = 'rgba(255,255,255,0.96)';
      ctx.font = `600 ${capFontSize}px system-ui, -apple-system, sans-serif`;
      for (const ln of capLines) {
        ctx.fillText(ln, pad, cursorY);
        cursorY += capFontSize * 1.34;
      }

      const footY = height - pad - (isVertical ? 34 : 18);
      ctx.fillStyle = '#E7BF71';
      ctx.font = `800 ${isVertical ? 24 : 20}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(`PKR ${effectivePrice.toLocaleString('en-PK')}`, pad, footY);
      ctx.fillStyle = 'rgba(255,255,255,0.78)';
      ctx.textAlign = 'right';
      ctx.font = `600 ${isVertical ? 20 : 17}px system-ui, -apple-system, sans-serif`;
      ctx.fillText('FREE SHIPPING · COD', width - pad, footY);
    }

    ctx.restore();
  };

  // Paint initial frame before starting recorder so frame 0 is guaranteed valid
  drawFrame(0);
  recorder.start(250);
  const startTime = performance.now();

  // Schedule AI voiceover audio
  const scheduledSources: AudioBufferSourceNode[] = [];
  if (audioCtx && audioDest && hasVoiceover) {
    const baseAudioTime = audioCtx.currentTime + 0.08;
    if (fullTrackBuffer) {
      const src = audioCtx.createBufferSource();
      src.buffer = fullTrackBuffer;
      src.connect(audioDest);
      src.start(baseAudioTime);
      scheduledSources.push(src);
    } else {
      for (let i = 0; i < sceneCount; i += 1) {
        const buf = decodedBuffers.get(i);
        if (!buf) continue;
        const src = audioCtx.createBufferSource();
        src.buffer = buf;
        src.connect(audioDest);
        src.start(baseAudioTime + sceneStartsMs[i] / 1000);
        scheduledSources.push(src);
      }
    }
  }

  // Reliable timer pump (keeps rendering even if browser tab briefly loses focus)
  await new Promise<void>((resolve) => {
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      window.clearInterval(intervalId);
      for (const s of scheduledSources) {
        try {
          s.stop();
        } catch {
          // Already ended
        }
      }
      try {
        if (recorder.state !== 'inactive') recorder.stop();
      } catch {
        // Already stopped
      }
      resolve();
    };

    const intervalId = window.setInterval(() => {
      const elapsed = performance.now() - startTime;
      drawFrame(elapsed);
      const pct = Math.min(95, Math.round(25 + (elapsed / totalMs) * 70));
      onProgress?.(
        pct,
        hasVoiceover
          ? `Recording ${actualDurationSeconds}s Reel with AI Voice... ${pct}%`
          : `Rendering ${actualDurationSeconds}s How-To video... ${pct}%`
      );
      if (elapsed >= totalMs) {
        finish();
      }
    }, 40);
  });

  const blob = await recordingDone;
  combinedTracks.forEach((t) => {
    try {
      t.stop();
    } catch {
      // ignore
    }
  });
  if (audioCtx) {
    await audioCtx.close().catch(() => undefined);
  }

  if (!blob || blob.size < 1024) {
    throw new Error('Recorded video was empty. Please keep this tab open and try again.');
  }

  onProgress?.(97, 'Finalizing video file...');
  const safeSlug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'product';
  const file = new File([blob], `tafnoor-${safeSlug}-reel.${ext}`, {
    type: blob.type || `video/${ext}`,
  });

  return {
    blob,
    file,
    ext,
    mimeType,
    durationSeconds: actualDurationSeconds,
    hasVoiceover,
  };
}

export async function generateAndUploadProductVideo(params: {
  token: string;
  productId?: number;
  title: string;
  description: string;
  categoryName: string;
  pricePkr: number;
  discountPricePkr: number | null;
  images: string[];
  aspect?: VideoAspect;
  durationSeconds?: VideoDurationSec;
  voiceoverEnabled?: boolean;
  voiceName?: TtsVoiceName;
  onProgress?: (percent: number, stage: string) => void;
}): Promise<{
  url: string;
  script: ProductVideoScript;
  durationSeconds: number;
  hasVoiceover: boolean;
  voiceWarning?: string;
}> {
  const {
    token,
    productId,
    title,
    description,
    categoryName,
    pricePkr,
    discountPricePkr,
    images,
    aspect = '9:16',
    durationSeconds = 15,
    voiceoverEnabled = true,
    voiceName = 'Kore',
    onProgress,
  } = params;

  onProgress?.(5, 'AI writing How-To-Use script...');
  const scriptRes = await fetch('/api/admin/ai/video-script', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title,
      description,
      categoryName,
      pricePkr,
      discountPricePkr,
    }),
  });
  const scriptData = await scriptRes.json().catch(() => ({}));
  if (!scriptRes.ok || !scriptData.script) {
    throw new Error(scriptData.error || 'Could not generate AI video script.');
  }

  const script = scriptData.script as ProductVideoScript;
  let voiceClips: VoiceoverClip[] = [];
  let voiceWarning: string | undefined;

  if (voiceoverEnabled) {
    onProgress?.(14, 'AI recording voiceover (1 combined call)...');
    const ac = new AbortController();
    const timeoutId = window.setTimeout(() => ac.abort(), 20000);
    try {
      const voRes = await fetch('/api/admin/ai/video-voiceover', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          scenes: script.scenes,
          ctaLine: script.ctaLine,
          voice: voiceName,
        }),
        signal: ac.signal,
      });
      const voData = await voRes.json().catch(() => ({}));
      if (voRes.ok && Array.isArray(voData.clips) && voData.clips.length > 0) {
        voiceClips = voData.clips as VoiceoverClip[];
      } else if (voRes.status === 429) {
        voiceWarning = 'Daily AI voice quota reached — video created cleanly with captions & animation.';
      } else {
        voiceWarning = voData.error || 'AI voiceover unavailable right now; video saved cleanly with captions.';
      }
    } catch {
      voiceWarning = 'AI voiceover timed out; video saved cleanly with captions & animation.';
    } finally {
      window.clearTimeout(timeoutId);
    }
  }

  const rendered = await renderHowToProductVideo({
    title,
    pricePkr,
    discountPricePkr,
    images,
    script,
    voiceClips,
    aspect,
    durationSeconds,
    onProgress,
  });

  onProgress?.(98, 'Uploading video to store...');
  const fd = new FormData();
  fd.append('video', rendered.file);
  const upRes = await fetch('/api/admin/upload-video', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: fd,
  });
  const upData = await upRes.json().catch(() => ({}));
  if (!upRes.ok || !upData.url) {
    throw new Error(upData.error || 'Could not upload generated video.');
  }

  const videoUrl = upData.url as string;

  if (productId && productId > 0) {
    const patchRes = await fetch(`/api/admin/products/${productId}/video`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ videoUrl }),
    });
    if (!patchRes.ok) {
      const pErr = await patchRes.json().catch(() => ({}));
      throw new Error(pErr.error || 'Video uploaded but could not attach to product.');
    }
  }

  onProgress?.(100, rendered.hasVoiceover ? 'Video with AI voice ready!' : 'Video ready!');
  return {
    url: videoUrl,
    script,
    durationSeconds: rendered.durationSeconds,
    hasVoiceover: rendered.hasVoiceover,
    voiceWarning,
  };
}
