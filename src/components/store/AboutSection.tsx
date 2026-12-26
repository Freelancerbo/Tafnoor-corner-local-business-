import { ArrowRight, Banknote, MapPin, MessageCircle, ShieldCheck, Truck } from 'lucide-react';
import type { StoreSettings } from '../../types';
import { buildWhatsAppUrl } from '../../lib/format';

const ABOUT_IMAGE = '/src/assets/images/about_tafnoor_craft_1797937529163.jpg';

interface AboutSectionProps {
  settings: StoreSettings;
  onStartShopping: () => void;
  onRequestItem: () => void;
}

export function AboutSection({ settings, onStartShopping, onRequestItem }: AboutSectionProps) {
  const waUrl = buildWhatsAppUrl(
    settings.whatsappLink,
    `Assalam-o-Alaikum ${settings.storeName}! I wanted to ask a question about your store.`
  );

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-10 md:py-16 space-y-14">
      {/* Split Story Header */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center space-y-5 animate-settle">
          <p className="inline-flex items-center gap-2 text-xs font-semibold text-[#C2186A]">
            <MapPin className="w-3.5 h-3.5" />
            <span>{settings.city}</span>
          </p>
          <h1 className="font-display text-3xl md:text-5xl font-bold leading-[1.1] text-[#280726] [text-wrap:balance]">
            Everyday Home Essentials, Chosen With Care.
          </h1>
          <p className="text-[15px] md:text-base text-[#3B0D38]/75 leading-relaxed max-w-xl">
            {settings.storeName} started with one simple goal in Gujrat: to bring genuinely useful home items, daily essentials, clever household fixes, and seasonal picks to one honest online corner — without hidden delivery charges or confusing checkout steps.
          </p>
          <p className="text-[15px] text-[#3B0D38]/75 leading-relaxed max-w-xl">
            We inspect every parcel before dispatch, keep prices clear in PKR, and deliver free across Pakistan on Cash on Delivery so you always pay with complete peace of mind.
          </p>

          <div className="pt-2 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onStartShopping}
              className="h-11 px-6 rounded-full bg-[#3B0D38] hover:bg-[#C2186A] text-white text-sm font-semibold inline-flex items-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
            >
              Explore Store
              <ArrowRight className="w-4 h-4" />
            </button>
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="h-11 px-6 rounded-full bg-[#F5A623] hover:bg-[#F9BA4D] text-[#280726] text-sm font-semibold inline-flex items-center gap-2 transition-all active:scale-[0.98]"
            >
              <MessageCircle className="w-4 h-4" />
              Chat on WhatsApp
            </a>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="h-full min-h-[280px] overflow-hidden arch-frame border border-[#3B0D38]/10 bg-[#F6EFF3] shadow-lg">
            <img
              src={ABOUT_IMAGE}
              alt="Carefully packed home essentials from Tafnoor Corner Gujrat"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>

      {/* 3 Honest Pillars */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white rounded-3xl border border-[#3B0D38]/10 p-6 space-y-2.5 card-lift">
          <ShieldCheck className="w-6 h-6 text-[#3B0D38]" />
          <h2 className="font-display text-xl font-bold text-[#280726]">Checked Before Dispatch</h2>
          <p className="text-sm text-[#3B0D38]/70 leading-relaxed">
            Every order is packed carefully from Gujrat and checked for condition, color, and completeness before leaving our hands.
          </p>
        </div>
        <div className="bg-white rounded-3xl border border-[#3B0D38]/10 p-6 space-y-2.5 card-lift">
          <Truck className="w-6 h-6 text-[#C2186A]" />
          <h2 className="font-display text-xl font-bold text-[#280726]">Free Delivery Nationwide</h2>
          <p className="text-sm text-[#3B0D38]/70 leading-relaxed">
            No surprise shipping charges at the final step. The PKR total shown in your cart is the exact amount you pay at your doorstep.
          </p>
        </div>
        <div className="bg-white rounded-3xl border border-[#3B0D38]/10 p-6 space-y-2.5 card-lift">
          <Banknote className="w-6 h-6 text-[#C97D06]" />
          <h2 className="font-display text-xl font-bold text-[#280726]">No Account Needed</h2>
          <p className="text-sm text-[#3B0D38]/70 leading-relaxed">
            Add your items, enter your address, and confirm with Cash on Delivery. Track your parcel anytime with your order number and phone.
          </p>
        </div>
      </div>

      {/* How to Order Strip */}
      <div className="rounded-3xl bg-[#3B0D38] text-white p-6 md:p-10 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <h2 className="font-display text-2xl md:text-3xl font-bold">
            How Ordering Works
          </h2>
          <button
            type="button"
            onClick={onRequestItem}
            className="text-sm font-semibold text-[#F5A623] hover:text-[#F9BA4D] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            Need a specific item? Request it
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
          <div className="space-y-1.5">
            <p className="text-[#F5A623] font-semibold">01. Choose Your Items</p>
            <p className="text-white/80 leading-relaxed">
              Pick from Home Items, Daily Use, Problem Solvers, or Seasonal Picks and add them straight to your cart.
            </p>
          </div>
          <div className="space-y-1.5">
            <p className="text-[#F5A623] font-semibold">02. Confirm With COD</p>
            <p className="text-white/80 leading-relaxed">
              Fill in your name, Pakistani phone number, city, and full address. No advance card payment required.
            </p>
          </div>
          <div className="space-y-1.5">
            <p className="text-[#F5A623] font-semibold">03. Receive &amp; Pay at Door</p>
            <p className="text-white/80 leading-relaxed">
              We confirm your order quickly on WhatsApp, dispatch from Gujrat, and collect cash only when your parcel arrives.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
