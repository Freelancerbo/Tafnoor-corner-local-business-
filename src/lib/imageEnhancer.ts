export interface HookOverlayOptions {
  autoEnhance: boolean;
  freeShipping: boolean;
  limitedOffer: boolean;
  bestQuality: boolean;
  priceStampPkr?: number | null;
  storeName?: string;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawHookBadge(
  ctx: CanvasRenderingContext2D,
  label: string,
  x: number,
  y: number,
  alignRight: boolean,
  bgColor: string,
  textColor: string,
  borderColor?: string
) {
  ctx.save();
  ctx.font = '700 28px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  const metrics = ctx.measureText(label);
  const padX = 22;
  const h = 52;
  const w = Math.ceil(metrics.width + padX * 2);
  const drawX = alignRight ? x - w : x;

  ctx.shadowColor = 'rgba(40, 7, 38, 0.28)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;

  drawRoundedRect(ctx, drawX, y, w, h, 26);
  ctx.fillStyle = bgColor;
  ctx.fill();

  ctx.shadowColor = 'transparent';
  if (borderColor) {
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  ctx.fillStyle = textColor;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(label, drawX + padX, y + h / 2 + 1);
  ctx.restore();
}

export async function enhanceProductImage(
  file: File,
  options: HookOverlayOptions
): Promise<File> {
  // Load image into HTMLImageElement safely via ObjectURL
  const objUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Could not read image "${file.name}".`));
      el.src = objUrl;
    });

    const SIZE = 960;
    const canvas = document.createElement('canvas');
    canvas.width = SIZE;
    canvas.height = SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas rendering is not supported in this browser.');
    }

    // Soft neutral studio backdrop behind image
    ctx.fillStyle = '#FCF9FA';
    ctx.fillRect(0, 0, SIZE, SIZE);

    // Smart cover-crop centered so every product card aligns uniformly
    const srcRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
    let sx = 0;
    let sy = 0;
    let sWidth = img.naturalWidth;
    let sHeight = img.naturalHeight;

    // Gentle crop only if extremely tall/wide; otherwise fit cleanly on clean studio frame
    if (srcRatio > 1.35 || srcRatio < 0.72) {
      const scale = Math.min(SIZE / img.naturalWidth, SIZE / img.naturalHeight) * 0.94;
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      const dx = (SIZE - dw) / 2;
      const dy = (SIZE - dh) / 2;
      ctx.save();
      if (options.autoEnhance) {
        ctx.filter = 'contrast(1.09) saturate(1.13) brightness(1.04)';
      }
      ctx.drawImage(img, dx, dy, dw, dh);
      ctx.restore();
    } else {
      if (srcRatio > 1) {
        sWidth = img.naturalHeight;
        sx = (img.naturalWidth - sWidth) / 2;
      } else if (srcRatio < 1) {
        sHeight = img.naturalWidth;
        sy = (img.naturalHeight - sHeight) / 2;
      }
      ctx.save();
      if (options.autoEnhance) {
        ctx.filter = 'contrast(1.09) saturate(1.13) brightness(1.04)';
      }
      ctx.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, SIZE, SIZE);
      ctx.restore();
    }

    // Crisp subtle bottom scrim when bottom badges are drawn so text pops clearly
    const hasBottomContent =
      options.bestQuality || (options.priceStampPkr && options.priceStampPkr > 0);
    if (hasBottomContent) {
      const grad = ctx.createLinearGradient(0, SIZE - 170, 0, SIZE);
      grad.addColorStop(0, 'rgba(40, 7, 38, 0)');
      grad.addColorStop(1, 'rgba(40, 7, 38, 0.42)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, SIZE - 170, SIZE, 170);
    }

    // Branded readable marketing hook badges
    const PAD = 30;
    if (options.freeShipping) {
      drawHookBadge(ctx, 'FREE SHIPPING', PAD, PAD, false, '#3B0D38', '#F5A623', '#F5A623');
    }
    if (options.limitedOffer) {
      drawHookBadge(ctx, 'LIMITED TIME OFFER', SIZE - PAD, PAD, true, '#C2186A', '#FFFFFF');
    }
    if (options.bestQuality) {
      drawHookBadge(ctx, 'BEST QUALITY', PAD, SIZE - PAD - 52, false, '#F5A623', '#280726');
    }
    if (options.priceStampPkr && options.priceStampPkr > 0) {
      const priceLabel = `PKR ${Math.round(options.priceStampPkr).toLocaleString('en-PK')}`;
      drawHookBadge(ctx, priceLabel, SIZE - PAD, SIZE - PAD - 52, true, '#FFFFFF', '#C2186A');
    }

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Failed to encode enhanced image.'))),
        'image/jpeg',
        0.88
      );
    });

    const baseName = file.name.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'product';
    return new File([blob], `${baseName}-enhanced.jpg`, { type: 'image/jpeg' });
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}
