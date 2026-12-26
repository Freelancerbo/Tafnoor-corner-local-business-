import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Loader2,
  Plus,
  Tag,
  ToggleLeft,
  ToggleRight,
  Trash2,
} from 'lucide-react';
import type { CouponRecord } from '../../types';
import { formatPKR, formatPKTDate } from '../../lib/format';

interface AdminCouponsTabProps {
  token: string;
  onToast: (msg: string) => void;
  onMutated?: () => void;
}

export function AdminCouponsTab({ token, onToast, onMutated }: AdminCouponsTabProps) {
  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [code, setCode] = useState('');
  const [discountType, setDiscountType] = useState<'fixed' | 'percent'>('fixed');
  const [discountValue, setDiscountValue] = useState('100');
  const [minOrderPkr, setMinOrderPkr] = useState('0');
  const [maxUses, setMaxUses] = useState('');
  const [expiresDate, setExpiresDate] = useState('');

  const loadCoupons = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/coupons', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.coupons)) {
        setCoupons(data.coupons as CouponRecord[]);
      }
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadCoupons();
  }, [loadCoupons]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const val = Math.round(Number(discountValue));
    const minOrd = Math.max(0, Math.round(Number(minOrderPkr) || 0));
    const maxU = maxUses.trim() ? Math.round(Number(maxUses)) : null;

    if (!code.trim() || code.trim().length < 3) {
      setError('Enter a promo code of at least 3 characters (e.g., FIRST100).');
      return;
    }
    if (!Number.isInteger(val) || val <= 0) {
      setError('Enter a valid discount value greater than 0.');
      return;
    }
    if (discountType === 'percent' && val > 80) {
      setError('Percentage discount cannot exceed 80%.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/admin/coupons', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          code: code.trim().toUpperCase(),
          discountType,
          discountValue: val,
          minOrderPkr: minOrd,
          maxUses: maxU && maxU > 0 ? maxU : null,
          expiresAt: expiresDate ? new Date(`${expiresDate}T23:59:59+05:00`).toISOString() : null,
          isActive: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not create promo code.');
        return;
      }
      setCode('');
      setDiscountValue('100');
      setMinOrderPkr('0');
      setMaxUses('');
      setExpiresDate('');
      onToast(`Promo code ${data.coupon.code} created!`);
      await loadCoupons();
      onMutated?.();
    } catch {
      setError('Network error while saving promo code.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(c: CouponRecord) {
    const res = await fetch(`/api/admin/coupons/${c.id}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ isActive: !c.isActive }),
    });
    if (res.ok) {
      onToast(`${c.code} ${!c.isActive ? 'activated' : 'paused'}`);
      await loadCoupons();
      onMutated?.();
    }
  }

  async function handleDelete(c: CouponRecord) {
    const res = await fetch(`/api/admin/coupons/${c.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      onToast(`Deleted ${c.code}`);
      await loadCoupons();
      onMutated?.();
    }
  }

  return (
    <div className="space-y-6 animate-settle">
      <div>
        <h2 className="font-display text-2xl font-bold text-[#280726]">Promo Coupons</h2>
        <p className="text-sm text-[#3B0D38]/65">
          Create real discount codes for Instagram, Facebook, TikTok &amp; Eid campaigns. Verified strictly on the server during checkout.
        </p>
      </div>

      {/* Create Form */}
      <form
        onSubmit={handleCreate}
        className="bg-white rounded-3xl border border-[#3B0D38]/10 p-5 md:p-6 space-y-4"
      >
        <div className="flex items-center gap-2 text-sm font-bold text-[#280726]">
          <Tag className="w-4 h-4 text-[#C2186A]" />
          Create New Promo Code
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-xl bg-[#FCE6F0] text-[#9E1255] text-xs px-3.5 py-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <div>
            <label htmlFor="cp-code" className="block text-xs font-semibold text-[#3B0D38] mb-1">
              Code *
            </label>
            <input
              id="cp-code"
              type="text"
              required
              maxLength={30}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
              placeholder="e.g., FIRST100 or EID10"
              className="w-full h-10 px-3 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm font-semibold uppercase tracking-wide focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
            />
          </div>

          <div>
            <label htmlFor="cp-type" className="block text-xs font-semibold text-[#3B0D38] mb-1">
              Discount Type
            </label>
            <select
              id="cp-type"
              value={discountType}
              onChange={(e) => setDiscountType(e.target.value as 'fixed' | 'percent')}
              className="w-full h-10 px-3 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
            >
              <option value="fixed">Fixed PKR Off</option>
              <option value="percent">Percent (%) Off</option>
            </select>
          </div>

          <div>
            <label htmlFor="cp-val" className="block text-xs font-semibold text-[#3B0D38] mb-1">
              {discountType === 'fixed' ? 'Amount (PKR) *' : 'Percent (1–80%) *'}
            </label>
            <input
              id="cp-val"
              type="number"
              required
              min={1}
              max={discountType === 'percent' ? 80 : 100000}
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
            />
          </div>

          <div>
            <label htmlFor="cp-min" className="block text-xs font-semibold text-[#3B0D38] mb-1">
              Min Order (PKR)
            </label>
            <input
              id="cp-min"
              type="number"
              min={0}
              value={minOrderPkr}
              onChange={(e) => setMinOrderPkr(e.target.value)}
              placeholder="0 for no minimum"
              className="w-full h-10 px-3 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
            />
          </div>

          <div>
            <label htmlFor="cp-max" className="block text-xs font-semibold text-[#3B0D38] mb-1">
              Usage Limit (optional)
            </label>
            <input
              id="cp-max"
              type="number"
              min={1}
              value={maxUses}
              onChange={(e) => setMaxUses(e.target.value)}
              placeholder="Unlimited"
              className="w-full h-10 px-3 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
            />
          </div>

          <div>
            <label htmlFor="cp-exp" className="block text-xs font-semibold text-[#3B0D38] mb-1">
              Expiry Date (optional)
            </label>
            <input
              id="cp-exp"
              type="date"
              value={expiresDate}
              onChange={(e) => setExpiresDate(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="h-10 px-5 rounded-full bg-[#C2186A] hover:bg-[#9E1255] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
        >
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
          Create Promo Code
        </button>
      </form>

      {/* Active/Saved Coupons List */}
      {loading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-sm text-[#3B0D38]/65">
          <Loader2 className="w-4 h-4 animate-spin text-[#C2186A]" />
          Loading coupons...
        </div>
      ) : coupons.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#3B0D38]/10 p-10 text-center">
          <p className="font-display text-lg font-bold text-[#280726]">No promo codes yet</p>
          <p className="text-xs text-[#3B0D38]/65 mt-1">
            Create your first discount code above (e.g., <strong>FIRST100</strong> for PKR 100 off).
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#3B0D38]/10 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-[#3B0D38]/10 bg-[#FAF5F8] text-xs text-[#3B0D38]/65">
                <th className="py-3 px-4 font-semibold">Code</th>
                <th className="py-3 px-4 font-semibold">Discount</th>
                <th className="py-3 px-4 font-semibold">Min Order</th>
                <th className="py-3 px-4 font-semibold">Used</th>
                <th className="py-3 px-4 font-semibold">Expiry</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#3B0D38]/8">
              {coupons.map((c) => (
                <tr key={c.id} className={!c.isActive ? 'opacity-60' : ''}>
                  <td className="py-3 px-4 font-bold text-[#280726] tracking-wide whitespace-nowrap">
                    {c.code}
                  </td>
                  <td className="py-3 px-4 font-semibold text-[#C2186A] tabular-nums whitespace-nowrap">
                    {c.discountType === 'percent' ? `${c.discountValue}% off` : formatPKR(c.discountValue)}
                  </td>
                  <td className="py-3 px-4 text-[#3B0D38]/75 tabular-nums whitespace-nowrap">
                    {c.minOrderPkr > 0 ? formatPKR(c.minOrderPkr) : 'None'}
                  </td>
                  <td className="py-3 px-4 text-[#3B0D38]/80 tabular-nums whitespace-nowrap">
                    {c.usedCount}
                    {c.maxUses !== null ? ` / ${c.maxUses}` : ''}
                  </td>
                  <td className="py-3 px-4 text-xs text-[#3B0D38]/65 whitespace-nowrap">
                    {c.expiresAt ? formatPKTDate(c.expiresAt) : 'No expiry'}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleToggle(c)}
                        title={c.isActive ? 'Pause coupon' : 'Activate coupon'}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FAF5F8] hover:bg-[#FCE6F0] text-xs font-semibold text-[#3B0D38] cursor-pointer"
                      >
                        {c.isActive ? (
                          <>
                            <ToggleRight className="w-4 h-4 text-emerald-700" />
                            Active
                          </>
                        ) : (
                          <>
                            <ToggleLeft className="w-4 h-4 text-[#3B0D38]/45" />
                            Paused
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(c)}
                        aria-label={`Delete ${c.code}`}
                        className="p-2 rounded-lg text-[#3B0D38]/45 hover:bg-[#FCE6F0] hover:text-[#9E1255] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
