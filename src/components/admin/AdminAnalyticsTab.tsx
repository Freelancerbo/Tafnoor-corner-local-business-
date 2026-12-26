import { useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Loader2,
  MapPin,
  Package,
  RefreshCw,
  Star,
  TrendingUp,
} from 'lucide-react';
import type { AnalyticsData, OrderStatus } from '../../types';
import { formatPKR } from '../../lib/format';

interface AdminAnalyticsTabProps {
  token: string;
  onNavigateTab: (tab: 'products' | 'orders' | 'community') => void;
}

const RANGES: Array<{ id: '7d' | '30d' | '90d' | 'all'; label: string }> = [
  { id: '7d', label: '7 Days' },
  { id: '30d', label: '30 Days' },
  { id: '90d', label: '90 Days' },
  { id: 'all', label: 'All Time' },
];

const STATUS_ORDER: OrderStatus[] = [
  'New',
  'Confirmed',
  'Packed',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
];

const STATUS_BAR_COLORS: Record<OrderStatus, string> = {
  New: 'bg-[#F5A623]',
  Confirmed: 'bg-[#3B0D38]',
  Packed: 'bg-[#C2186A]',
  'Out for Delivery': 'bg-[#6B2365]',
  Delivered: 'bg-emerald-600',
  Cancelled: 'bg-stone-400',
};

