import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Loader2, MessageCircle, Send } from 'lucide-react';
import type { Category, CustomerProfile, StoreSettings } from '../../types';
import { buildWhatsAppUrl } from '../../lib/format';
import { saveCloudDemand } from '../../lib/cloudStore';

interface RequestProductSectionProps {
  categories: Category[];
  settings: StoreSettings;
  customer?: CustomerProfile | null;
}

export function RequestProductSection({
  categories,
  settings,
  customer = null,
}: RequestProductSectionProps) {
  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState(categories[0]?.name || 'Home Items');
  const [budgetPkr, setBudgetPkr] = useState('');
  const [details, setDetails] = useState('');
  const [customerName, setCustomerName] = useState(customer?.name || '');
  const [phone, setPhone] = useState(customer?.phone || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedItem, setSubmittedItem] = useState<string | null>(null);

  useEffect(() => {
    if (!customer) return;
    setCustomerName((prev) => prev || customer.name);
    setPhone((prev) => prev || customer.phone);
  }, [customer]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const parsedBudget = budgetPkr.trim() ? Math.round(Number(budgetPkr)) : null;
    if (parsedBudget !== null && (Number.isNaN(parsedBudget) || parsedBudget <= 0)) {
      setError('Please enter a valid budget amount in PKR or leave it empty.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/demands', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          itemName: itemName.trim(),
          category,
          budgetPkr: parsedBudget,
          details: details.trim(),
          customerName: customerName.trim(),
          phone: phone.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not send your request. Please try again.');
        return;
      }
      const submittedPayload = {
        itemName: itemName.trim(),
        category,
        budgetPkr: parsedBudget,
        details: details.trim(),
        customerName: customerName.trim(),
        phone: phone.trim(),
      };
      void saveCloudDemand(submittedPayload);
      setSubmittedItem(submittedPayload.itemName);
      setItemName('');
      setBudgetPkr('');
      setDetails('');
      setCustomerName('');
      setPhone('');
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="max-w-5xl mx-auto px-4 md:px-8 py-10 md:py-16 animate-settle">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5 space-y-4">
          <p className="text-xs font-semibold text-[#C2186A]">Apni zaroorat batayein</p>
          <h1 className="font-display text-3xl md:text-4xl font-bold text-[#280726] leading-tight">
            Can&apos;t find an item? Request it directly.
          </h1>
          <p className="text-[15px] text-[#3B0D38]/75 leading-relaxed">
            Tell us what daily-use item, home organizer, clever gadget, or seasonal find you need. We source directly from Gujrat and Punjab wholesale markets and let you know when it arrives — with free Cash on Delivery.
          </p>

          <div className="rounded-3xl bg-[#3B0D38] text-white p-5 space-y-2.5 text-sm">
            <p className="font-semibold text-[#F5A623]">How it works</p>
            <p className="text-white/85">1. Write the item name and any preferred size or color.</p>
            <p className="text-white/85">2. Share your WhatsApp number so we can update you on price and stock.</p>
            <p className="text-white/85">3. Order comfortably with Cash on Delivery once it is in stock.</p>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white rounded-3xl border border-[#3B0D38]/10 p-6 md:p-8 shadow-sm">
          {submittedItem ? (
            <div className="text-center py-8 space-y-4">
              <div className="w-14 h-14 mx-auto rounded-full bg-[#FEF3D9] text-[#C97D06] flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h2 className="font-display text-2xl font-bold text-[#280726]">Request Received!</h2>
              <p className="text-sm text-[#3B0D38]/75 max-w-md mx-auto">
                Shukriya! We have saved your request for <strong>{submittedItem}</strong>. Want to share a photo so we find the exact match?
              </p>
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <a
                  href={buildWhatsAppUrl(
                    settings.whatsappLink,
                    `Assalam-o-Alaikum ${settings.storeName}! I just requested "${submittedItem}" on your website.`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-11 px-5 rounded-full bg-[#3B0D38] hover:bg-[#4F164B] text-white text-sm font-semibold inline-flex items-center gap-2"
                >
                  <MessageCircle className="w-4 h-4" />
                  Send Photo on WhatsApp
                </a>
                <button
                  type="button"
                  onClick={() => setSubmittedItem(null)}
                  className="h-11 px-5 rounded-full border border-[#3B0D38]/20 text-sm font-semibold text-[#3B0D38] hover:bg-[#F4E9F1] cursor-pointer"
                >
                  Request Another Item
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <h2 className="font-display text-2xl font-bold text-[#280726] mb-1">
                Product Demand Form
              </h2>

              {error && (
                <div className="flex items-start gap-2 rounded-xl bg-[#FCE6F0] text-[#9E1255] text-xs px-3.5 py-3">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label htmlFor="req-item" className="block text-xs font-semibold text-[#3B0D38] mb-1">
                  Product You Need *
                </label>
                <input
                  id="req-item"
                  type="text"
                  required
                  maxLength={140}
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="e.g., Stainless steel oil sprayer, wardrobe organizer"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="req-cat" className="block text-xs font-semibold text-[#3B0D38] mb-1">
                    Category
                  </label>
                  <select
                    id="req-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.name}>{c.name}</option>
                    ))}
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="req-budget" className="block text-xs font-semibold text-[#3B0D38] mb-1">
                    Expected Budget (PKR, optional)
                  </label>
                  <input
                    id="req-budget"
                    type="number"
                    min={1}
                    value={budgetPkr}
                    onChange={(e) => setBudgetPkr(e.target.value)}
                    placeholder="e.g., 1500"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="req-details" className="block text-xs font-semibold text-[#3B0D38] mb-1">
                  Color, Size or Problem to Solve (optional)
                </label>
                <textarea
                  id="req-details"
                  rows={3}
                  maxLength={800}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="Share any useful details so we can source the right quality..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="req-name" className="block text-xs font-semibold text-[#3B0D38] mb-1">
                    Your Name *
                  </label>
                  <input
                    id="req-name"
                    type="text"
                    required
                    maxLength={100}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g., Sana Tariq"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
                  />
                </div>
                <div>
                  <label htmlFor="req-phone" className="block text-xs font-semibold text-[#3B0D38] mb-1">
                    WhatsApp Number (optional)
                  </label>
                  <input
                    id="req-phone"
                    type="tel"
                    maxLength={24}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="03XX XXXXXXX"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-12 rounded-full bg-[#C2186A] hover:bg-[#9E1255] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                {submitting ? 'Sending Request...' : 'Submit Product Request'}
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
