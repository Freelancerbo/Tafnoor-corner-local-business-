import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Database,
  ExternalLink,
  Globe,
  LayoutDashboard,
  Loader2,
  LogOut,
  MessageSquareHeart,
  Package,
  Settings,
  ShoppingBag,
  Tag,
  Truck,
  Users,
  Wand2,
} from 'lucide-react';
import type {
  AdminAuthStatus,
  AdminDashboard,
  Category,
  CustomerRecord,
  OrderRecord,
  Product,
  StoreSettings,
  SupplierRecord,
} from '../types';
import { formatPKR, formatPKTDateTime } from '../lib/format';
import { AdminAuthGate } from '../components/admin/AdminAuthGate';
import { AdminProductsTab } from '../components/admin/AdminProductsTab';
import { AdminOrdersTab } from '../components/admin/AdminOrdersTab';
import {
  AdminCustomersTab,
  AdminSuppliersTab,
} from '../components/admin/AdminSuppliersCustomersTabs';
import { AdminSettingsTab } from '../components/admin/AdminSettingsTab';
import { AdminDatabaseTab } from '../components/admin/AdminDatabaseTab';
import { AdminAnalyticsTab } from '../components/admin/AdminAnalyticsTab';
import { AdminCommunityTab } from '../components/admin/AdminCommunityTab';
import { AdminAiImporterTab } from '../components/admin/AdminAiImporterTab';
import { AdminDropshippingTab } from '../components/admin/AdminDropshippingTab';
import { AdminCouponsTab } from '../components/admin/AdminCouponsTab';
import { AdminCloudSyncBar } from '../components/admin/AdminCloudSyncBar';

type AdminTab = 'dashboard' | 'analytics' | 'orders' | 'products' | 'ai' | 'dropshipping' | 'coupons' | 'community' | 'customers' | 'suppliers' | 'database' | 'settings';

