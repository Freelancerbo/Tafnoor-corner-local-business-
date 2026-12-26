import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Loader2,
  MessageCircle,
  Printer,
  Search,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import type { OrderRecord, OrderStatus, StoreSettings } from '../../types';
import { buildWhatsAppUrl, formatPKR, formatPKTDateTime } from '../../lib/format';
import { SmartImage } from '../SmartImage';

interface AdminOrdersTabProps {
  token: string;
  orders: OrderRecord[];
  settings: StoreSettings;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

const ALL_STATUSES: OrderStatus[] = [
  'New',
  'Confirmed',
  'Packed',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
];

const NEXT_OPTIONS: Record<OrderStatus, OrderStatus[]> = {
  New: ['Confirmed', 'Cancelled'],
  Confirmed: ['Packed', 'Out for Delivery', 'Delivered', 'Cancelled'],
  Packed: ['Out for Delivery', 'Delivered', 'Cancelled'],
  'Out for Delivery': ['Delivered', 'Cancelled'],
  Delivered: ['Cancelled'],
  Cancelled: ['Confirmed'],
};

const STATUS_STYLES: Record<OrderStatus, string> = {
  New: 'bg-[#FEF3D9] text-[#280726]',
  Confirmed: 'bg-[#F4E9F1] text-[#3B0D38]',
  Packed: 'bg-[#FCE6F0] text-[#9E1255]',
  'Out for Delivery': 'bg-[#3B0D38] text-white',
  Delivered: 'bg-emerald-100 text-emerald-900',
  Cancelled: 'bg-stone-200 text-stone-700',
};

export function AdminOrdersTab({
  token,
  orders,
  settings,
  onRefresh,
  onToast,
}: AdminOrdersTabProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | OrderStatus>('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [busyStatus, setBusyStatus] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [courierDraft, setCourierDraft] = useState('');
  const [trackingDraft, setTrackingDraft] = useState('');
  const [savingTracking, setSavingTracking] = useState(false);

  const openOrderModal = (o: OrderRecord) => {
    setSelectedOrder(o);
    setCourierDraft(o.courierName || '');
    setTrackingDraft(o.trackingNumber || '');
    setActionError(null);
  };

  async function handleSaveTracking() {
    if (!selectedOrder) return;
    setSavingTracking(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/admin/orders/${selectedOrder.id}/tracking`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          courierName: courierDraft.trim(),
          trackingNumber: trackingDraft.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || 'Could not save tracking info.');
        return;
      }
      setSelectedOrder(data.order as OrderRecord);
      onToast('Courier tracking saved!');
      await onRefresh();
    } catch {
      setActionError('Network error while saving tracking info.');
    } finally {
      setSavingTracking(false);
    }
  }

  const statusCounts = useMemo(() => {
    const map: Record<string, number> = { All: orders.length };
    for (const s of ALL_STATUSES) map[s] = 0;
    for (const o of orders) {
      map[o.status] = (map[o.status] || 0) + 1;
    }
    return map;
  }, [orders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'All' && o.status !== statusFilter) return false;
      if (q) {
        const hit =
          o.orderNumber.toLowerCase().includes(q) ||
          o.customerName.toLowerCase().includes(q) ||
          o.phone.includes(q) ||
          o.city.toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (dateFrom) {
        const pktDate = new Date(Date.parse(o.createdAt) + 5 * 3600 * 1000).toISOString().slice(0, 10);
        if (pktDate < dateFrom) return false;
      }
      if (dateTo) {
        const pktDate = new Date(Date.parse(o.createdAt) + 5 * 3600 * 1000).toISOString().slice(0, 10);
        if (pktDate > dateTo) return false;
      }
      return true;
    });
  }, [orders, search, statusFilter, dateFrom, dateTo]);

  async function handleStatusChange(orderId: number, nextStatus: OrderStatus) {
    setBusyStatus(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || 'Could not update status.');
        return;
      }
      setSelectedOrder(data.order as OrderRecord);
      onToast(`Order moved to ${nextStatus}`);
      await onRefresh();
    } catch {
      setActionError('Network error while updating status.');
    } finally {
      setBusyStatus(false);
    }
  }

  async function handleDeleteOrder(orderId: number) {
    const res = await fetch(`/api/admin/orders/${orderId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setConfirmDeleteId(null);
      setSelectedOrder(null);
      onToast('Order deleted');
      await onRefresh();
    }
  }

  async function handleCopyDispatch(o: OrderRecord) {
    const itemsSummary = o.items
      .map((it) => `- ${it.productTitle} x${it.quantity} (${formatPKR(it.lineTotal)})`)
      .join('\n');
    const text = [
      `${settings.storeName} — Dispatch Label`,
      `Order: ${o.orderNumber}`,
      `To: ${o.customerName}`,
      `Phone: ${o.phone}`,
      `Address: ${o.address}, ${o.city}`,
      o.note ? `Note: ${o.note}` : '',
      `Items:\n${itemsSummary}`,
      `COD Amount: ${formatPKR(o.total)} (Free Delivery)`,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(o.id);
      onToast('Dispatch address copied');
      window.setTimeout(() => setCopiedId((p) => (p === o.id ? null : p)), 2200);
    } catch {
      onToast('Could not copy automatically.');
    }
  }

  function handlePrintSlip() {
    window.print();
  }

  return (
    <div className="space-y-5 animate-settle">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#280726]">Orders</h2>
          <p className="text-sm text-[#3B0D38]/65">
            Stock reduces automatically when Confirmed, and returns when Cancelled.
          </p>
        </div>
        {(search || dateFrom || dateTo || statusFilter !== 'All') && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setStatusFilter('All');
              setDateFrom('');
              setDateTo('');
            }}
            className="text-xs font-semibold text-[#C2186A] hover:underline cursor-pointer"
          >
            Clear Filters
          </button>
        )}
      </div>

      {/* One-Click Status Tabs with Live Counts */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {(['All', ...ALL_STATUSES] as const).map((st) => {
          const active = statusFilter === st;
          return (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer tabular-nums ${
                active
                  ? 'bg-[#3B0D38] text-white'
                  : 'bg-white border border-[#3B0D38]/12 text-[#3B0D38]/80 hover:border-[#C2186A]/40'
              }`}
            >
              {st} ({statusCounts[st] || 0})
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 bg-white p-4 rounded-2xl border border-[#3B0D38]/10">
        <div className="md:col-span-6 relative">
          <Search className="w-4 h-4 text-[#3B0D38]/45 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order #, name, phone, city..."
            className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/15 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
          />
        </div>
        <div className="md:col-span-3">
          <input
            type="date"
            aria-label="From date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="w-full h-10 px-2.5 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/15 text-xs focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
          />
        </div>
        <div className="md:col-span-3">
          <input
            type="date"
            aria-label="To date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="w-full h-10 px-2.5 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/15 text-xs focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
          />
        </div>
      </div>

      {/* Orders List */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#3B0D38]/10 p-12 text-center">
          <p className="font-display text-xl font-bold text-[#280726]">No orders found</p>
          <p className="text-sm text-[#3B0D38]/65 mt-1">
            Customer Cash on Delivery orders will appear here in real time.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#3B0D38]/10 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-[#3B0D38]/10 text-xs text-[#3B0D38]/65 bg-[#FAF5F8]">
                <th className="py-3 px-4 font-semibold">Order</th>
                <th className="py-3 px-4 font-semibold">Customer</th>
                <th className="py-3 px-4 font-semibold">City</th>
                <th className="py-3 px-4 font-semibold text-right">Total</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#3B0D38]/8">
              {filtered.map((o) => {
                const waUrl = buildWhatsAppUrl(
                  o.waNumber,
                  `Assalam-o-Alaikum ${o.customerName}, this is ${settings.storeName} regarding your order ${o.orderNumber} (${formatPKR(
                    o.total
                  )}). Current status: ${o.status}.`
                );
                return (
                  <tr key={o.id} className="hover:bg-[#FAF5F8]/60 transition-colors">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setActionError(null);
                          openOrderModal(o);
                        }}
                        className="font-semibold text-[#3B0D38] hover:text-[#C2186A] tabular-nums cursor-pointer"
                      >
                        {o.orderNumber}
                      </button>
                      <p className="text-[11px] text-[#3B0D38]/55">{formatPKTDateTime(o.createdAt)}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#280726]">{o.customerName}</p>
                      <p className="text-xs text-[#3B0D38]/60 tabular-nums">{o.phone}</p>
                    </td>
                    <td className="py-3 px-4 text-[#3B0D38]/80 whitespace-nowrap">{o.city}</td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums text-[#280726] whitespace-nowrap">
                      {formatPKR(o.total)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className={`inline-block px-2.5 py-1 rounded-full text-xs font-semibold ${STATUS_STYLES[o.status]}`}>
                        {o.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleCopyDispatch(o)}
                          aria-label={`Copy address for ${o.orderNumber}`}
                          className="p-2 rounded-lg text-[#3B0D38]/70 hover:bg-[#F4E9F1] hover:text-[#3B0D38] cursor-pointer"
                        >
                          {copiedId === o.id ? (
                            <Check className="w-4 h-4 text-emerald-700" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`WhatsApp ${o.customerName}`}
                          className="p-2 rounded-lg text-[#3B0D38]/70 hover:bg-[#FEF3D9] hover:text-[#280726]"
                        >
                          <MessageCircle className="w-4 h-4" />
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            setActionError(null);
                            openOrderModal(o);
                          }}
                          className="px-3 py-1.5 rounded-full bg-[#F4E9F1] hover:bg-[#FCE6F0] text-xs font-semibold text-[#3B0D38] cursor-pointer"
                        >
                          Manage
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Order Detail Modal + Printable Courier Slip */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#280726]/55 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto bg-[#FCF9FA] rounded-3xl shadow-2xl p-6 space-y-5 animate-settle">
            <div className="flex items-start justify-between gap-3 no-print">
              <div>
                <h3 className="font-display text-2xl font-bold text-[#280726] tabular-nums">
                  {selectedOrder.orderNumber}
                </h3>
                <p className="text-xs text-[#3B0D38]/60 mt-0.5">
                  Placed {formatPKTDateTime(selectedOrder.createdAt)} ·{' '}
                  {selectedOrder.stockDeducted ? 'Stock deducted' : 'Stock not deducted yet'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[#F4E9F1] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {actionError && (
              <div className="flex items-start gap-2 rounded-xl bg-[#FCE6F0] text-[#9E1255] text-xs px-3.5 py-3 no-print">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{actionError}</span>
              </div>
            )}

            {/* Quick Utility Buttons: Copy Dispatch & Print Slip */}
            <div className="flex flex-wrap gap-2 no-print">
              <button
                type="button"
                onClick={() => handleCopyDispatch(selectedOrder)}
                className="h-9 px-3.5 rounded-full bg-white border border-[#3B0D38]/20 text-xs font-semibold text-[#3B0D38] hover:bg-[#F4E9F1] inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedId === selectedOrder.id ? (
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedId === selectedOrder.id ? 'Copied Label' : 'Copy Address'}
              </button>
              <button
                type="button"
                onClick={handlePrintSlip}
                className="h-9 px-3.5 rounded-full bg-white border border-[#3B0D38]/20 text-xs font-semibold text-[#3B0D38] hover:bg-[#F4E9F1] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Packing Slip
              </button>
            </div>

            {/* Status Update Actions */}
            <div className="p-4 rounded-2xl bg-white border border-[#3B0D38]/10 space-y-3 no-print">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#3B0D38]">Current Status</span>
                <span className={`px-3 py-1 rounded-full text-xs font-semibold ${STATUS_STYLES[selectedOrder.status]}`}>
                  {selectedOrder.status}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {NEXT_OPTIONS[selectedOrder.status].map((next) => (
                  <button
                    key={next}
                    type="button"
                    disabled={busyStatus}
                    onClick={() => handleStatusChange(selectedOrder.id, next)}
                    className={`h-9 px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                      next === 'Cancelled'
                        ? 'border border-[#9E1255]/30 text-[#9E1255] hover:bg-[#FCE6F0]'
                        : 'bg-[#3B0D38] text-white hover:bg-[#C2186A]'
                    }`}
                  >
                    {busyStatus && <Loader2 className="w-3 h-3 animate-spin" />}
                    Mark as {next}
                  </button>
                ))}
              </div>
            </div>

            {/* Printable Area: Slip + Customer + Items */}
            <div id="tafnoor-print-slip" className="space-y-4">
              <div className="hidden print:block border-b pb-3 mb-3">
                <p className="font-display text-2xl font-bold">{settings.storeName}, Gujrat</p>
                <p className="text-xs text-stone-600">
                  Order #{selectedOrder.orderNumber} · WhatsApp: {settings.whatsappDisplay} · {formatPKTDateTime(selectedOrder.createdAt)}
                </p>
              </div>

              {/* Customer Details */}
              <div className="p-4 rounded-2xl bg-white border border-[#3B0D38]/10 space-y-1.5 text-sm">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-semibold text-[#3B0D38]">Customer Info</span>
                </div>
                <p className="font-semibold text-[#280726]">{selectedOrder.customerName}</p>
                <p className="text-[#3B0D38]/80 tabular-nums">{selectedOrder.phone}</p>
                {selectedOrder.customerEmail && (
                  <p className="text-xs text-[#C2186A] font-medium">{selectedOrder.customerEmail}</p>
                )}
                <p className="text-[#3B0D38]/80">
                  {selectedOrder.address}, {selectedOrder.city}
                </p>
                {selectedOrder.note && (
                  <p className="text-xs text-[#3B0D38]/65 pt-1 italic">Note: {selectedOrder.note}</p>
                )}

                {/* Courier Tracking # Input (shown to customer in Track Order!) */}
                <div className="pt-3 mt-2 border-t border-[#3B0D38]/10 space-y-2 no-print">
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#3B0D38]">
                    <Truck className="w-3.5 h-3.5 text-[#C97D06]" />
                    Courier &amp; Tracking Number (TCS / Leopards / PostEx / Trax)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <select
                      value={courierDraft}
                      onChange={(e) => setCourierDraft(e.target.value)}
                      className="sm:col-span-4 h-9 px-2.5 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-xs font-medium"
                    >
                      <option value="">Courier...</option>
                      <option value="TCS">TCS</option>
                      <option value="Leopards">Leopards</option>
                      <option value="PostEx">PostEx</option>
                      <option value="Trax">Trax</option>
                      <option value="M&P">M&amp;P</option>
                      <option value="Local Rider">Local Rider</option>
                    </select>
                    <input
                      type="text"
                      maxLength={80}
                      value={trackingDraft}
                      onChange={(e) => setTrackingDraft(e.target.value)}
                      placeholder="Tracking # (optional)"
                      className="sm:col-span-5 h-9 px-3 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-xs tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
                    />
                    <button
                      type="button"
                      disabled={savingTracking}
                      onClick={handleSaveTracking}
                      className="sm:col-span-3 h-9 px-3 rounded-xl bg-[#3B0D38] hover:bg-[#C2186A] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                    >
                      {savingTracking ? 'Saving...' : 'Save'}
                    </button>
                  </div>
                </div>

                {/* Quick 1-Tap WhatsApp Message Templates */}
                <div className="pt-3 flex flex-wrap gap-1.5 no-print">
                  <a
                    href={buildWhatsAppUrl(
                      selectedOrder.waNumber,
                      `Assalam-o-Alaikum ${selectedOrder.customerName}! Aap ka order ${selectedOrder.orderNumber} (${formatPKR(selectedOrder.total)} Free COD) ${settings.storeName} se receive hua hai. Meharbani farma kar *YES* reply karein ta ke hum parcel dispatch kar dein. Shukriya!`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#FEF3D9] text-[#280726] text-[11px] font-semibold hover:bg-[#F5A623]"
                  >
                    <MessageCircle className="w-3 h-3" />
                    WA: Verify COD
                  </a>
                  <a
                    href={buildWhatsAppUrl(
                      selectedOrder.waNumber,
                      `Assalam-o-Alaikum ${selectedOrder.customerName}! Aap ka parcel (Order ${selectedOrder.orderNumber}) dispatch ho gaya hai${
                        selectedOrder.courierName || selectedOrder.trackingNumber
                          ? ` via ${[selectedOrder.courierName, selectedOrder.trackingNumber ? `Tracking: ${selectedOrder.trackingNumber}` : ''].filter(Boolean).join(' ')}`
                          : ''
                      }. Meharbani farma kar ${formatPKR(selectedOrder.total)} cash tayyar rakhein. Shukriya!`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#F4E9F1] text-[#3B0D38] text-[11px] font-semibold hover:bg-[#FCE6F0]"
                  >
                    <MessageCircle className="w-3 h-3" />
                    WA: Dispatched
                  </a>
                  <a
                    href={buildWhatsAppUrl(
                      selectedOrder.waNumber,
                      `Assalam-o-Alaikum ${selectedOrder.customerName}! Umeed hai aapko ${settings.storeName} se Order ${selectedOrder.orderNumber} pasand aya hoga. Apna honest review website pe zaroor share karein!`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-emerald-50 text-emerald-900 text-[11px] font-semibold hover:bg-emerald-100"
                  >
                    <MessageCircle className="w-3 h-3" />
                    WA: Ask Review
                  </a>
                </div>
              </div>

              {/* Order Items */}
              <div className="p-4 rounded-2xl bg-white border border-[#3B0D38]/10 space-y-3">
                <p className="text-xs font-semibold text-[#3B0D38]">Items ({selectedOrder.items.length})</p>
                <ul className="divide-y divide-[#3B0D38]/8">
                  {selectedOrder.items.map((it) => (
                    <li key={it.id} className="py-2.5 flex items-center gap-3">
                      <SmartImage
                        src={it.productImage}
                        alt={it.productTitle}
                        className="w-11 h-11 rounded-lg shrink-0 bg-[#F6EFF3] no-print"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-[#280726] truncate">{it.productTitle}</p>
                        <p className="text-xs text-[#3B0D38]/60 tabular-nums">
                          {it.quantity} × {formatPKR(it.unitPrice)}
                        </p>
                      </div>
                      <span className="text-sm font-semibold tabular-nums text-[#280726]">
                        {formatPKR(it.lineTotal)}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="pt-2 border-t border-[#3B0D38]/10 space-y-1 text-sm tabular-nums">
                  <div className="flex justify-between text-[#3B0D38]/70">
                    <span>Subtotal</span>
                    <span>{formatPKR(selectedOrder.subtotal)}</span>
                  </div>
                  {selectedOrder.discount > 0 && (
                    <div className="flex justify-between text-[#C2186A]">
                      <span>
                        Discount{selectedOrder.couponCode ? ` (Promo: ${selectedOrder.couponCode})` : ''}
                      </span>
                      <span>-{formatPKR(selectedOrder.discount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-[#3B0D38]/70">
                    <span>Delivery</span>
                    <span>Free</span>
                  </div>
                  <div className="flex justify-between font-bold text-[#280726] text-base pt-1">
                    <span>Total Cash on Delivery</span>
                    <span>{formatPKR(selectedOrder.total)}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1 no-print">
              {confirmDeleteId === selectedOrder.id ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleDeleteOrder(selectedOrder.id)}
                    className="h-9 px-4 rounded-full bg-[#C2186A] text-white text-xs font-semibold cursor-pointer"
                  >
                    Yes, Delete Order
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="h-9 px-3 rounded-full text-xs text-[#3B0D38]/70 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(selectedOrder.id)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9E1255] hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Order
                </button>
              )}

              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="h-10 px-5 rounded-full border border-[#3B0D38]/20 text-xs font-semibold text-[#3B0D38] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
