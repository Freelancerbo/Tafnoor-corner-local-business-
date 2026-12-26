import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { UPLOADS_DIR } from './db.ts';

export interface AiCategoryOption {
  id: number;
  name: string;
}

export interface AiProductDraftRaw {
  title: string;
  description: string;
  categoryName: string;
  costPrice: number | null;
  suggestedPrice: number;
  suggestedDiscountPrice: number | null;
  suggestedStock: number;
  isSeasonalPick: boolean;
  reasoning: string;
  suggestedHooks?: string[];
}

export interface AiProductDraft extends AiProductDraftRaw {
  categoryId: number;
  images: string[];
  estimatedProfitPerUnit: number | null;
  marketingHooks: string[];
}

export interface PublicCatalogProduct {
  id: number;
  title: string;
  categoryName: string;
  effectivePrice: number;
  price: number;
  hasDiscount: boolean;
  stock: number;
  description: string;
}

const MIME_BY_EXT: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    const err = new Error(
      'GEMINI_API_KEY is not configured. Please attach your Gemini API key in Settings > Secrets.'
    ) as Error & { statusCode?: number };
    err.statusCode = 503;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

let cachedAudioAi: GoogleGenAI | null = null;
let cachedAudioKey = '';

function getAudioGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    const err = new Error(
      'GEMINI_API_KEY is not configured. Please attach your Gemini API key in Settings > Secrets.'
    ) as Error & { statusCode?: number };
    err.statusCode = 503;
    throw err;
  }
  if (!cachedAudioAi || cachedAudioKey !== apiKey) {
    cachedAudioKey = apiKey;
    cachedAudioAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAudioAi;
}

function loadLocalUploadAsBase64(imageUrl: string): { mimeType: string; data: string } | null {
  if (!imageUrl.startsWith('/api/uploads/')) return null;
  const filename = path.basename(imageUrl.slice('/api/uploads/'.length));
  if (!filename || filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
    return null;
  }
  const fullPath = path.resolve(UPLOADS_DIR, filename);
  const resolvedBase = path.resolve(UPLOADS_DIR) + path.sep;
  if (!fullPath.startsWith(resolvedBase) || !fs.existsSync(fullPath)) {
    return null;
  }
  const stat = fs.statSync(fullPath);
  if (stat.size <= 0 || stat.size > 4 * 1024 * 1024) {
    return null;
  }
  const ext = path.extname(filename).toLowerCase();
  const mimeType = MIME_BY_EXT[ext] || 'image/jpeg';
  const data = fs.readFileSync(fullPath).toString('base64');
  return { mimeType, data };
}

function cleanIntOrNull(val: unknown): number | null {
  if (typeof val !== 'number' || !Number.isFinite(val)) return null;
  const rounded = Math.round(val);
  return rounded >= 0 ? rounded : null;
}

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

