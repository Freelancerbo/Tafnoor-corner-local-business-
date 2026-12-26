import { useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Star } from 'lucide-react';
import type { CustomerFeedback } from '../../types';
import { formatPKTDate } from '../../lib/format';
import { saveCloudFeedback } from '../../lib/cloudStore';

interface ReviewsSectionProps {
  feedback: CustomerFeedback[];
  averageRating: number;
  totalCount: number;
}

export function ReviewsSection({ feedback, averageRating, totalCount }: ReviewsSectionProps) {
  const [customerName, setCustomerName] = useState('');
  const [city, setCity] = useState('');
  const [orderNumber, setOrderNumber] = useState('');
  const [rating, setRating] = useState(5);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: customerName.trim(),
          city: city.trim(),
          orderNumber: orderNumber.trim(),
          rating,
          message: message.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not submit your feedback.');
        return;
      }
      void saveCloudFeedback({
        customerName: customerName.trim(),
        city: city.trim(),
        orderNumber: orderNumber.trim(),
        rating,
        message: message.trim(),
      });
      setSuccessMsg(data.message || 'Thank you for sharing your feedback!');
      setCustomerName('');
      setCity('');
      setOrderNumber('');
      setRating(5);
      setMessage('');
    } catch {
      setError('Network error while submitting feedback.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="max-w-6xl mx-auto px-4 md:px-8 py-10 md:py-16 animate-settle space-y-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#C2186A] mb-1">Verified voices</p>
          <h1 className="font-display text-3xl md:text-4xl font-bold text-[#280726]">
            Customer Reviews & Feedback
          </h1>
          <p className="text-sm md:text-[15px] text-[#3B0D38]/70 mt-2 max-w-xl">
            Every review here comes directly from real shoppers. Share how your experience was with delivery, quality, and support.
          </p>
        </div>

        {totalCount > 0 && (
          <div className="bg-[#3B0D38] text-white rounded-2xl px-5 py-3.5 inline-flex items-center gap-3 self-start md:self-auto">
            <span className="font-display text-3xl font-bold text-[#F5A623] tabular-nums">
              {averageRating}
            </span>
            <div className="text-xs">
              <div className="flex items-center gap-0.5 text-[#F5A623]">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className={`w-3.5 h-3.5 ${i < Math.round(averageRating) ? 'fill-current' : 'text-white/25'}`} />
                ))}
              </div>
              <p className="text-white/80 mt-0.5 tabular-nums">Based on {totalCount} review{totalCount === 1 ? '' : 's'}</p>
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Feedback Form */}
        <div className="lg:col-span-5 bg-white rounded-3xl border border-[#3B0D38]/10 p-6 md:p-7">
          <h2 className="font-display text-xl font-bold text-[#280726] mb-4">
            Share Your Experience
          </h2>

          {successMsg && (
            <div className="mb-4 flex items-start gap-2 rounded-xl bg-emerald-50 text-emerald-900 text-xs px-3.5 py-3">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}
          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-xl bg-[#FCE6F0] text-[#9E1255] text-xs px-3.5 py-3">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <span className="block text-xs font-semibold text-[#3B0D38] mb-2">Your Rating *</span>
              <div className="inline-flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((starVal) => (
                  <button
                    key={starVal}
                    type="button"
                    aria-label={`Rate ${starVal} out of 5`}
                    onClick={() => setRating(starVal)}
                    className="p-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2186A] rounded"
                  >
                    <Star
                      className={`w-7 h-7 transition-colors ${
                        starVal <= rating ? 'text-[#F5A623] fill-current' : 'text-[#3B0D38]/20'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="fb-name" className="block text-xs font-semibold text-[#3B0D38] mb-1">
                  Your Name *
                </label>
                <input
                  id="fb-name"
                  type="text"
                  required
                  maxLength={100}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g., Bilal Ahmed"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
                />
              </div>
              <div>
                <label htmlFor="fb-city" className="block text-xs font-semibold text-[#3B0D38] mb-1">
                  City (optional)
                </label>
                <input
                  id="fb-city"
                  type="text"
                  maxLength={80}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g., Gujrat"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="fb-order" className="block text-xs font-semibold text-[#3B0D38] mb-1">
                Order Number (optional)
              </label>
              <input
                id="fb-order"
                type="text"
                maxLength={30}
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value)}
                placeholder="e.g., TC-1001"
                className="w-full h-11 px-3.5 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
              />
            </div>

            <div>
              <label htmlFor="fb-msg" className="block text-xs font-semibold text-[#3B0D38] mb-1">
                Your Review / Suggestion *
              </label>
              <textarea
                id="fb-msg"
                required
                rows={4}
                maxLength={1000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell others how the product quality and delivery were..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-12 rounded-full bg-[#C2186A] hover:bg-[#9E1255] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              Submit Feedback
            </button>
          </form>
        </div>

        {/* Approved Real Reviews */}
        <div className="lg:col-span-7 space-y-4">
          {feedback.length === 0 ? (
            <div className="bg-white rounded-3xl border border-[#3B0D38]/10 p-10 text-center">
              <p className="font-display text-2xl font-bold text-[#280726]">
                Be our first reviewer
              </p>
              <p className="text-sm text-[#3B0D38]/70 mt-2 max-w-md mx-auto">
                We never post fake reviews. Once you receive your order, leave your honest feedback using the form and help fellow shoppers across Pakistan.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {feedback.map((f) => (
                <article key={f.id} className="bg-white rounded-2xl border border-[#3B0D38]/10 p-5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-0.5 text-[#F5A623]" aria-label={`${f.rating} out of 5 stars`}>
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star key={i} className={`w-4 h-4 ${i < f.rating ? 'fill-current' : 'text-[#3B0D38]/15'}`} />
                      ))}
                    </div>
                    <span className="text-xs text-[#3B0D38]/55">{formatPKTDate(f.createdAt)}</span>
                  </div>
                  <p className="text-[15px] leading-relaxed text-[#280726]/85 whitespace-pre-line">
                    {f.message}
                  </p>
                  <p className="text-xs font-semibold text-[#3B0D38]">
                    {f.customerName}
                    {f.city ? ` · ${f.city}` : ''}
                  </p>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