export function AdminAnalyticsTab({ token, onNavigateTab }: AdminAnalyticsTabProps) {
  const [range, setRange] = useState<'7d' | '30d' | '90d' | 'all'>('30d');
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadAnalytics(selectedRange: '7d' | '30d' | '90d' | 'all') {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/analytics?range=${selectedRange}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load analytics.');
      setData(json as AnalyticsData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load analytics.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAnalytics(range);
  }, [token, range]);

  const maxDailyRevenue = data
    ? Math.max(1, ...data.dailySeries.map((d) => d.revenue))
    : 1;
  const maxCatRevenue = data
    ? Math.max(1, ...data.categoryBreakdown.map((c) => c.revenue))
    : 1;

  return (
    <div className="space-y-6">
      {/* Header & Range Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-[#280726] inline-flex items-center gap-2.5">
            <BarChart3 className="w-6 h-6 text-[#C2186A]" />
            Business Analysis
          </h1>
          <p className="text-sm text-[#3B0D38]/65 mt-1">
            Real profit, sales, costs, top products, cities, and order health in one place.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center p-1 rounded-xl bg-white border border-[#3B0D38]/12">
            {RANGES.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRange(r.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  range === r.id
                    ? 'bg-[#3B0D38] text-white'
                    : 'text-[#3B0D38]/70 hover:text-[#280726]'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-label="Refresh analytics"
            onClick={() => loadAnalytics(range)}
            className="w-9 h-9 rounded-xl bg-white border border-[#3B0D38]/12 flex items-center justify-center text-[#3B0D38]/70 hover:text-[#C2186A] cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl bg-[#FCE6F0] text-[#9E1255] text-xs px-4 py-3">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && !data ? (
        <div className="py-20 flex items-center justify-center gap-2 text-sm text-[#3B0D38]/70">
          <Loader2 className="w-5 h-5 animate-spin text-[#C2186A]" />
          Calculating profit & sales...
        </div>
      ) : data ? (
        <>
          {/* Core Profit & Sales KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#3B0D38] text-white rounded-2xl p-5">
              <p className="text-xs text-white/75">Total Sales (Revenue)</p>
              <p className="mt-2 font-display text-2xl md:text-3xl font-bold tabular-nums">
                {formatPKR(data.summary.revenue)}
              </p>
              <p className="text-[11px] text-[#F5A623] mt-1 tabular-nums">
                {data.summary.validOrders} valid orders · {data.summary.unitsSold} units
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-[#3B0D38]/10 p-5">
              <p className="text-xs text-[#3B0D38]/60 inline-flex items-center gap-1">
                <TrendingUp className="w-3.5 h-3.5 text-[#C2186A]" />
                Gross Profit
              </p>
              <p className={`mt-2 font-display text-2xl md:text-3xl font-bold tabular-nums ${data.summary.grossProfit >= 0 ? 'text-emerald-700' : 'text-[#9E1255]'}`}>
                {formatPKR(data.summary.grossProfit)}
              </p>
              <p className="text-[11px] text-[#3B0D38]/60 mt-1 tabular-nums">
                Margin: {data.summary.profitMarginPercent}% (on cost-tracked items)
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-[#3B0D38]/10 p-5">
              <p className="text-xs text-[#3B0D38]/60">Product Cost (COGS)</p>
              <p className="mt-2 font-display text-2xl md:text-3xl font-bold text-[#280726] tabular-nums">
                {formatPKR(data.summary.cogs)}
              </p>
              <p className="text-[11px] text-[#3B0D38]/60 mt-1 tabular-nums">
                Discounts given: {formatPKR(data.summary.totalDiscounts)}
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-[#3B0D38]/10 p-5">
              <p className="text-xs text-[#3B0D38]/60">Avg. Order Value</p>
              <p className="mt-2 font-display text-2xl md:text-3xl font-bold text-[#3B0D38] tabular-nums">
                {formatPKR(data.summary.averageOrderValue)}
              </p>
              <p className="text-[11px] text-[#3B0D38]/60 mt-1 tabular-nums">
                Cancel rate: {data.summary.cancellationRate}% ({data.summary.cancelledOrders})
              </p>
            </div>
          </div>

          {data.summary.missingCostItems > 0 && (
            <div className="rounded-2xl bg-[#FEF3D9] text-[#280726] px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong>Tip for accurate profit:</strong> {data.summary.missingCostItems} sold unit(s) do not have a buying <strong>Cost Price</strong> saved yet. Add Cost Price in Products to calculate 100% exact profit.
              </span>
              <button
                type="button"
                onClick={() => onNavigateTab('products')}
                className="font-semibold text-[#3B0D38] underline cursor-pointer"
              >
                Add Cost Price
              </button>
            </div>
          )}

          {/* Secondary Business Health Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-[#3B0D38]/10 p-4">
              <p className="text-xs text-[#3B0D38]/60">Current Stock Value</p>
              <p className="mt-1 font-bold text-lg text-[#280726] tabular-nums">
                {formatPKR(data.summary.totalStockValue)}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-[#3B0D38]/10 p-4">
              <p className="text-xs text-[#3B0D38]/60">Supplier Balance Owed</p>
              <p className="mt-1 font-bold text-lg text-[#C97D06] tabular-nums">
                {formatPKR(data.summary.supplierBalanceOwed)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('community')}
              className="text-left bg-white rounded-2xl border border-[#3B0D38]/10 p-4 hover:border-[#C2186A] transition-colors cursor-pointer"
            >
              <p className="text-xs text-[#3B0D38]/60">New Product Demands</p>
              <p className="mt-1 font-bold text-lg text-[#C2186A] tabular-nums">
                {data.summary.newDemandsCount}
              </p>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('community')}
              className="text-left bg-white rounded-2xl border border-[#3B0D38]/10 p-4 hover:border-[#C2186A] transition-colors cursor-pointer"
            >
              <p className="text-xs text-[#3B0D38]/60 inline-flex items-center gap-1">
                <Star className="w-3.5 h-3.5 text-[#F5A623]" />
                Customer Rating
              </p>
              <p className="mt-1 font-bold text-lg text-[#280726] tabular-nums">
                {data.summary.approvedFeedbackCount > 0
                  ? `${data.summary.averageRating}/5 (${data.summary.approvedFeedbackCount})`
                  : 'No reviews yet'}
              </p>
            </button>
          </div>

          {/* Daily Sales & Profit Chart (fast lightweight SVG/CSS bars for mobile) */}
          <div className="bg-white rounded-2xl border border-[#3B0D38]/10 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-[#280726]">Sales & Profit Trend</h2>
              <div className="flex items-center gap-4 text-xs text-[#3B0D38]/70">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#3B0D38]" /> Sales
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#C2186A]" /> Profit
                </span>
              </div>
            </div>

            {data.dailySeries.length === 0 || data.summary.validOrders === 0 ? (
              <p className="py-12 text-center text-sm text-[#3B0D38]/55">
                Sales and profit bars will appear here as soon as orders come in.
              </p>
            ) : (
              <div className="overflow-x-auto pb-2">
                <div className="min-w-[420px] flex items-end gap-2 h-48 pt-4 px-1">
                  {data.dailySeries.slice(-30).map((d) => {
                    const revH = Math.max(d.revenue > 0 ? 6 : 0, Math.round((d.revenue / maxDailyRevenue) * 100));
                    const profH = Math.max(d.profit > 0 ? 6 : 0, Math.round((Math.max(0, d.profit) / maxDailyRevenue) * 100));
                    return (
                      <div
                        key={d.date}
                        title={`${d.label}: Sales ${formatPKR(d.revenue)}, Profit ${formatPKR(d.profit)}, Orders ${d.orders}`}
                        className="flex-1 flex flex-col items-center gap-1.5 min-w-[14px]"
                      >
                        <div className="w-full flex items-end justify-center gap-0.5 h-36">
                          <div
                            className="w-2/5 max-w-[14px] rounded-t-sm bg-[#3B0D38] transition-all"
                            style={{ height: `${revH}%` }}
                          />
                          <div
                            className="w-2/5 max-w-[14px] rounded-t-sm bg-[#C2186A] transition-all"
                            style={{ height: `${profH}%` }}
                          />
                        </div>
                        <span className="text-[10px] text-[#3B0D38]/55 tabular-nums whitespace-nowrap">
                          {data.dailySeries.length <= 10 || d.date.endsWith('01') || d.date.endsWith('10') || d.date.endsWith('20') || d.date.endsWith('15')
                            ? d.label
                            : ''}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Orders Status Breakdown + Category Sales */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-[#3B0D38]/10 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-[#280726]">Order Status Breakdown</h2>
                <button
                  type="button"
                  onClick={() => onNavigateTab('orders')}
                  className="text-xs font-semibold text-[#C2186A] cursor-pointer"
                >
                  Open Orders
                </button>
              </div>
              <div className="space-y-3 pt-1">
                {STATUS_ORDER.map((status) => {
                  const cnt = data.statusCounts[status] || 0;
                  const pct = data.summary.totalOrders > 0 ? Math.round((cnt / data.summary.totalOrders) * 100) : 0;
                  return (
                    <div key={status} className="space-y-1">
                      <div className="flex justify-between text-xs tabular-nums">
                        <span className="font-medium text-[#280726]">{status}</span>
                        <span className="text-[#3B0D38]/65">{cnt} ({pct}%)</span>
                      </div>
                      <div className="h-2 rounded-full bg-[#F4E9F1] overflow-hidden">
                        <div className={`h-full rounded-full ${STATUS_BAR_COLORS[status]}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#3B0D38]/10 p-5 space-y-3">
              <h2 className="font-display text-lg font-bold text-[#280726]">Sales by Category</h2>
              {data.categoryBreakdown.length === 0 ? (
                <p className="py-10 text-center text-sm text-[#3B0D38]/55">No category sales yet.</p>
              ) : (
                <div className="space-y-3 pt-1">
                  {data.categoryBreakdown.map((c) => {
                    const pct = Math.round((c.revenue / maxCatRevenue) * 100);
                    return (
                      <div key={c.categoryName} className="space-y-1">
                        <div className="flex justify-between text-xs tabular-nums">
                          <span className="font-medium text-[#280726]">{c.categoryName}</span>
                          <span className="text-[#3B0D38]/75 font-semibold">
                            {formatPKR(c.revenue)} · {c.unitsSold} sold
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#F4E9F1] overflow-hidden">
                          <div className="h-full rounded-full bg-[#C2186A]" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Top Products & Top Cities */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-[#3B0D38]/10 p-5 space-y-3">
              <h2 className="font-display text-lg font-bold text-[#280726] inline-flex items-center gap-2">
                <Package className="w-4 h-4 text-[#3B0D38]" />
                Top Selling Products
              </h2>
              {data.topProducts.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#3B0D38]/55">No product sales yet.</p>
              ) : (
                <ul className="divide-y divide-[#3B0D38]/8 text-sm">
                  {data.topProducts.map((p) => (
                    <li key={p.productTitle} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-[#280726] truncate">{p.productTitle}</p>
                        <p className="text-xs text-[#3B0D38]/55 tabular-nums">{p.unitsSold} units sold</p>
                      </div>
                      <div className="text-right tabular-nums shrink-0">
                        <p className="font-semibold text-[#3B0D38]">{formatPKR(p.revenue)}</p>
                        <p className="text-[11px] text-emerald-700">
                          {p.hasCostData ? `Profit ${formatPKR(p.profit)}` : 'No cost price'}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-[#3B0D38]/10 p-5 space-y-3">
              <h2 className="font-display text-lg font-bold text-[#280726] inline-flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#C2186A]" />
                Top Cities
              </h2>
              {data.topCities.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#3B0D38]/55">No city data yet.</p>
              ) : (
                <ul className="divide-y divide-[#3B0D38]/8 text-sm">
                  {data.topCities.map((c) => (
                    <li key={c.city} className="py-2.5 flex items-center justify-between gap-3">
                      <div>
                        <p className="font-medium text-[#280726]">{c.city}</p>
                        <p className="text-xs text-[#3B0D38]/55 tabular-nums">{c.orders} order(s)</p>
                      </div>
                      <span className="font-semibold text-[#3B0D38] tabular-nums">{formatPKR(c.revenue)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