export function AdminPanel() {
  // Keep admin bearer token strictly in React memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');

  const [dashboard, setDashboard] = useState<AdminDashboard | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [initialDataLoaded, setInitialDataLoaded] = useState(false);
  const [syncVersion, setSyncVersion] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((p) => (p === msg ? null : p)), 2600);
  }, []);

  const checkAuthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/auth/status');
      const data = (await res.json()) as AdminAuthStatus;
      setAuthStatus(data);
    } finally {
      setLoadingAuth(false);
    }
  }, []);

  useEffect(() => {
    checkAuthStatus();
  }, [checkAuthStatus]);

  const loadAllAdminData = useCallback(async (activeToken: string) => {
    setLoadingData(true);
    try {
      const headers = { Authorization: `Bearer ${activeToken}` };
      const [dashRes, prodRes, catRes, ordRes, custRes, supRes, setRes] = await Promise.all([
        fetch('/api/admin/dashboard', { headers }),
        fetch('/api/admin/products', { headers }),
        fetch('/api/admin/categories', { headers }),
        fetch('/api/admin/orders', { headers }),
        fetch('/api/admin/customers', { headers }),
        fetch('/api/admin/suppliers', { headers }),
        fetch('/api/admin/settings', { headers }),
      ]);

      if (dashRes.status === 401) {
        setToken(null);
        showToast('Session expired. Please sign in again.');
        return;
      }

      const [dashD, prodD, catD, ordD, custD, supD, setD] = await Promise.all([
        dashRes.json(),
        prodRes.json(),
        catRes.json(),
        ordRes.json(),
        custRes.json(),
        supRes.json(),
        setRes.json(),
      ]);

      setDashboard(dashD as AdminDashboard);
      setProducts(prodD.products || []);
      setCategories(catD.categories || []);
      setOrders(ordD.orders || []);
      setCustomers(custD.customers || []);
      setSuppliers(supD.suppliers || []);
      setSettings(setD.settings as StoreSettings);
      setInitialDataLoaded(true);
    } finally {
      setLoadingData(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (token) {
      loadAllAdminData(token);
    }
  }, [token, loadAllAdminData]);

  async function handleLogout() {
    if (token) {
      await fetch('/api/admin/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    setToken(null);
    setDashboard(null);
    setInitialDataLoaded(false);
    await checkAuthStatus();
  }

  if (loadingAuth || !authStatus) {
    return (
      <div className="min-h-screen bg-[#3B0D38] text-white flex items-center justify-center gap-2 text-sm">
        <Loader2 className="w-5 h-5 animate-spin text-[#F5A623]" />
        Checking access...
      </div>
    );
  }

  if (!token) {
    return (
      <AdminAuthGate
        status={authStatus}
        onAuthenticated={(newToken, email) => {
          setAuthStatus((prev) => (prev ? { ...prev, setupRequired: false, authenticated: true, email } : prev));
          setToken(newToken);
        }}
      />
    );
  }

  const tabs: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'analytics', label: 'Analysis', icon: BarChart3 },
    { id: 'orders', label: 'Orders', icon: ShoppingBag },
    { id: 'products', label: 'Products', icon: Package },
    { id: 'ai', label: 'AI Importer', icon: Wand2 },
    { id: 'dropshipping', label: 'Dropshipping AI', icon: Globe },
    { id: 'coupons', label: 'Coupons', icon: Tag },
    { id: 'community', label: 'Demands & Reviews', icon: MessageSquareHeart },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'suppliers', label: 'Suppliers', icon: Truck },
    { id: 'database', label: 'Database', icon: Database },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const bumpSync = useCallback(() => {
    setSyncVersion((v) => v + 1);
  }, []);

  const refresh = async () => {
    await loadAllAdminData(token);
    bumpSync();
  };

  const reloadWithoutBump = async () => {
    await loadAllAdminData(token);
  };

  return (
    <div className="min-h-screen bg-[#FAF5F8] text-[#280726] flex flex-col lg:flex-row">
      {/* Sidebar (desktop) / Top bar (mobile) */}
      <aside className="bg-[#3B0D38] text-white lg:w-64 shrink-0 flex flex-col">
        <div className="px-5 py-4 flex items-center justify-between border-b border-white/10">
          <div>
            <p className="font-display text-lg font-bold leading-tight">
              {settings?.storeName || 'Tafnoor Corner'}
            </p>
            <p className="text-[11px] text-[#F5A623]">Owner Admin</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Sign out"
            className="lg:hidden p-2 rounded-lg text-white/80 hover:bg-white/10 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex lg:flex-col overflow-x-auto no-scrollbar gap-1 p-2 lg:p-3 flex-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs lg:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#C2186A] text-white'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="hidden lg:flex flex-col gap-2 p-4 border-t border-white/10 text-xs">
          <a
            href="/"
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-white/80 hover:bg-white/10 hover:text-white"
          >
            <ExternalLink className="w-4 h-4" />
            View Public Store
          </a>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-white/80 hover:bg-white/10 hover:text-white cursor-pointer text-left"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
          <p className="px-3 pt-1 text-[11px] text-white/50 truncate">{authStatus.email}</p>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 p-4 md:p-8 max-w-6xl w-full mx-auto">
        <AdminCloudSyncBar
          token={token}
          localDataReady={initialDataLoaded}
          localProductCount={products.length}
          localOrderCount={orders.length}
          syncVersion={syncVersion}
          onRestored={reloadWithoutBump}
          onToast={showToast}
        />
        {loadingData && !dashboard ? (
          <div className="py-24 flex items-center justify-center gap-2 text-sm text-[#3B0D38]/70">
            <Loader2 className="w-5 h-5 animate-spin text-[#C2186A]" />
            Loading store data...
          </div>
        ) : activeTab === 'dashboard' && dashboard ? (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-2xl md:text-3xl font-bold text-[#280726]">
                Dashboard
              </h1>
              <p className="text-sm text-[#3B0D38]/65">
                Today&apos;s snapshot for {settings?.storeName || 'Tafnoor Corner'}.
              </p>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-2xl border border-[#3B0D38]/10 p-5 card-lift">
                <p className="text-xs font-medium text-[#3B0D38]/60">Today&apos;s Orders</p>
                <p className="mt-2 font-display text-3xl font-bold text-[#280726] tabular-nums">
                  {dashboard.todayOrders}
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-[#3B0D38]/10 p-5 card-lift">
                <p className="text-xs font-medium text-[#3B0D38]/60">Today&apos;s Sales</p>
                <p className="mt-2 font-display text-2xl md:text-3xl font-bold text-[#C2186A] tabular-nums">
                  {formatPKR(dashboard.todaySales)}
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-[#3B0D38]/10 p-5 card-lift">
                <p className="text-xs font-medium text-[#3B0D38]/60">Pending Orders</p>
                <p className="mt-2 font-display text-3xl font-bold text-[#3B0D38] tabular-nums">
                  {dashboard.pendingOrders}
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-[#3B0D38]/10 p-5 card-lift">
                <p className="text-xs font-medium text-[#3B0D38]/60">Low-Stock Alerts</p>
                <p className="mt-2 font-display text-3xl font-bold text-[#C97D06] tabular-nums">
                  {dashboard.lowStockProducts.length}
                </p>
              </div>
            </div>

            {/* Owner Quick Actions Launchpad */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <button
                type="button"
                onClick={() => setActiveTab('dropshipping')}
                className="p-4 rounded-2xl bg-[#3B0D38] hover:bg-[#4F164B] text-white text-left transition-all active:scale-[0.98] cursor-pointer space-y-1"
              >
                <Globe className="w-5 h-5 text-[#F5A623]" />
                <p className="text-sm font-bold pt-1">Dropshipping AI</p>
                <p className="text-[11px] text-white/70">HHC &amp; Arabia auto-list</p>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('products')}
                className="p-4 rounded-2xl bg-white hover:border-[#C2186A]/40 border border-[#3B0D38]/10 text-[#280726] text-left transition-all active:scale-[0.98] cursor-pointer space-y-1"
              >
                <Package className="w-5 h-5 text-[#C2186A]" />
                <p className="text-sm font-bold pt-1">Manage Products</p>
                <p className="text-[11px] text-[#3B0D38]/60 tabular-nums">{dashboard.totalProducts} listed items</p>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('orders')}
                className="p-4 rounded-2xl bg-white hover:border-[#C2186A]/40 border border-[#3B0D38]/10 text-[#280726] text-left transition-all active:scale-[0.98] cursor-pointer space-y-1"
              >
                <ShoppingBag className="w-5 h-5 text-[#3B0D38]" />
                <p className="text-sm font-bold pt-1">Orders &amp; Slips</p>
                <p className="text-[11px] text-[#3B0D38]/60 tabular-nums">{dashboard.pendingOrders} pending</p>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('analytics')}
                className="p-4 rounded-2xl bg-white hover:border-[#C2186A]/40 border border-[#3B0D38]/10 text-[#280726] text-left transition-all active:scale-[0.98] cursor-pointer space-y-1"
              >
                <BarChart3 className="w-5 h-5 text-[#C97D06]" />
                <p className="text-sm font-bold pt-1">Profit &amp; Analysis</p>
                <p className="text-[11px] text-[#3B0D38]/60">Sales, margin &amp; cities</p>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Low Stock Alerts */}
              <div className="bg-white rounded-2xl border border-[#3B0D38]/10 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold text-[#280726] inline-flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-[#C97D06]" />
                    Low-Stock Alerts (≤ {dashboard.lowStockThreshold})
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('products')}
                    className="text-xs font-semibold text-[#C2186A] cursor-pointer"
                  >
                    Manage Stock
                  </button>
                </div>
                {dashboard.lowStockProducts.length === 0 ? (
                  <p className="text-sm text-[#3B0D38]/60 py-6 text-center">
                    {dashboard.totalProducts === 0
                      ? 'Add products to track stock levels here.'
                      : 'All products are well stocked.'}
                  </p>
                ) : (
                  <ul className="divide-y divide-[#3B0D38]/8">
                    {dashboard.lowStockProducts.map((p) => (
                      <li key={p.id} className="py-2.5 flex items-center justify-between text-sm">
                        <span className="font-medium text-[#280726] truncate pr-3">{p.title}</span>
                        <span className={`font-semibold tabular-nums whitespace-nowrap ${p.stock === 0 ? 'text-[#9E1255]' : 'text-[#C97D06]'}`}>
                          {p.stock === 0 ? 'Sold out' : `${p.stock} left`}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Recent Orders */}
              <div className="bg-white rounded-2xl border border-[#3B0D38]/10 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold text-[#280726]">Recent Orders</h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('orders')}
                    className="text-xs font-semibold text-[#C2186A] cursor-pointer"
                  >
                    View All
                  </button>
                </div>
                {dashboard.recentOrders.length === 0 ? (
                  <p className="text-sm text-[#3B0D38]/60 py-6 text-center">
                    No orders received yet.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#3B0D38]/8">
                    {dashboard.recentOrders.map((o) => (
                      <li key={o.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                        <div className="min-w-0">
                          <p className="font-semibold text-[#280726] truncate tabular-nums">
                            {o.orderNumber} · {o.customerName}
                          </p>
                          <p className="text-xs text-[#3B0D38]/55">
                            {o.status} · {formatPKTDateTime(o.createdAt)}
                          </p>
                        </div>
                        <span className="font-semibold tabular-nums text-[#3B0D38] whitespace-nowrap">
                          {formatPKR(o.total)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        ) : activeTab === 'analytics' ? (
          <AdminAnalyticsTab
            token={token}
            onNavigateTab={(t) => setActiveTab(t)}
          />
        ) : activeTab === 'community' && settings ? (
          <AdminCommunityTab
            token={token}
            settings={settings}
            onToast={showToast}
            onMutated={bumpSync}
          />
        ) : activeTab === 'products' ? (
          <AdminProductsTab
            token={token}
            products={products}
            categories={categories}
            suppliers={suppliers}
            onRefresh={refresh}
            onToast={showToast}
            onOpenAiImporter={() => setActiveTab('ai')}
          />
        ) : activeTab === 'ai' ? (
          <AdminAiImporterTab
            token={token}
            categories={categories}
            suppliers={suppliers}
            onRefresh={refresh}
            onToast={showToast}
            onNavigateProducts={() => setActiveTab('products')}
          />
        ) : activeTab === 'dropshipping' ? (
          <AdminDropshippingTab
            token={token}
            categories={categories}
            suppliers={suppliers}
            products={products}
            onRefresh={refresh}
            onToast={showToast}
            onNavigateProducts={() => setActiveTab('products')}
          />
        ) : activeTab === 'coupons' ? (
          <AdminCouponsTab token={token} onToast={showToast} onMutated={bumpSync} />
        ) : activeTab === 'orders' && settings ? (
          <AdminOrdersTab
            token={token}
            orders={orders}
            settings={settings}
            onRefresh={refresh}
            onToast={showToast}
          />
        ) : activeTab === 'customers' ? (
          <AdminCustomersTab
            customers={customers}
            storeName={settings?.storeName || 'Tafnoor Corner'}
          />
        ) : activeTab === 'suppliers' ? (
          <AdminSuppliersTab
            token={token}
            suppliers={suppliers}
            onRefresh={refresh}
            onToast={showToast}
          />
        ) : activeTab === 'database' && settings ? (
          <AdminDatabaseTab
            token={token}
            products={products}
            categories={categories}
            orders={orders}
            customers={customers}
            suppliers={suppliers}
            settings={settings}
            onNavigateTab={(t) => setActiveTab(t)}
            onRefresh={refresh}
            onToast={showToast}
          />
        ) : activeTab === 'settings' && settings ? (
          <AdminSettingsTab
            token={token}
            settings={settings}
            usesEnvPassword={authStatus.usesEnvPassword}
            onRefresh={refresh}
            onTokenRotated={(t) => setToken(t)}
            onToast={showToast}
          />
        ) : null}
      </main>

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 px-5 py-2.5 rounded-full bg-[#280726] text-white text-xs font-medium shadow-xl"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
