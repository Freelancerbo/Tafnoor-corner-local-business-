import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  Loader2,
  Package,
  RefreshCw,
  ShoppingBag,
  Truck,
} from 'lucide-react';
import type {
  Category,
  CustomerRecord,
  OrderRecord,
  Product,
  StoreSettings,
  SupplierRecord,
} from '../../types';
import { formatPKR, formatPKTDateTime } from '../../lib/format';

interface DatabaseOverview {
  engine: string;
  fileSizeBytes: number;
  tables: {
    categories: number;
    products: number;
    orders: number;
    orderItems: number;
    customers: number;
    suppliers: number;
  };
  metrics: {
    totalStockUnits: number;
    totalInventoryValue: number;
    totalRevenue: number;
    totalSupplierBalanceOwed: number;
    activeSeasonalCount: number;
    activeOffersCount: number;
    lowStockCount: number;
    outOfStockCount: number;
  };
  checkedAt: string;
}

type TableView = 'products' | 'categories' | 'orders' | 'customers' | 'suppliers' | 'settings';

interface AdminDatabaseTabProps {
  token: string;
  products: Product[];
  categories: Category[];
  orders: OrderRecord[];
  customers: CustomerRecord[];
  suppliers: SupplierRecord[];
  settings: StoreSettings;
  onNavigateTab: (tab: 'products' | 'orders' | 'customers' | 'suppliers' | 'settings') => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

function escapeCsvCell(val: string | number | boolean | null | undefined): string {
  let s = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AdminDatabaseTab({
  token,
  products,
  categories,
  orders,
  customers,
  suppliers,
  settings,
  onNavigateTab,
  onRefresh,
  onToast,
}: AdminDatabaseTabProps) {
  const [overview, setOverview] = useState<DatabaseOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [tableView, setTableView] = useState<TableView>('products');

  async function loadOverview() {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/database/overview', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setOverview((await res.json()) as DatabaseOverview);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOverview();
  }, [token, products.length, orders.length, suppliers.length, categories.length]);

  async function handleExportJson() {
    setExporting(true);
    try {
      const res = await fetch('/api/admin/database/export', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        onToast('Could not download backup.');
        return;
      }
      const data = await res.json();
      const stamp = new Date().toISOString().slice(0, 10);
      downloadFile(`tafnoor-corner-backup-${stamp}.json`, JSON.stringify(data, null, 2), 'application/json');
      onToast('Full database backup downloaded');
    } finally {
      setExporting(false);
    }
  }

  function handleExportProductsCsv() {
    const header = ['ID', 'Title', 'Category', 'Supplier', 'Price (PKR)', 'Discount Price (PKR)', 'Stock', 'Seasonal Pick', 'Active'];
    const rows = products.map((p) => [
      p.id,
      p.title,
      p.categoryName,
      p.supplierName || '',
      p.price,
      p.discountPrice ?? '',
      p.stock,
      p.isSeasonalPick ? 'Yes' : 'No',
      p.isActive ? 'Yes' : 'No',
    ]);
    const csv = [header, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\n');
    const stamp = new Date().toISOString().slice(0, 10);
    downloadFile(`tafnoor-products-${stamp}.csv`, csv, 'text/csv;charset=utf-8');
    onToast('Products CSV downloaded');
  }

  function handleExportOrdersCsv() {
    const header = ['Order #', 'Date', 'Customer', 'Phone', 'City', 'Address', 'Status', 'Subtotal (PKR)', 'Discount (PKR)', 'Delivery (PKR)', 'Total (PKR)'];
    const rows = orders.map((o) => [
      o.orderNumber,
      formatPKTDateTime(o.createdAt),
      o.customerName,
      o.phone,
      o.city,
      o.address,
      o.status,
      o.subtotal,
      o.discount,
      o.deliveryFee,
      o.total,
    ]);
    const csv = [header, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\n');
    const stamp = new Date().toISOString().slice(0, 10);
    downloadFile(`tafnoor-orders-${stamp}.csv`, csv, 'text/csv;charset=utf-8');
    onToast('Orders CSV downloaded');
  }

  const viewTabs: Array<{ id: TableView; label: string; count?: number }> = [
    { id: 'products', label: 'Products', count: products.length },
    { id: 'categories', label: 'Categories', count: categories.length },
    { id: 'orders', label: 'Orders', count: orders.length },
    { id: 'customers', label: 'Customers', count: customers.length },
    { id: 'suppliers', label: 'Suppliers', count: suppliers.length },
    { id: 'settings', label: 'Settings' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-[#280726] inline-flex items-center gap-2.5">
            <Database className="w-6 h-6 text-[#C2186A]" />
            Database Overview
          </h1>
          <p className="text-sm text-[#3B0D38]/65 mt-1">
            All essential store records, stock totals, sales summary, and one-click backups in one place.
          </p>
        </div>
        <button
          type="button"
          onClick={async () => {
            await onRefresh();
            await loadOverview();
            onToast('Database refreshed');
          }}
          className="h-10 px-4 rounded-full border border-[#3B0D38]/20 text-xs font-semibold text-[#3B0D38] hover:bg-[#F4E9F1] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Live DB Status Banner */}
      <div className="rounded-2xl bg-[#3B0D38] text-white p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/12 flex items-center justify-center shrink-0 text-[#F5A623]">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <p className="font-semibold text-base text-white">
              Database is live and automatically configured
            </p>
            <p className="text-xs text-white/75 mt-0.5 tabular-nums">
              {overview ? `${overview.engine} · Size: ${formatBytes(overview.fileSizeBytes)}` : 'SQLite (Built-in)'}
              {' · '}
              No manual setup needed. Passwords & sessions are excluded from backups.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={exporting}
            onClick={handleExportJson}
            className="h-10 px-4 rounded-full bg-[#F5A623] hover:bg-[#F9BA4D] text-[#280726] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            Backup JSON
          </button>
          <button
            type="button"
            onClick={handleExportProductsCsv}
            className="h-10 px-3.5 rounded-full bg-white/12 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Products CSV
          </button>
          <button
            type="button"
            onClick={handleExportOrdersCsv}
            className="h-10 px-3.5 rounded-full bg-white/12 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Orders CSV
          </button>
        </div>
      </div>

      {/* Essential Numbers Grid */}
      {loading && !overview ? (
        <div className="py-12 flex items-center justify-center gap-2 text-sm text-[#3B0D38]/70">
          <Loader2 className="w-4 h-4 animate-spin text-[#C2186A]" />
          Loading database summary...
        </div>
      ) : overview ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-[#3B0D38]/10 p-4">
            <p className="text-xs text-[#3B0D38]/60">Total Products</p>
            <p className="mt-1 font-display text-2xl font-bold text-[#280726] tabular-nums">
              {overview.tables.products}
            </p>
            <p className="text-[11px] text-[#3B0D38]/55 mt-0.5 tabular-nums">
              {overview.metrics.totalStockUnits} total units in stock
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-[#3B0D38]/10 p-4">
            <p className="text-xs text-[#3B0D38]/60">Stock Value</p>
            <p className="mt-1 font-display text-xl md:text-2xl font-bold text-[#3B0D38] tabular-nums">
              {formatPKR(overview.metrics.totalInventoryValue)}
            </p>
            <p className="text-[11px] text-[#3B0D38]/55 mt-0.5 tabular-nums">
              {overview.metrics.lowStockCount} low · {overview.metrics.outOfStockCount} sold out
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-[#3B0D38]/10 p-4">
            <p className="text-xs text-[#3B0D38]/60">Total Sales (All Orders)</p>
            <p className="mt-1 font-display text-xl md:text-2xl font-bold text-[#C2186A] tabular-nums">
              {formatPKR(overview.metrics.totalRevenue)}
            </p>
            <p className="text-[11px] text-[#3B0D38]/55 mt-0.5 tabular-nums">
              {overview.tables.orders} orders · {overview.tables.customers} customers
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-[#3B0D38]/10 p-4">
            <p className="text-xs text-[#3B0D38]/60">Suppliers Balance Owed</p>
            <p className="mt-1 font-display text-xl md:text-2xl font-bold text-[#C97D06] tabular-nums">
              {formatPKR(overview.metrics.totalSupplierBalanceOwed)}
            </p>
            <p className="text-[11px] text-[#3B0D38]/55 mt-0.5 tabular-nums">
              {overview.tables.suppliers} suppliers · {overview.tables.categories} categories
            </p>
          </div>
        </div>
      ) : null}

      {/* Quick Actions */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onNavigateTab('products')}
          className="h-9 px-4 rounded-full bg-[#C2186A] hover:bg-[#9E1255] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Package className="w-3.5 h-3.5" />
          Manage / Add Products
        </button>
        <button
          type="button"
          onClick={() => onNavigateTab('orders')}
          className="h-9 px-4 rounded-full bg-[#F4E9F1] hover:bg-[#FCE6F0] text-[#3B0D38] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <ShoppingBag className="w-3.5 h-3.5" />
          Manage Orders
        </button>
        <button
          type="button"
          onClick={() => onNavigateTab('suppliers')}
          className="h-9 px-4 rounded-full bg-[#F4E9F1] hover:bg-[#FCE6F0] text-[#3B0D38] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Truck className="w-3.5 h-3.5" />
          Manage Suppliers
        </button>
      </div>

      {/* Live Records Browser */}
      <div className="bg-white rounded-2xl border border-[#3B0D38]/10 overflow-hidden">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar p-2 border-b border-[#3B0D38]/10 bg-[#FAF5F8]">
          {viewTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTableView(t.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                tableView === t.id
                  ? 'bg-[#3B0D38] text-white'
                  : 'text-[#3B0D38]/75 hover:bg-white'
              }`}
            >
              {t.label}
              {typeof t.count === 'number' ? ` (${t.count})` : ''}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto">
          {tableView === 'products' && (
            products.length === 0 ? (
              <p className="py-10 text-center text-sm text-[#3B0D38]/60">No products stored yet.</p>
            ) : (
              <table className="w-full text-xs md:text-sm text-left">
                <thead className="bg-[#FCF9FA] border-b border-[#3B0D38]/8 text-[#3B0D38]/65">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">ID</th>
                    <th className="py-2.5 px-4 font-semibold">Title</th>
                    <th className="py-2.5 px-4 font-semibold">Category</th>
                    <th className="py-2.5 px-4 font-semibold">Supplier</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Price</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Stock</th>
                    <th className="py-2.5 px-4 font-semibold">Flags</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#3B0D38]/8">
                  {products.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 px-4 tabular-nums text-[#3B0D38]/55">#{p.id}</td>
                      <td className="py-2.5 px-4 font-medium text-[#280726]">{p.title}</td>
                      <td className="py-2.5 px-4 text-[#3B0D38]/75">{p.categoryName}</td>
                      <td className="py-2.5 px-4 text-[#3B0D38]/65">{p.supplierName || '—'}</td>
                      <td className="py-2.5 px-4 text-right tabular-nums font-semibold">
                        {formatPKR(p.effectivePrice)}
                        {p.hasDiscount && <span className="ml-1 text-[11px] text-[#3B0D38]/40 line-through">{formatPKR(p.price)}</span>}
                      </td>
                      <td className="py-2.5 px-4 text-right tabular-nums font-semibold">{p.stock}</td>
                      <td className="py-2.5 px-4 text-[#3B0D38]/70 whitespace-nowrap">
                        {[
                          p.isActive ? 'Live' : 'Hidden',
                          p.isSeasonalPick ? 'Seasonal' : null,
                          p.isLimitedOfferActive ? 'Offer' : null,
                        ].filter(Boolean).join(' · ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          )}

          {tableView === 'categories' && (
            <table className="w-full text-xs md:text-sm text-left">
              <thead className="bg-[#FCF9FA] border-b border-[#3B0D38]/8 text-[#3B0D38]/65">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">ID</th>
                  <th className="py-2.5 px-4 font-semibold">Name</th>
                  <th className="py-2.5 px-4 font-semibold">Slug</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Products</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#3B0D38]/8">
                {categories.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 px-4 tabular-nums text-[#3B0D38]/55">#{c.id}</td>
                    <td className="py-2.5 px-4 font-medium text-[#280726]">{c.name}</td>
                    <td className="py-2.5 px-4 text-[#3B0D38]/60">{c.slug}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums font-semibold">{c.productCount || 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tableView === 'orders' && (
            orders.length === 0 ? (
              <p className="py-10 text-center text-sm text-[#3B0D38]/60">No orders stored yet.</p>
            ) : (
              <table className="w-full text-xs md:text-sm text-left">
                <thead className="bg-[#FCF9FA] border-b border-[#3B0D38]/8 text-[#3B0D38]/65">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Order #</th>
                    <th className="py-2.5 px-4 font-semibold">Customer</th>
                    <th className="py-2.5 px-4 font-semibold">Phone</th>
                    <th className="py-2.5 px-4 font-semibold">City</th>
                    <th className="py-2.5 px-4 font-semibold">Status</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#3B0D38]/8">
                  {orders.map((o) => (
                    <tr key={o.id}>
                      <td className="py-2.5 px-4 font-semibold tabular-nums">{o.orderNumber}</td>
                      <td className="py-2.5 px-4">{o.customerName}</td>
                      <td className="py-2.5 px-4 tabular-nums">{o.phone}</td>
                      <td className="py-2.5 px-4">{o.city}</td>
                      <td className="py-2.5 px-4">{o.status}</td>
                      <td className="py-2.5 px-4 text-right tabular-nums font-semibold">{formatPKR(o.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          )}

          {tableView === 'customers' && (
            customers.length === 0 ? (
              <p className="py-10 text-center text-sm text-[#3B0D38]/60">No customers stored yet.</p>
            ) : (
              <table className="w-full text-xs md:text-sm text-left">
                <thead className="bg-[#FCF9FA] border-b border-[#3B0D38]/8 text-[#3B0D38]/65">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Name</th>
                    <th className="py-2.5 px-4 font-semibold">Phone</th>
                    <th className="py-2.5 px-4 font-semibold">City</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Orders</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Total Spent</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#3B0D38]/8">
                  {customers.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 px-4 font-medium">{c.name}</td>
                      <td className="py-2.5 px-4 tabular-nums">{c.phone}</td>
                      <td className="py-2.5 px-4">{c.city}</td>
                      <td className="py-2.5 px-4 text-right tabular-nums">{c.orderCount}</td>
                      <td className="py-2.5 px-4 text-right tabular-nums font-semibold">{formatPKR(c.totalSpent)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          )}

          {tableView === 'suppliers' && (
            suppliers.length === 0 ? (
              <p className="py-10 text-center text-sm text-[#3B0D38]/60">No suppliers stored yet.</p>
            ) : (
              <table className="w-full text-xs md:text-sm text-left">
                <thead className="bg-[#FCF9FA] border-b border-[#3B0D38]/8 text-[#3B0D38]/65">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Name</th>
                    <th className="py-2.5 px-4 font-semibold">Phone</th>
                    <th className="py-2.5 px-4 font-semibold">Items Supplied</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Balance Owed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#3B0D38]/8">
                  {suppliers.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2.5 px-4 font-medium">{s.name}</td>
                      <td className="py-2.5 px-4 tabular-nums">{s.phone || '—'}</td>
                      <td className="py-2.5 px-4">{s.itemsSupplied || '—'}</td>
                      <td className="py-2.5 px-4 text-right tabular-nums font-semibold">{formatPKR(s.balanceOwed)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          )}

          {tableView === 'settings' && (
            <dl className="divide-y divide-[#3B0D38]/8 text-sm">
              {[
                ['Store Name', settings.storeName],
                ['Tagline', settings.tagline],
                ['City', settings.city],
                ['WhatsApp Display', settings.whatsappDisplay],
                ['WhatsApp Link (wa.me)', `https://wa.me/${settings.whatsappLink}`],
                ['Delivery Text', settings.deliveryText],
                ['Low-Stock Threshold', `${settings.lowStockThreshold} units`],
              ].map(([k, v]) => (
                <div key={k} className="grid grid-cols-1 sm:grid-cols-3 gap-1 px-4 py-3">
                  <dt className="font-semibold text-[#3B0D38]/70">{k}</dt>
                  <dd className="sm:col-span-2 text-[#280726] break-all">{v}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </div>
    </div>
  );
}