async function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          const err = new Error(message) as Error & { statusCode?: number };
          err.statusCode = 504;
          reject(err);
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function parseWhatsappToProducts(params: {
  message: string;
  imageUrls: string[];
  categories: AiCategoryOption[];
  pricingMode?: 'fixed_pkr' | 'percent_margin';
  fixedMarkupPkr?: number;
  targetMarginPercent?: number;
  includeComparePrice?: boolean;
}): Promise<{ drafts: AiProductDraft[]; summary: string }> {
  const ai = getGeminiClient();
  const categoryNames = params.categories.map((c) => c.name);
  const fallbackCategory = params.categories[0] || { id: 1, name: 'Home Items' };
  const pricingMode = params.pricingMode || 'fixed_pkr';
  const fixedMarkupPkr = Math.max(0, Math.round(params.fixedMarkupPkr ?? 550));
  const targetMarginPercent = Math.max(5, Math.round(params.targetMarginPercent ?? 35));
  const includeComparePrice = params.includeComparePrice ?? true;

  const pricingRuleLine =
    pricingMode === 'fixed_pkr'
      ? `EXACT PKR MARKUP RULE: Extract the exact supplier wholesale price from the message into "costPrice". The final sale price in PKR MUST be costPrice + ${fixedMarkupPkr} PKR (example: if cost is 450, sale price is ${450 + fixedMarkupPkr}). Put this exact final sale price in "suggestedPrice" (or "suggestedDiscountPrice" if showing a higher crossed-out regular price).`
      : `TARGET MARGIN RULE: Factor in approximately ${targetMarginPercent}% profit margin plus typical COD/free delivery cushion in PKR.`;

  const systemInstruction = `You are a practical Pakistani e-commerce catalog assistant for "Tafnoor Corner" (Gujrat, Punjab, Pakistan).
The store sells home items, daily-use essentials, problem-solving gadgets, and seasonal picks (winter, summer, Ramadan, Eid, New Year 2027) in PKR ONLY with FREE Cash on Delivery across Pakistan.

Your job:
1. Carefully read the owner's pasted WhatsApp supplier message(s) (Urdu, Roman Urdu, or English) and examine any attached product photo(s).
2. Extract 1 or more distinct products found in the message/photos (if a message lists multiple items, create one draft per item; if only photos are provided, identify the product from the photo).
3. For each product:
   - "title": Clean, attractive customer-friendly product title (3 to 8 words, Title Case).
   - "description": Clear 2-3 sentence honest description highlighting practical household use, material/color/size mentioned, Free Delivery across Pakistan, and Cash on Delivery. Never invent fake warranties or fake review counts.
   - "categoryName": Choose the closest match from ONLY these existing store categories: ${categoryNames.join(', ')}.
   - "costPrice": EXACT wholesale cost per single piece in whole PKR from the message (if dozen rate is given, divide by 12). If completely missing, estimate a realistic Pakistani wholesale cost in PKR or return null.
   - ${pricingRuleLine}
   - "suggestedStock": Quantity mentioned in the message (whole number >= 1), or default 10 if unspecified.
   - "isSeasonalPick": true if best suited for Seasonal Picks (winter, summer, Ramadan, Eid, New Year, festive), otherwise false.
   - "suggestedHooks": 2 to 3 short catchy photo badge hooks chosen from: "Free Shipping", "Limited Time Offer", "Best Quality", "Cash on Delivery", "Hot Selling".
   - "reasoning": 1 concise Roman Urdu or English line explaining how cost and final PKR price were calculated.
4. Provide a short 1-sentence "summary".
Always reply strictly with JSON matching the schema.`;

  const inputBlocks: Array<
    { type: 'text'; text: string } | { type: 'image'; mime_type: string; data: string }
  > = [];

  // Send up to 6 photos for visual inspection (all uploaded URLs still attach to the draft)
  for (const url of params.imageUrls.slice(0, 6)) {
    const img = loadLocalUploadAsBase64(url);
    if (img) {
      inputBlocks.push({
        type: 'image',
        mime_type: img.mimeType,
        data: img.data,
      });
    }
  }

  const promptText = params.message.trim()
    ? `Currency: PKR ONLY (Pakistan)\nPricing mode: ${pricingMode === 'fixed_pkr' ? `Add exact +${fixedMarkupPkr} PKR to supplier price` : `${targetMarginPercent}% margin`}\nAvailable store categories: ${categoryNames.join(', ')}\nAttached photo count: ${params.imageUrls.length}\n\nWhatsApp Supplier Message:\n"""\n${params.message.trim()}\n"""`
    : `Currency: PKR ONLY (Pakistan)\nPricing mode: ${pricingMode === 'fixed_pkr' ? `Add exact +${fixedMarkupPkr} PKR to estimated wholesale price` : `${targetMarginPercent}% margin`}\nAvailable store categories: ${categoryNames.join(', ')}\nNo text message provided. Identify the product from the attached photo(s) and estimate realistic Pakistani PKR wholesale cost and sale price.`;

  inputBlocks.push({ type: 'text', text: promptText });

  const interaction = await withTimeout(
    ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      system_instruction: systemInstruction,
      input: inputBlocks,
      generation_config: { thinking_level: 'minimal' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
        type: 'object',
        properties: {
          summary: { type: 'string', description: 'Short summary of extracted products.' },
          drafts: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                description: { type: 'string' },
                categoryName: { type: 'string' },
                costPrice: { type: ['integer', 'null'] },
                suggestedPrice: { type: 'integer' },
                suggestedDiscountPrice: { type: ['integer', 'null'] },
                suggestedStock: { type: 'integer' },
                isSeasonalPick: { type: 'boolean' },
                suggestedHooks: {
                  type: 'array',
                  items: { type: 'string' },
                },
                reasoning: { type: 'string' },
              },
              required: [
                'title',
                'description',
                'categoryName',
                'costPrice',
                'suggestedPrice',
                'suggestedDiscountPrice',
                'suggestedStock',
                'isSeasonalPick',
                'reasoning',
              ],
            },
          },
        },
        required: ['summary', 'drafts'],
      },
    },
    }),
    30000,
    'AI product importer took too long. Please try again with a shorter message or fewer photos.'
  );

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('AI did not return a structured product response. Please try again.');
  }

  let parsed: { summary?: string; drafts?: AiProductDraftRaw[] };
  try {
    parsed = JSON.parse(stripCodeFences(rawText));
  } catch {
    throw new Error('AI response could not be parsed as JSON. Please retry with clearer text.');
  }

  const rawDrafts = Array.isArray(parsed.drafts) ? parsed.drafts : [];
  if (rawDrafts.length === 0) {
    throw new Error('No product could be identified from the message or photo.');
  }

  const validUploads = params.imageUrls.slice(0, 20);

  const drafts: AiProductDraft[] = rawDrafts.slice(0, 12).map((d, idx) => {
    const matchedCat =
      params.categories.find(
        (c) => c.name.toLowerCase() === String(d.categoryName || '').trim().toLowerCase()
      ) ||
      params.categories.find((c) =>
        String(d.categoryName || '').toLowerCase().includes(c.name.toLowerCase())
      ) ||
      fallbackCategory;

    const costPrice = cleanIntOrNull(d.costPrice);
    let suggestedPrice: number;
    let suggestedDiscountPrice: number | null = null;

    // Deterministic exact arithmetic for +550 PKR (or custom PKR) mode!
    if (pricingMode === 'fixed_pkr' && costPrice !== null) {
      const targetSalePrice = Math.max(50, costPrice + fixedMarkupPkr);
      if (includeComparePrice) {
        const cushion = Math.max(200, Math.round((targetSalePrice * 0.25) / 50) * 50);
        suggestedPrice = targetSalePrice + cushion;
        suggestedDiscountPrice = targetSalePrice;
      } else {
        suggestedPrice = targetSalePrice;
        suggestedDiscountPrice = null;
      }
    } else {
      const rawSuggestedPrice = cleanIntOrNull(d.suggestedPrice);
      suggestedPrice =
        rawSuggestedPrice && rawSuggestedPrice >= 50
          ? rawSuggestedPrice
          : costPrice !== null
          ? Math.max(100, Math.round((costPrice * (1 + targetMarginPercent / 100) + 250) / 10) * 10)
          : 950;
      suggestedDiscountPrice = cleanIntOrNull(d.suggestedDiscountPrice);
      if (
        suggestedDiscountPrice !== null &&
        (suggestedDiscountPrice <= 0 || suggestedDiscountPrice >= suggestedPrice)
      ) {
        suggestedDiscountPrice = null;
      }
    }

    const effectiveSellingPrice = suggestedDiscountPrice ?? suggestedPrice;
    const estimatedProfitPerUnit =
      costPrice !== null ? effectiveSellingPrice - costPrice : null;

    const stockRaw = cleanIntOrNull(d.suggestedStock);
    const suggestedStock = stockRaw && stockRaw >= 1 ? Math.min(stockRaw, 10000) : 10;

    // Single product gets up to 8 uploaded photos; multiple products distribute evenly
    const attachedImages =
      rawDrafts.length === 1
        ? validUploads.slice(0, 8)
        : validUploads[idx]
        ? [validUploads[idx]]
        : validUploads.length > 0
        ? [validUploads[0]]
        : [];

    const marketingHooks =
      Array.isArray(d.suggestedHooks) && d.suggestedHooks.length > 0
        ? d.suggestedHooks.slice(0, 3).map((h) => String(h).trim()).filter(Boolean)
        : ['Free Shipping', 'Limited Time Offer', 'Best Quality'];

    const exactReason =
      pricingMode === 'fixed_pkr' && costPrice !== null
        ? `Supplier PKR ${costPrice.toLocaleString('en-PK')} + PKR ${fixedMarkupPkr.toLocaleString('en-PK')} = Sale Price PKR ${effectiveSellingPrice.toLocaleString('en-PK')}.`
        : String(d.reasoning || '').trim().slice(0, 400);

    return {
      title: String(d.title || 'New Product').trim().slice(0, 140),
      description: String(d.description || '').trim().slice(0, 2500),
      categoryId: matchedCat.id,
      categoryName: matchedCat.name,
      costPrice,
      suggestedPrice,
      suggestedDiscountPrice,
      suggestedStock,
      isSeasonalPick: Boolean(d.isSeasonalPick),
      reasoning: exactReason,
      images: attachedImages,
      estimatedProfitPerUnit,
      marketingHooks,
    };
  });

  return {
    summary: String(parsed.summary || `Extracted ${drafts.length} product draft(s).`).slice(0, 300),
    drafts,
  };
}

