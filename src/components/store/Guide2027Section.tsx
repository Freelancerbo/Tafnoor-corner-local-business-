import { useMemo, useState } from 'react';
import { ArrowRight, CalendarDays, MessageSquarePlus, Sparkles } from 'lucide-react';
import type { Category, Product } from '../../types';
import { CountdownTimer } from '../CountdownTimer';
import { ProductCard } from '../ProductCard';

const GUIDE_HERO_IMAGE = '/src/assets/images/guide_2027_home_1797937528450.jpg';
const NEW_YEAR_2027_ISO = '2027-01-01T00:00:00+05:00';

interface Guide2027SectionProps {
  categories: Category[];
  products: Product[];
  onBrowseCategory: (slug: string) => void;
  onRequestItem: () => void;
  onSelectProduct: (p: Product) => void;
  onAddToCart: (p: Product, qty?: number) => void;
}

const SEASONAL_CHAPTERS = [
  {
    num: '01.',
    title: 'Winter Comfort Essentials',
    season: 'December – February 2027',
    desc: 'Warm home layers, thermal organizers, leak-free hot water basics, and cozy living-room upgrades for chilly Punjab mornings.',
    categorySlug: 'seasonal',
  },
  {
    num: '02.',
    title: 'Ramadan & Kitchen Prep',
    season: 'Early 2027 Planning',
    desc: 'Time-saving food prep gadgets, airtight spice jars, oil sprayers, and neat storage bins that make Sehri and Iftar smoother.',
    categorySlug: 'problem-solvers',
  },
  {
    num: '03.',
    title: 'Everyday Smart Fixes',
    season: 'All Year Round',
    desc: 'Practical problem solvers for drawers, cables, sinks, and cramped wardrobes — small fixes that save daily frustration.',
    categorySlug: 'daily-use',
  },
  {
    num: '04.',
    title: 'Fresh Home Refresh',
    season: 'New Year 2027 Upgrade',
    desc: 'Calm dining corners, clean ceramic storage, brass accents, and multi-use trays designed for welcoming family guests.',
    categorySlug: 'home-items',
  },
];

const PROBLEM_MATCHERS = [
  { id: 'kitchen', label: 'Kitchen Mess', keywords: ['kitchen', 'jar', 'oil', 'rack', 'seal', 'chop', 'spice', 'dish', 'sink', 'bowl'] },
  { id: 'winter', label: 'Winter Cold', keywords: ['winter', 'warm', 'thermal', 'fleece', 'heater', 'mug', 'blanket', 'sock', 'coat'] },
  { id: 'closet', label: 'Closet Clutter', keywords: ['organizer', 'storage', 'box', 'hanger', 'wardrobe', 'bag', 'basket', 'rack', 'hook'] },
  { id: 'power', label: 'Quick Gadgets', keywords: ['rechargeable', 'led', 'solar', 'mini', 'usb', 'fan', 'light', 'lamp', 'smart'] },
  { id: 'hosting', label: 'Guest Hosting', keywords: ['tray', 'serve', 'dining', 'cup', 'ceramic', 'decor', 'lantern', 'table'] },
];

