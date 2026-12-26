import { useState } from 'react';
import { ChevronDown, MessageCircle, MessageSquarePlus } from 'lucide-react';
import type { StoreSettings } from '../../types';
import { buildWhatsAppUrl } from '../../lib/format';

interface FaqSectionProps {
  settings: StoreSettings;
  onRequestItem: () => void;
  onTrackOrder: () => void;
}

const FAQ_ITEMS = [
  {
    q: 'Are there any delivery charges?',
    a: 'No! Tafnoor Corner offers completely free Cash on Delivery across Pakistan. The final PKR total displayed in your cart is the exact price you pay at your doorstep.',
  },
  {
    q: 'How long does delivery take from Gujrat?',
    a: 'Orders inside Gujrat and nearby cities usually arrive within 1–2 working days. Major cities like Lahore, Islamabad, Rawalpindi, Faisalabad, and Karachi typically take 2–4 working days after order confirmation.',
  },
  {
    q: 'Do I need to pay online or make an account first?',
    a: 'No account and no advance payment needed. Simply pick your products, enter your name, phone number, city, and delivery address, and pay Cash on Delivery when the rider arrives.',
  },
  {
    q: 'How can I track my order status?',
    a: 'Open the Track Order page, enter your order number (for example TC-1001) and the mobile number used during checkout. You will see live progress from New to Confirmed, Packed, Out for Delivery, and Delivered.',
  },
  {
    q: 'What if I want an item that is not listed in the store?',
    a: 'Use our Request Item page to tell us the product name, preferred color/size, and approximate budget. We source items regularly from local markets and will update you on WhatsApp.',
  },
  {
    q: 'What if an item arrives damaged or incorrect?',
    a: 'Message us on WhatsApp with your order number and a quick photo within 24 hours of receiving your parcel. We will happily arrange a replacement or fair resolution.',
  },
];

export function FaqSection({ settings, onRequestItem, onTrackOrder }: FaqSectionProps) {
  const [openIndex, setOpenIndex] = useState<number>(0);

  const waUrl = buildWhatsAppUrl(
    settings.whatsappLink,
    `Assalam-o-Alaikum ${settings.storeName}, I have a question about delivery or an order.`
  );

  return (
    <section className="max-w-4xl mx-auto px-4 md:px-8 py-10 md:py-16 space-y-10">
      <div className="text-center space-y-2">
        <p className="text-xs font-semibold text-[#C2186A]">Help &amp; Delivery Info</p>
        <h1 className="font-display text-3xl md:text-4xl font-bold text-[#280726]">
          Frequently Asked Questions
        </h1>
        <p className="text-sm md:text-[15px] text-[#3B0D38]/70 max-w-xl mx-auto">
          Quick answers about free Cash on Delivery, dispatch timelines from Gujrat, tracking, and custom product requests.
        </p>
      </div>

      <div className="space-y-3">
        {FAQ_ITEMS.map((item, idx) => {
          const isOpen = openIndex === idx;
          return (
            <div
              key={item.q}
              className={`bg-white rounded-2xl border transition-colors ${
                isOpen ? 'border-[#C2186A]/40' : 'border-[#3B0D38]/10'
              }`}
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenIndex(isOpen ? -1 : idx)}
                className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2186A] rounded-2xl"
              >
                <span className="font-semibold text-[15px] text-[#280726]">{item.q}</span>
                <ChevronDown
                  className={`w-5 h-5 text-[#C2186A] shrink-0 transition-transform duration-200 ${
                    isOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
              <div className="accordion-content" data-open={isOpen}>
                <div className="accordion-inner">
                  <p className="px-5 pb-5 text-sm text-[#3B0D38]/75 leading-relaxed">
                    {item.a}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="rounded-3xl bg-[#FAF3F7] border border-[#3B0D38]/10 p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-bold text-[#280726]">
            Still have a question?
          </h2>
          <p className="text-sm text-[#3B0D38]/70">
            Reach us directly on WhatsApp ({settings.whatsappDisplay}) or jump to tracking or requests.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="h-10 px-5 rounded-full bg-[#3B0D38] hover:bg-[#C2186A] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4" />
            WhatsApp Us
          </a>
          <button
            type="button"
            onClick={onTrackOrder}
            className="h-10 px-4 rounded-full bg-white border border-[#3B0D38]/15 text-[#3B0D38] text-xs font-semibold hover:border-[#C2186A]/40 cursor-pointer whitespace-nowrap"
          >
            Track Order
          </button>
          <button
            type="button"
            onClick={onRequestItem}
            className="h-10 px-4 rounded-full bg-white border border-[#3B0D38]/15 text-[#3B0D38] text-xs font-semibold hover:border-[#C2186A]/40 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <MessageSquarePlus className="w-3.5 h-3.5 text-[#C2186A]" />
            Request Item
          </button>
        </div>
      </div>
    </section>
  );
}