export async function chatWithShopAssistant(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  catalog: PublicCatalogProduct[];
  storeName: string;
  whatsappDisplay: string;
  city: string;
}): Promise<{
  reply: string;
  recommendedProductIds: number[];
  suggestRequestItem: boolean;
}> {
  const ai = getGeminiClient();

  const compactCatalog = params.catalog.slice(0, 60).map((p) => ({
    id: p.id,
    title: p.title,
    category: p.categoryName,
    pricePkr: p.effectivePrice,
    oldPricePkr: p.hasDiscount ? p.price : undefined,
    stock: p.stock,
    summary: p.description.slice(0, 160),
  }));

  const systemInstruction = `You are the warm, helpful AI Shopping Assistant for "${params.storeName}" (${params.city}), a Pakistani online store selling home items, daily-use essentials, problem-solving gadgets, and seasonal picks.
Store facts (only state true facts):
- Currency: PKR (Pakistani Rupees) ONLY.
- Delivery: FREE Cash on Delivery across Pakistan. Dispatch from Gujrat, Punjab (1–2 days Gujrat area, 2–4 working days other major cities).
- WhatsApp support: ${params.whatsappDisplay}.
- No account signup needed to order.

Rules:
1. Reply warmly and concisely in the SAME language style as the customer (Roman Urdu, Urdu, or English).
2. Recommend ONLY real products that exist in the provided catalog JSON using their exact numeric "id" inside "recommendedProductIds" (max 4 IDs).
3. If the catalog is empty or does not have what the customer wants, be completely honest — never invent fake products, fake prices, or fake discounts! Set "suggestRequestItem": true and invite them to submit a request or message WhatsApp (${params.whatsappDisplay}).
4. Help customers compare prices, pick the right item for their household need, explain Free COD, and close orders warmly.
5. Keep replies brief, friendly, and easy to read on a phone (2–4 sentences max).`;

  const recentHistory = params.history
    .slice(-6)
    .map((h) => `${h.role === 'user' ? 'Customer' : 'Assistant'}: ${h.text.slice(0, 400)}`)
    .join('\n');

  const prompt = `Live In-Stock Catalog (ONLY recommend from these exact items):\n${JSON.stringify(compactCatalog)}\n\n${
    recentHistory ? `Recent Conversation:\n${recentHistory}\n\n` : ''
  }Customer Message: ${params.message.trim()}`;

  const interaction = await withTimeout(
    ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      system_instruction: systemInstruction,
      input: prompt,
      generation_config: { thinking_level: 'minimal' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            reply: { type: 'string' },
            recommendedProductIds: {
              type: 'array',
              items: { type: 'integer' },
            },
            suggestRequestItem: { type: 'boolean' },
          },
          required: ['reply', 'recommendedProductIds', 'suggestRequestItem'],
        },
      },
    }),
    20000,
    'AI assistant took too long to respond. Please try again or message us on WhatsApp.'
  );

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('Assistant did not return a response. Please try again.');
  }

  let parsed: {
    reply?: string;
    recommendedProductIds?: number[];
    suggestRequestItem?: boolean;
  };
  try {
    parsed = JSON.parse(stripCodeFences(rawText));
  } catch {
    // Graceful text extraction if model returned plain text
    parsed = {
      reply: rawText.slice(0, 1200),
      recommendedProductIds: [],
      suggestRequestItem: false,
    };
  }

  const allowedIds = new Set(params.catalog.map((p) => p.id));
  const cleanIds = Array.isArray(parsed.recommendedProductIds)
    ? Array.from(new Set(parsed.recommendedProductIds.filter((id) => allowedIds.has(id)))).slice(0, 4)
    : [];

  return {
    reply: String(parsed.reply || 'Assalam-o-Alaikum! Kaise madad kar sakta hoon?').trim().slice(0, 1200),
    recommendedProductIds: cleanIds,
    suggestRequestItem: Boolean(parsed.suggestRequestItem),
  };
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