export function Guide2027Section({
  categories,
  products,
  onBrowseCategory,
  onRequestItem,
  onSelectProduct,
  onAddToCart,
}: Guide2027SectionProps) {
  const [activeProblem, setActiveProblem] = useState<string>(PROBLEM_MATCHERS[0].id);
  const newYearReached = Date.now() >= Date.parse(NEW_YEAR_2027_ISO);

  const matchedProducts = useMemo(() => {
    const matcher = PROBLEM_MATCHERS.find((m) => m.id === activeProblem);
    if (!matcher) return [];
    return products.filter((p) => {
      const hay = `${p.title} ${p.description} ${p.categoryName}`.toLowerCase();
      return matcher.keywords.some((kw) => hay.includes(kw));
    });
  }, [activeProblem, products]);

  const activeProblemLabel =
    PROBLEM_MATCHERS.find((m) => m.id === activeProblem)?.label || 'Home';

  return (
    <div className="space-y-12 md:space-y-16 pb-16">
      {/* Editorial 2027 Hero Split */}
      <section className="bg-[#3B0D38] text-white overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-10 md:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-5 animate-settle">
              <p className="inline-flex items-center gap-2 text-xs font-semibold text-[#F5A623]">
                <CalendarDays className="w-3.5 h-3.5" />
                <span>{newYearReached ? 'Welcome 2027 · Fresh Home Season' : 'Countdown to 2027'}</span>
              </p>

              <h1 className="font-display text-[clamp(2rem,4vw,3.3rem)] font-bold leading-[1.08] tracking-tight text-white [text-wrap:balance]">
                2027 Home &amp; Living Guide for Pakistan
              </h1>

              <p className="text-[15px] md:text-base text-white/80 leading-relaxed max-w-xl">
                Plan a calmer, better-organized home for the new year. Browse our four seasonal chapters or tell us the exact daily problem you want solved — free Cash on Delivery from Gujrat.
              </p>

              {!newYearReached && (
                <div className="pt-1 flex flex-wrap items-center gap-3">
                  <span className="text-xs text-white/70">2027 begins in</span>
                  <CountdownTimer endIso={NEW_YEAR_2027_ISO} variant="dark" />
                </div>
              )}

              <div className="pt-2 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onBrowseCategory('all')}
                  className="h-11 px-6 rounded-full bg-[#C2186A] hover:bg-[#D9267B] text-white text-sm font-semibold inline-flex items-center gap-2 transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap"
                >
                  Browse Store
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onRequestItem}
                  className="h-11 px-6 rounded-full bg-white/10 hover:bg-white/20 text-white text-sm font-semibold inline-flex items-center gap-2 transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap"
                >
                  <MessageSquarePlus className="w-4 h-4 text-[#F5A623]" />
                  Request 2027 Item
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="aspect-[16/10] overflow-hidden rounded-t-[110px] rounded-b-3xl border border-white/15 shadow-2xl bg-[#280726] animate-hero-float">
                <img
                  src={GUIDE_HERO_IMAGE}
                  alt="Modern Pakistani home corner styled for New Year 2027"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4 Seasonal Chapters */}
      <section className="max-w-7xl mx-auto px-4 md:px-8">
        <div className="mb-8 max-w-2xl">
          <p className="text-xs font-semibold text-[#C2186A] mb-1">Seasonal planning</p>
          <h2 className="font-display text-2xl md:text-4xl font-bold text-[#280726]">
            Four Moments We&apos;re Sourcing For
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {SEASONAL_CHAPTERS.map((ch, idx) => {
            const matchedCat = categories.find((c) => c.slug === ch.categorySlug);
            const liveCount = matchedCat?.productCount || 0;
            return (
              <article
                key={ch.num}
                className={`bg-white rounded-3xl border border-[#3B0D38]/10 p-6 md:p-7 flex flex-col justify-between gap-5 card-lift animate-settle stagger-${idx + 1}`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-baseline justify-between gap-3 text-xs text-[#3B0D38]/60">
                    <span className="font-semibold text-[#C2186A] tabular-nums">{ch.num}</span>
                    <span>{ch.season}</span>
                  </div>
                  <h3 className="font-display text-2xl font-bold text-[#280726]">
                    {ch.title}
                  </h3>
                  <p className="text-sm text-[#3B0D38]/75 leading-relaxed">{ch.desc}</p>
                </div>

                <div className="pt-4 border-t border-[#3B0D38]/10 flex items-center justify-between gap-3">
                  <span className="text-xs text-[#3B0D38]/55 tabular-nums">
                    {liveCount > 0 ? `${liveCount} item${liveCount === 1 ? '' : 's'} stocked now` : 'Arriving soon · Requests open'}
                  </span>
                  <button
                    type="button"
                    onClick={() => (liveCount > 0 ? onBrowseCategory(ch.categorySlug) : onRequestItem())}
                    className="text-xs md:text-sm font-semibold text-[#C2186A] hover:text-[#9E1255] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    {liveCount > 0 ? 'Explore collection' : 'Request item'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Interactive Household Problem Matcher (uses only real stocked products) */}
      <section className="max-w-7xl mx-auto px-4 md:px-8">
        <div className="bg-[#FAF3F7] rounded-3xl border border-[#3B0D38]/10 p-6 md:p-10 space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C2186A] mb-1">
                <Sparkles className="w-3.5 h-3.5" />
                Problem Matcher
              </p>
              <h2 className="font-display text-2xl md:text-3xl font-bold text-[#280726]">
                What Do You Want to Fix at Home?
              </h2>
            </div>
            <p className="text-xs md:text-sm text-[#3B0D38]/65 max-w-sm">
              Pick an everyday annoyance to match real in-stock items, or request something specific.
            </p>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {PROBLEM_MATCHERS.map((m) => {
              const active = m.id === activeProblem;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setActiveProblem(m.id)}
                  className={`px-4 py-2 rounded-full text-xs md:text-sm font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    active
                      ? 'bg-[#3B0D38] text-white shadow-sm'
                      : 'bg-white text-[#3B0D38]/80 border border-[#3B0D38]/12 hover:border-[#C2186A]/40'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          {matchedProducts.length > 0 ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
              {matchedProducts.map((p) => (
                <ProductCard
                  key={p.id}
                  product={p}
                  onSelect={onSelectProduct}
                  onAddToCart={(prod) => onAddToCart(prod, 1)}
                />
              ))}
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-[#3B0D38]/10 p-8 text-center space-y-3">
              <p className="font-display text-xl font-bold text-[#280726]">
                No stocked matches for {activeProblemLabel} yet
              </p>
              <p className="text-sm text-[#3B0D38]/70 max-w-md mx-auto">
                We are preparing fresh 2027 stock right now. Tell us what {activeProblemLabel.toLowerCase()} fix you need and we will source it for you first!
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={onRequestItem}
                  className="h-11 px-6 rounded-full bg-[#C2186A] hover:bg-[#9E1255] text-white text-sm font-semibold inline-flex items-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
                >
                  <MessageSquarePlus className="w-4 h-4" />
                  Request {activeProblemLabel} Item
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
