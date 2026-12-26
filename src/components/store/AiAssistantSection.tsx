import { useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  MessageCircle,
  MessageSquarePlus,
  Send,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import type { Product, StoreSettings } from '../../types';
import { buildWhatsAppUrl, formatPKR } from '../../lib/format';
import { SmartImage } from '../SmartImage';

interface AiAssistantSectionProps {
  settings: StoreSettings;
  onSelectProduct: (p: Product) => void;
  onAddToCart: (p: Product, qty?: number) => void;
  onRequestItem: () => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  products?: Product[];
  suggestRequestItem?: boolean;
}

const QUICK_PROMPTS = [
  'Under PKR 1,500 home items dikhao',
  'Kitchen ke liye koi useful product hai?',
  'Delivery kitne din me hoti hai?',
  'Winter seasonal items kya available hain?',
];

export function AiAssistantSection({
  settings,
  onSelectProduct,
  onAddToCart,
  onRequestItem,
}: AiAssistantSectionProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: `Assalam-o-Alaikum! Welcome to ${settings.storeName} (${settings.city}). Mujh se kisi bhi product, PKR price, Free Cash on Delivery, ya home problem ka solution poochein — main aapko real stock items dikha kar order me madad karoon ga.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  async function sendPrompt(textToSend: string, appendUser = true) {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;

    setError(null);
    setLastFailedPrompt(null);
    const historyPayload = messages.slice(-6).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    if (appendUser) {
      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: trimmed,
      };
      setMessages((prev) => [...prev, userMsg]);
      setInput('');
    }
    setLoading(true);
    window.setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }), 50);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 25000);

    try {
      const res = await fetch('/api/ai/shop-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: historyPayload,
        }),
        signal: controller.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not reach AI helper right now.');
        setLastFailedPrompt(trimmed);
        return;
      }

      const aiMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: data.reply || 'Assalam-o-Alaikum! Kaise madad kar sakta hoon?',
        products: Array.isArray(data.products) ? (data.products as Product[]) : [],
        suggestRequestItem: Boolean(data.suggestRequestItem),
      };
      setMessages((prev) => [...prev, aiMsg]);
      window.setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }), 60);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setError('Response took too long. Please tap Retry or message us on WhatsApp.');
      } else {
        setError('Network error. Please try again or message us on WhatsApp.');
      }
      setLastFailedPrompt(trimmed);
    } finally {
      window.clearTimeout(timeoutId);
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    sendPrompt(input);
  }

  const waUrl = buildWhatsAppUrl(
    settings.whatsappLink,
    `Assalam-o-Alaikum ${settings.storeName}! Mujhe shopping me help chahiye.`
  );

  return (
    <section className="max-w-4xl mx-auto px-4 md:px-8 py-8 md:py-12 space-y-6 animate-settle">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C2186A] mb-1">
            <Sparkles className="w-3.5 h-3.5" />
            Smart Shopping Helper
          </p>
          <h1 className="font-display text-3xl md:text-4xl font-bold text-[#280726]">
            AI Shopping Assistant
          </h1>
          <p className="text-sm text-[#3B0D38]/70 mt-1">
            Urdu, Roman Urdu ya English me baat karein — PKR prices, Free COD, aur real stock items foran dhoondein.
          </p>
        </div>

        <a
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="h-10 px-4 rounded-full border border-[#3B0D38]/20 text-xs font-semibold text-[#3B0D38] hover:bg-[#F4E9F1] inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto"
        >
          <MessageCircle className="w-4 h-4 text-[#C2186A]" />
          WhatsApp ({settings.whatsappDisplay})
        </a>
      </div>

      {/* Quick Starter Chips */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading}
            onClick={() => sendPrompt(q)}
            className="px-3.5 py-2 rounded-full bg-[#FAF3F7] border border-[#3B0D38]/12 hover:border-[#C2186A]/45 text-xs font-medium text-[#3B0D38] whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Chat Panel */}
      <div className="bg-white rounded-3xl border border-[#3B0D38]/12 shadow-sm overflow-hidden flex flex-col min-h-[420px] max-h-[68vh]">
        <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-5">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'} space-y-2.5`}
            >
              <div
                className={`max-w-[88%] md:max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                  m.role === 'user'
                    ? 'bg-[#3B0D38] text-white rounded-br-sm'
                    : 'bg-[#FAF5F8] text-[#280726] border border-[#3B0D38]/10 rounded-bl-sm'
                }`}
              >
                {m.text}
              </div>

              {/* Real Stock Recommended Products */}
              {m.products && m.products.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-2xl">
                  {m.products.map((prod) => (
                    <article
                      key={prod.id}
                      className="flex items-center gap-3 p-2.5 rounded-2xl bg-white border border-[#3B0D38]/12 card-lift"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectProduct(prod)}
                        className="w-16 h-16 rounded-xl overflow-hidden bg-[#F6EFF3] shrink-0 cursor-pointer"
                      >
                        <SmartImage
                          src={prod.images[0]}
                          alt={prod.title}
                          fallbackLabel={prod.title}
                          className="w-full h-full"
                        />
                      </button>
                      <div className="flex-1 min-w-0">
                        <button
                          type="button"
                          onClick={() => onSelectProduct(prod)}
                          className="text-left text-xs font-bold text-[#280726] hover:text-[#C2186A] line-clamp-1 cursor-pointer"
                        >
                          {prod.title}
                        </button>
                        <div className="flex items-baseline gap-1.5 mt-0.5 tabular-nums">
                          <span className="text-sm font-bold text-[#C2186A]">
                            {formatPKR(prod.effectivePrice)}
                          </span>
                          {prod.hasDiscount && (
                            <span className="text-[11px] text-[#3B0D38]/40 line-through">
                              {formatPKR(prod.price)}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={prod.stock <= 0}
                          onClick={() => onAddToCart(prod, 1)}
                          className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#3B0D38] hover:bg-[#C2186A] disabled:bg-stone-200 text-white disabled:text-stone-500 text-[11px] font-semibold cursor-pointer"
                        >
                          <ShoppingBag className="w-3 h-3" />
                          {prod.stock <= 0 ? 'Sold Out' : 'Add to Cart'}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}

              {m.suggestRequestItem && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onRequestItem}
                    className="h-9 px-4 rounded-full bg-[#C2186A] hover:bg-[#9E1255] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5" />
                    Request This Item
                  </button>
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-9 px-4 rounded-full bg-[#FEF3D9] text-[#280726] text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Chat on WhatsApp
                  </a>
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="inline-flex items-center gap-2.5 text-xs text-[#3B0D38]/75 bg-[#FAF5F8] border border-[#3B0D38]/10 px-4 py-2.5 rounded-2xl">
              <span className="inline-flex items-center gap-1" aria-hidden="true">
                <span className="w-1.5 h-1.5 rounded-full bg-[#C2186A] animate-typing-dot" />
                <span
                  className="w-1.5 h-1.5 rounded-full bg-[#F5A623] animate-typing-dot"
                  style={{ animationDelay: '0.18s' }}
                />
                <span
                  className="w-1.5 h-1.5 rounded-full bg-[#3B0D38] animate-typing-dot"
                  style={{ animationDelay: '0.36s' }}
                />
              </span>
              <span>Thinking...</span>
            </div>
          )}

          {error && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#FCE6F0] text-[#9E1255] text-xs px-4 py-3">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
              {lastFailedPrompt && (
                <button
                  type="button"
                  onClick={() => sendPrompt(lastFailedPrompt, false)}
                  className="px-3 py-1 rounded-full bg-[#C2186A] hover:bg-[#9E1255] text-white font-semibold cursor-pointer whitespace-nowrap"
                >
                  Retry
                </button>
              )}
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Input Bar */}
        <form
          onSubmit={handleSubmit}
          className="p-3 md:p-4 bg-[#FCF9FA] border-t border-[#3B0D38]/10 flex items-center gap-2.5"
        >
          <input
            type="text"
            value={input}
            maxLength={600}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Apni zaroorat ya sawal likhein (e.g., Kitchen organizer price?)..."
            className="flex-1 h-11 px-4 rounded-full bg-white border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="Send message"
            className="w-11 h-11 rounded-full bg-[#C2186A] hover:bg-[#9E1255] disabled:bg-[#3B0D38]/20 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </section>
  );
}