export async function generateProductHowToScript(params: {
  title: string;
  description: string;
  categoryName: string;
  pricePkr: number;
  discountPricePkr: number | null;
  storeName: string;
  whatsappDisplay: string;
}): Promise<ProductVideoScript> {
  const ai = getGeminiClient();
  const effectivePrice =
    params.discountPricePkr && params.discountPricePkr < params.pricePkr
      ? params.discountPricePkr
      : params.pricePkr;

  const systemInstruction = `You are a punchy Pakistani social-media video scriptwriter for "${params.storeName}" (Gujrat, Pakistan).
Create a clear, practical 5-scene "How to Use" short reel video storyboard (for TikTok, Instagram Reels & Storefront) in easy Roman Urdu + simple English.

Rules:
- Exactly 5 scenes:
  1. Scene 1 (label: "INTRO"): Catchy hook explaining what problem this product solves.
  2. Scene 2 (label: "STEP 1"): Clear first step to set up or start using the product.
  3. Scene 3 (label: "STEP 2"): Clear main usage step so customers see how easy it is.
  4. Scene 4 (label: "STEP 3"): Final result, care tip, or handy daily benefit.
  5. Scene 5 (label: "ORDER NOW"): Urgency + Free Shipping + Cash on Delivery offer line.
- Every "headline" must be SHORT (2 to 5 words max, bold & readable on phone).
- Every "caption" must be SHORT (6 to 14 words max, easy Roman Urdu/English, NO fake warranties or fake reviews).
- Also include a crisp "ctaLine" mentioning PKR ${effectivePrice.toLocaleString('en-PK')} and Free Delivery.
Return strict JSON matching the schema.`;

  const prompt = `Product: ${params.title}
Category: ${params.categoryName}
Sale Price: PKR ${effectivePrice}
${params.discountPricePkr ? `Regular Price: PKR ${params.pricePkr}` : ''}
Details: ${params.description.slice(0, 600) || 'Practical everyday household item.'}
Store WhatsApp: ${params.whatsappDisplay}`;

  const interaction = await withTimeout(
    ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      system_instruction: systemInstruction,
      input: prompt,
      generation_config: { thinking_level: 'minimal' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            scenes: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  label: { type: 'string' },
                  headline: { type: 'string' },
                  caption: { type: 'string' },
                },
                required: ['label', 'headline', 'caption'],
              },
            },
            ctaLine: { type: 'string' },
          },
          required: ['scenes', 'ctaLine'],
        },
      },
    }),
    20000,
    'AI video script generator took too long. Please try again.'
  );

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('AI did not return a video script. Please try again.');
  }

  let parsed: { scenes?: ProductVideoScene[]; ctaLine?: string };
  try {
    parsed = JSON.parse(stripCodeFences(rawText));
  } catch {
    throw new Error('Could not parse AI video script JSON. Please retry.');
  }

  const rawScenes = Array.isArray(parsed.scenes) ? parsed.scenes : [];
  if (rawScenes.length < 3) {
    throw new Error('AI returned an incomplete video storyboard. Please try again.');
  }

  const cleanScenes: ProductVideoScene[] = rawScenes.slice(0, 5).map((s, idx) => ({
    label: String(s.label || (idx === 0 ? 'INTRO' : idx === 4 ? 'ORDER NOW' : `STEP ${idx}`)).trim().slice(0, 24),
    headline: String(s.headline || params.title).trim().slice(0, 54),
    caption: String(s.caption || '').trim().slice(0, 120),
  }));

  while (cleanScenes.length < 5) {
    cleanScenes.push({
      label: 'ORDER NOW',
      headline: `Only PKR ${effectivePrice.toLocaleString('en-PK')}`,
      caption: 'Free Cash on Delivery across Pakistan! Order now.',
    });
  }

  return {
    scenes: cleanScenes,
    ctaLine: String(parsed.ctaLine || `Order now at PKR ${effectivePrice.toLocaleString('en-PK')} · Free COD`).trim().slice(0, 90),
  };
}

