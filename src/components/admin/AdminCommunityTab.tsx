import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  EyeOff,
  Loader2,
  MessageCircle,
  MessageSquareHeart,
  Star,
  Trash2,
} from 'lucide-react';
import type { CustomerDemand, CustomerFeedback, DemandStatus, StoreSettings } from '../../types';
import { buildWhatsAppUrl, formatPKR, formatPKTDateTime } from '../../lib/format';

interface AdminCommunityTabProps {
  token: string;
  settings: StoreSettings;
  onToast: (msg: string) => void;
  onMutated?: () => void;
}

const DEMAND_STATUSES: DemandStatus[] = ['New', 'Sourcing', 'Added', 'Closed'];

export function AdminCommunityTab({ token, settings, onToast, onMutated }: AdminCommunityTabProps) {
  const [subTab, setSubTab] = useState<'demands' | 'feedback'>('demands');
  const [demands, setDemands] = useState<CustomerDemand[]>([]);
  const [feedback, setFeedback] = useState<CustomerFeedback[]>([]);
  const [loading, setLoading] = useState(true);

  async function loadAll() {
    setLoading(true);
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const [dRes, fRes] = await Promise.all([
        fetch('/api/admin/demands', { headers }),
        fetch('/api/admin/feedback', { headers }),
      ]);
      const [dJson, fJson] = await Promise.all([dRes.json(), fRes.json()]);
      setDemands(dJson.demands || []);
      setFeedback(fJson.feedback || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, [token]);

  async function updateDemandStatus(id: number, status: DemandStatus) {
    const res = await fetch(`/api/admin/demands/${id}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      onToast(`Request marked ${status}`);
      await loadAll();
      onMutated?.();
    }
  }

  async function deleteDemand(id: number) {
    const res = await fetch(`/api/admin/demands/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      onToast('Request deleted');
      await loadAll();
      onMutated?.();
    }
  }

  async function toggleFeedbackApproval(f: CustomerFeedback) {
    const res = await fetch(`/api/admin/feedback/${f.id}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ isApproved: !f.isApproved }),
    });
    if (res.ok) {
      onToast(!f.isApproved ? 'Review published to store' : 'Review hidden');
      await loadAll();
      onMutated?.();
    }
  }

  async function deleteFeedback(id: number) {
    const res = await fetch(`/api/admin/feedback/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      onToast('Review deleted');
      await loadAll();
      onMutated?.();
    }
  }

  const newDemands = demands.filter((d) => d.status === 'New').length;
  const pendingFb = feedback.filter((f) => !f.isApproved).length;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl md:text-3xl font-bold text-[#280726] inline-flex items-center gap-2.5">
          <MessageSquareHeart className="w-6 h-6 text-[#C2186A]" />
          Demands & Feedback
        </h1>
        <p className="text-sm text-[#3B0D38]/65 mt-1">
          See what customers want you to stock next, and approve real reviews for the storefront.
        </p>
      </div>

      {/* Sub Tabs */}
      <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white border border-[#3B0D38]/12">
        <button
          type="button"
          onClick={() => setSubTab('demands')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
            subTab === 'demands' ? 'bg-[#3B0D38] text-white' : 'text-[#3B0D38]/75'
          }`}
        >
          Product Demands ({demands.length}{newDemands > 0 ? ` · ${newDemands} new` : ''})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('feedback')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
            subTab === 'feedback' ? 'bg-[#3B0D38] text-white' : 'text-[#3B0D38]/75'
          }`}
        >
          Customer Feedback ({feedback.length}{pendingFb > 0 ? ` · ${pendingFb} pending` : ''})
        </button>
      </div>

      {loading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-sm text-[#3B0D38]/70">
          <Loader2 className="w-4 h-4 animate-spin text-[#C2186A]" />
          Loading...
        </div>
      ) : subTab === 'demands' ? (
        demands.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#3B0D38]/10 p-12 text-center">
            <p className="font-display text-xl font-bold text-[#280726]">No product demands yet</p>
            <p className="text-sm text-[#3B0D38]/65 mt-1">
              When customers request items via the Request page, they appear here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {demands.map((d) => (
              <div key={d.id} className="bg-white rounded-2xl border border-[#3B0D38]/10 p-5 flex flex-col md:flex-row md:items-start justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-base text-[#280726]">{d.itemName}</h3>
                    <span className="text-xs text-[#3B0D38]/55">
                      {d.category}
                      {d.budgetPkr ? ` · Budget ${formatPKR(d.budgetPkr)}` : ''}
                    </span>
                  </div>
                  {d.details && (
                    <p className="text-sm text-[#3B0D38]/80 whitespace-pre-line">{d.details}</p>
                  )}
                  <p className="text-xs text-[#3B0D38]/60">
                    By <strong className="text-[#280726]">{d.customerName}</strong>
                    {d.phone ? ` · ${d.phone}` : ''}
                    {' · '}
                    {formatPKTDateTime(d.createdAt)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    value={d.status}
                    onChange={(e) => updateDemandStatus(d.id, e.target.value as DemandStatus)}
                    className="h-9 px-3 rounded-lg bg-[#FAF5F8] border border-[#3B0D38]/15 text-xs font-semibold"
                  >
                    {DEMAND_STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                  {d.waNumber && (
                    <a
                      href={buildWhatsAppUrl(
                        d.waNumber,
                        `Assalam-o-Alaikum ${d.customerName}, regarding your request for "${d.itemName}" at ${settings.storeName}:`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-9 px-3 rounded-lg bg-[#FEF3D9] text-[#280726] text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      WhatsApp
                    </a>
                  )}
                  <button
                    type="button"
                    aria-label="Delete request"
                    onClick={() => deleteDemand(d.id)}
                    className="p-2 rounded-lg text-[#3B0D38]/50 hover:bg-[#FCE6F0] hover:text-[#9E1255] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : feedback.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#3B0D38]/10 p-12 text-center">
          <p className="font-display text-xl font-bold text-[#280726]">No feedback submitted yet</p>
          <p className="text-sm text-[#3B0D38]/65 mt-1">
            Approved customer reviews automatically appear on the public Reviews page and Home.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {feedback.map((f) => (
            <div key={f.id} className="bg-white rounded-2xl border border-[#3B0D38]/10 p-5 flex flex-col md:flex-row md:items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[#280726]">{f.customerName}</span>
                  {f.city && <span className="text-xs text-[#3B0D38]/55">· {f.city}</span>}
                  <span className="inline-flex items-center gap-0.5 text-[#F5A623]" aria-label={`${f.rating} out of 5 stars`}>
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star key={i} className={`w-3.5 h-3.5 ${i < f.rating ? 'fill-current' : 'text-stone-300'}`} />
                    ))}
                  </span>
                </div>
                <p className="text-sm text-[#3B0D38]/85 whitespace-pre-line">{f.message}</p>
                <p className="text-xs text-[#3B0D38]/55">
                  {f.isApproved ? 'Published on storefront' : 'Hidden (waiting for approval)'}
                  {f.orderNumber ? ` · Order ${f.orderNumber}` : ''}
                  {' · '}
                  {formatPKTDateTime(f.createdAt)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleFeedbackApproval(f)}
                  className={`h-9 px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                    f.isApproved
                      ? 'bg-[#F4E9F1] text-[#3B0D38]'
                      : 'bg-[#3B0D38] text-white hover:bg-[#C2186A]'
                  }`}
                >
                  {f.isApproved ? <EyeOff className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  {f.isApproved ? 'Hide' : 'Approve'}
                </button>
                <button
                  type="button"
                  aria-label="Delete feedback"
                  onClick={() => deleteFeedback(f.id)}
                  className="p-2 rounded-lg text-[#3B0D38]/50 hover:bg-[#FCE6F0] hover:text-[#9E1255] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