export const ALLOWED_TTS_VOICES = ['Kore', 'Puck', 'Zephyr', 'Charon', 'Fenrir'] as const;
export type TtsVoiceName = (typeof ALLOWED_TTS_VOICES)[number];

export interface VoiceoverClip {
  sceneIndex: number;
  audioBase64: string;
  mimeType: string;
  spokenText: string;
}

async function synthesizeSingleSceneVoice(
  audioAi: GoogleGenAI,
  text: string,
  voice: TtsVoiceName,
  sceneIndex: number
): Promise<VoiceoverClip> {
  const spokenText = text.replace(/\s+/g, ' ').trim();
  const interaction = await withTimeout(
    audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: spokenText,
          annotations: [
            {
              type: 'speech_metadata',
              style:
                'Warm, energetic, friendly Pakistani shopping reel host. Clear crisp pronunciation suitable for Instagram Reels, Facebook Reels, and TikTok.',
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [{ language: 'en-US', voice }],
      },
      store: false,
    }),
    25000,
    `AI voiceover took too long on scene ${sceneIndex + 1}. Please try again.`
  );

  const audioBase64 = interaction?.output_audio?.data;
  if (!audioBase64 || typeof audioBase64 !== 'string') {
    throw new Error(`AI voiceover did not return audio for scene ${sceneIndex + 1}.`);
  }

  return {
    sceneIndex,
    audioBase64,
    mimeType: interaction?.output_audio?.mime_type || 'audio/wav',
    spokenText,
  };
}

export async function generateVideoVoiceoverClips(params: {
  scenes: Array<{ label: string; headline: string; caption: string }>;
  ctaLine: string;
  voice?: TtsVoiceName;
}): Promise<VoiceoverClip[]> {
  const audioAi = getAudioGeminiClient();
  const voice: TtsVoiceName =
    params.voice && ALLOWED_TTS_VOICES.includes(params.voice) ? params.voice : 'Kore';

  const scenes = params.scenes.slice(0, 5);
  const lastIdx = scenes.length - 1;

  // Build one smooth continuous narration matching the visible captions (1 API call instead of 5)
  const lines = scenes.map((scene, idx) => {
    const rawText =
      idx === lastIdx && params.ctaLine.trim()
        ? params.ctaLine.trim()
        : scene.caption.trim() || scene.headline.trim();
    const cleaned = rawText.replace(/·/g, ', ').replace(/\s+/g, ' ').trim();
    if (!cleaned) return '';
    return /[.!?]$/.test(cleaned) ? cleaned : `${cleaned}.`;
  }).filter(Boolean);

  const combinedText =
    lines.join('  ') || 'Order now with free cash on delivery across Pakistan.';

  const clip = await synthesizeSingleSceneVoice(audioAi, combinedText, voice, -1);
  return [clip];
}

export interface DropshippingAiInputItem {
  platform: 'hhc' | 'arabia';
  sku?: string;
  title?: string;
  description?: string;
  costPrice?: number | null;
  currency?: 'PKR' | 'AED' | 'SAR' | 'USD';
  stock?: number | null;
  category?: string;
  images?: string[];
  sourceUrl?: string;
  textSnippet?: string;
}

export interface DropshippingAiDraft extends AiProductDraft {
  sourcePlatform: 'hhc' | 'arabia';
  sourceSku: string;
  sourceUrl: string;
  sourceCurrency: 'PKR' | 'AED' | 'SAR' | 'USD';
  sourceCost: number | null;
  supplierId: number | null;
}

function normalizeSourceCurrency(
  raw: unknown,
  platform: 'hhc' | 'arabia'
): 'PKR' | 'AED' | 'SAR' | 'USD' {
  const s = String(raw || '').trim().toUpperCase();
  if (s === 'AED') return 'AED';
  if (s === 'SAR') return 'SAR';
  if (s === 'USD') return 'USD';
  if (s === 'PKR') return 'PKR';
  return platform === 'arabia' ? 'AED' : 'PKR';
}

function convertToPkr(
  amount: number,
  currency: 'PKR' | 'AED' | 'SAR' | 'USD',
  rates: { aedToPkr: number; sarToPkr: number; usdToPkr: number }
): number {
  if (currency === 'AED') return Math.round(amount * rates.aedToPkr);
  if (currency === 'SAR') return Math.round(amount * rates.sarToPkr);
  if (currency === 'USD') return Math.round(amount * rates.usdToPkr);
  return Math.round(amount);
}

export async function generateDropshippingListings(params: {
  platform: 'hhc' | 'arabia' | 'both';
  ownerCommand: string;
  pastedText?: string;
  fetchedItems?: DropshippingAiInputItem[];
  imageUrls?: string[];
  categories: AiCategoryOption[];
  pricingMode?: 'fixed_pkr' | 'percent_margin';
  fixedMarkupPkr?: number;
  targetMarginPercent?: number;
  includeComparePrice?: boolean;
  aedToPkrRate?: number;
  sarToPkrRate?: number;
  usdToPkrRate?: number;
}): Promise<{ drafts: DropshippingAiDraft[]; summary: string }> {
  const ai = getGeminiClient();
  const categoryNames = params.categories.map((c) => c.name);
  const fallbackCategory = params.categories[0] || { id: 1, name: 'Home Items' };
  const pricingMode = params.pricingMode || 'fixed_pkr';
  const fixedMarkupPkr = Math.max(0, Math.round(params.fixedMarkupPkr ?? 550));
  const targetMarginPercent = Math.max(5, Math.round(params.targetMarginPercent ?? 35));
  const includeComparePrice = params.includeComparePrice ?? true;
  const rates = {
    aedToPkr: Math.max(1, Number(params.aedToPkrRate ?? 76) || 76),
    sarToPkr: Math.max(1, Number(params.sarToPkrRate ?? 74) || 74),
    usdToPkr: Math.max(1, Number(params.usdToPkrRate ?? 278) || 278),
  };

  const fetched = (params.fetchedItems || []).slice(0, 12);
  const extraImages = (params.imageUrls || []).slice(0, 12);
  const defaultPlatform: 'hhc' | 'arabia' = params.platform === 'arabia' ? 'arabia' : 'hhc';

  const systemInstruction = `You are the Dropshipping AI Catalog Manager for "Tafnoor Corner" (Gujrat, Punjab, Pakistan).
The store sells in PKR ONLY with FREE Cash on Delivery across Pakistan, sourcing products from two partner platforms:
- "hhc" = HHC Dropshipping (typically PKR wholesale prices)
- "arabia" = Dropshipping Arabia (typically AED or SAR wholesale prices)

Your job:
1. Read the owner's command plus any fetched catalog items, product page metadata, or pasted supplier text.
2. Produce 1 to 12 clean, accurate store-ready product drafts matching the owner's instructions.
3. For each item:
   - "sourcePlatform": "hhc" or "arabia" (match the input item or platform context).
   - "sourceIndex": 0-based index matching the provided fetchedItems array if applicable, else -1.
   - "sourceSku": exact SKU/code if present, else "".
   - "title": catchy, trustworthy Pakistani e-commerce title (3 to 9 words, Title Case). Do not keep supplier IDs or spammy tags.
   - "description": honest, clear 2-3 sentence product description mentioning real features from the source data, practical home/daily use, Free Cash on Delivery across Pakistan. Never invent fake warranties, fake certifications, or fake review counts.
   - "categoryName": choose the BEST match ONLY from: ${categoryNames.join(', ')}.
   - "sourceCost": exact numeric wholesale cost from the source (can include decimals like 18.5). Use null if missing.
   - "sourceCurrency": "PKR", "AED", "SAR", or "USD" matching the wholesale price.
   - "suggestedStock": realistic whole number from source stock, or 15 if unspecified.
   - "isSeasonalPick": true if best suited for Seasonal Picks (winter, summer, Ramadan, Eid, festive), else false.
   - "suggestedHooks": 2 to 3 short badge hooks from: "Free Shipping", "Limited Time Offer", "Best Quality", "Cash on Delivery", "Hot Selling".
   - "reasoning": 1 concise Roman Urdu or English line explaining source platform, cost, and category fit.
4. Provide a concise 1-sentence "summary" in Roman Urdu or English.
NOTE: Final PKR conversion and margin arithmetic is verified deterministically by our server — focus on extracting exact sourceCost and sourceCurrency accurately!
Return strict JSON matching the schema.`;

  const compactItems = fetched.map((it, idx) => ({
    index: idx,
    platform: it.platform,
    sku: it.sku || '',
    title: it.title || '',
    description: (it.description || '').slice(0, 700),
    costPrice: it.costPrice ?? null,
    currency: it.currency || (it.platform === 'arabia' ? 'AED' : 'PKR'),
    stock: it.stock ?? null,
    category: it.category || '',
    sourceUrl: it.sourceUrl || '',
    pageTextExcerpt: (it.textSnippet || '').slice(0, 1400),
  }));

  const prompt = `Target Platform: ${params.platform.toUpperCase()}
Owner Command: ${params.ownerCommand.trim() || 'List these dropshipping products cleanly for my store with attractive titles and descriptions.'}
Available Store Categories: ${categoryNames.join(', ')}
Pricing Rule: ${pricingMode === 'fixed_pkr' ? `Add exact +${fixedMarkupPkr} PKR` : `${targetMarginPercent}% profit margin`} (AED=${rates.aedToPkr} PKR, SAR=${rates.sarToPkr} PKR, USD=${rates.usdToPkr} PKR)

${compactItems.length > 0 ? `Fetched Platform Items:\n${JSON.stringify(compactItems)}\n\n` : ''}${
    params.pastedText?.trim()
      ? `Pasted Supplier Text / Product Details:\n"""\n${params.pastedText.trim().slice(0, 6000)}\n"""`
      : ''
  }`;

  const interaction = await withTimeout(
    ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      system_instruction: systemInstruction,
      input: prompt,
      generation_config: { thinking_level: 'minimal' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string' },
            drafts: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  sourcePlatform: { type: 'string', enum: ['hhc', 'arabia'] },
                  sourceIndex: { type: 'integer' },
                  sourceSku: { type: 'string' },
                  title: { type: 'string' },
                  description: { type: 'string' },
                  categoryName: { type: 'string' },
                  sourceCost: { type: ['number', 'null'] },
                  sourceCurrency: { type: 'string', enum: ['PKR', 'AED', 'SAR', 'USD'] },
                  suggestedStock: { type: 'integer' },
                  isSeasonalPick: { type: 'boolean' },
                  suggestedHooks: {
                    type: 'array',
                    items: { type: 'string' },
                  },
                  reasoning: { type: 'string' },
                },
                required: [
                  'sourcePlatform',
                  'sourceIndex',
                  'sourceSku',
                  'title',
                  'description',
                  'categoryName',
                  'sourceCost',
                  'sourceCurrency',
                  'suggestedStock',
                  'isSeasonalPick',
                  'reasoning',
                ],
              },
            },
          },
          required: ['summary', 'drafts'],
        },
      },
    }),
    32000,
    'Dropshipping AI took too long to prepare listings. Please try fewer items at once.'
  );

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('Dropshipping AI did not return any drafts. Please try again.');
  }

  let parsed: {
    summary?: string;
    drafts?: Array<{
      sourcePlatform?: string;
      sourceIndex?: number;
      sourceSku?: string;
      title?: string;
      description?: string;
      categoryName?: string;
      sourceCost?: number | null;
      sourceCurrency?: string;
      suggestedStock?: number;
      isSeasonalPick?: boolean;
      suggestedHooks?: string[];
      reasoning?: string;
    }>;
  };
  try {
    parsed = JSON.parse(stripCodeFences(rawText));
  } catch {
    throw new Error('Dropshipping AI response could not be parsed. Please retry.');
  }

  const rawDrafts = Array.isArray(parsed.drafts) ? parsed.drafts : [];
  if (rawDrafts.length === 0) {
    throw new Error('No product could be extracted from the dropshipping input.');
  }

  const drafts: DropshippingAiDraft[] = rawDrafts.slice(0, 12).map((d, idx) => {
    const srcIdx =
      typeof d.sourceIndex === 'number' &&
      Number.isInteger(d.sourceIndex) &&
      d.sourceIndex >= 0 &&
      d.sourceIndex < fetched.length
        ? d.sourceIndex
        : fetched.length === 1
        ? 0
        : -1;
    const srcItem = srcIdx >= 0 ? fetched[srcIdx] : null;

    const sourcePlatform: 'hhc' | 'arabia' =
      d.sourcePlatform === 'arabia' || d.sourcePlatform === 'hhc'
        ? d.sourcePlatform
        : srcItem?.platform || defaultPlatform;

    const sourceCurrency = normalizeSourceCurrency(
      d.sourceCurrency || srcItem?.currency,
      sourcePlatform
    );

    const rawSourceCost =
      typeof d.sourceCost === 'number' && Number.isFinite(d.sourceCost) && d.sourceCost > 0
        ? Math.round(d.sourceCost * 100) / 100
        : srcItem?.costPrice ?? null;

    const costPricePkr =
      rawSourceCost !== null ? Math.max(0, convertToPkr(rawSourceCost, sourceCurrency, rates)) : null;

    let targetSalePrice: number;
    if (costPricePkr !== null && costPricePkr > 0) {
      if (pricingMode === 'fixed_pkr') {
        targetSalePrice = Math.max(50, costPricePkr + fixedMarkupPkr);
      } else {
        const computed = Math.round((costPricePkr * (1 + targetMarginPercent / 100)) / 10) * 10;
        targetSalePrice = Math.max(costPricePkr + 50, computed);
      }
    } else {
      targetSalePrice = 1250;
    }

    let suggestedPrice = targetSalePrice;
    let suggestedDiscountPrice: number | null = null;
    if (includeComparePrice) {
      const cushion = Math.max(250, Math.round((targetSalePrice * 0.25) / 50) * 50);
      suggestedPrice = targetSalePrice + cushion;
      suggestedDiscountPrice = targetSalePrice;
    }

    const effectiveSellingPrice = suggestedDiscountPrice ?? suggestedPrice;
    const estimatedProfitPerUnit =
      costPricePkr !== null ? effectiveSellingPrice - costPricePkr : null;

    const matchedCat =
      params.categories.find(
        (c) => c.name.toLowerCase() === String(d.categoryName || '').trim().toLowerCase()
      ) ||
      params.categories.find((c) =>
        String(d.categoryName || '').toLowerCase().includes(c.name.toLowerCase())
      ) ||
      fallbackCategory;

    const images = [
      ...(srcItem?.images || []),
      ...(rawDrafts.length === 1 ? extraImages : extraImages[idx] ? [extraImages[idx]] : []),
    ].slice(0, 8);

    const stockRaw = cleanIntOrNull(d.suggestedStock ?? srcItem?.stock ?? 15);
    const suggestedStock = stockRaw && stockRaw >= 1 ? Math.min(stockRaw, 10000) : 15;

    const platformLabel = sourcePlatform === 'hhc' ? 'HHC' : 'Arabia';
    const fxNote =
      rawSourceCost !== null && sourceCurrency !== 'PKR'
        ? `${sourceCurrency} ${rawSourceCost} → PKR ${costPricePkr?.toLocaleString('en-PK')}`
        : costPricePkr !== null
        ? `PKR ${costPricePkr.toLocaleString('en-PK')}`
        : 'Cost TBD';
    const marginNote =
      pricingMode === 'fixed_pkr'
        ? `+ PKR ${fixedMarkupPkr.toLocaleString('en-PK')}`
        : `+ ${targetMarginPercent}%`;

    const marketingHooks =
      Array.isArray(d.suggestedHooks) && d.suggestedHooks.length > 0
        ? d.suggestedHooks.slice(0, 3).map((h) => String(h).trim()).filter(Boolean)
        : ['Free Shipping', 'Cash on Delivery', 'Best Quality'];

    return {
      sourcePlatform,
      sourceSku: String(d.sourceSku || srcItem?.sku || '').trim().slice(0, 80),
      sourceUrl: String(srcItem?.sourceUrl || '').trim().slice(0, 500),
      sourceCurrency,
      sourceCost: rawSourceCost,
      supplierId: null,
      title: String(d.title || srcItem?.title || 'Dropshipping Product').trim().slice(0, 140),
      description: String(d.description || srcItem?.description || '').trim().slice(0, 2500),
      categoryId: matchedCat.id,
      categoryName: matchedCat.name,
      costPrice: costPricePkr,
      suggestedPrice,
      suggestedDiscountPrice,
      suggestedStock,
      isSeasonalPick: Boolean(d.isSeasonalPick),
      reasoning: `[${platformLabel}] ${fxNote} ${marginNote} = Sale PKR ${effectiveSellingPrice.toLocaleString('en-PK')}. ${String(d.reasoning || '').trim()}`.slice(0, 420),
      images,
      estimatedProfitPerUnit,
      marketingHooks,
    };
  });

  return {
    summary: String(
      parsed.summary || `Prepared ${drafts.length} dropshipping listing${drafts.length === 1 ? '' : 's'} ready for Tafnoor Corner.`
    ).slice(0, 300),
    drafts,
  };
}



