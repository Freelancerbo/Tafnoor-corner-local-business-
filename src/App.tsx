import { useCallback, useEffect, useState } from 'react';
import { Storefront } from './pages/Storefront';
import { AdminPanel } from './pages/AdminPanel';
import { CustomerLoginPage } from './pages/CustomerLoginPage';
import type { CustomerProfile } from './types';

export default function App() {
  const [pathname, setPathname] = useState(() => window.location.pathname);
  const [customer, setCustomer] = useState<CustomerProfile | null>(null);
  const [customerToken, setCustomerToken] = useState<string | null>(null);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Restore lightweight customer session via HttpOnly cookie on load
  useEffect(() => {
    if (pathname.startsWith('/admin')) return;
    let active = true;
    fetch('/api/customer/me', {
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    })
      .then(async (res) => {
        if (!res.ok) return null;
        const data = await res.json();
        return data.customer as CustomerProfile | null;
      })
      .then((c) => {
        if (active && c) setCustomer(c);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [pathname]);

  const navigateTo = useCallback((nextPath: string) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setPathname(nextPath);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleCustomerLoginSuccess = useCallback(
    (profile: CustomerProfile, token: string) => {
      setCustomer(profile);
      setCustomerToken(token || null);
      navigateTo('/');
    },
    [navigateTo]
  );

  const handleCustomerLogout = useCallback(async () => {
    try {
      const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
      if (customerToken) {
        headers.Authorization = `Bearer ${customerToken}`;
      }
      await fetch('/api/customer/logout', {
        method: 'POST',
        headers,
      });
    } catch {
      // Clear local state regardless of transient network error
    }
    setCustomer(null);
    setCustomerToken(null);
  }, [customerToken]);

  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    return <AdminPanel />;
  }

  if (pathname === '/login' || pathname.startsWith('/login/')) {
    return (
      <CustomerLoginPage
        customer={customer}
        onLoginSuccess={handleCustomerLoginSuccess}
        onLogout={handleCustomerLogout}
        onNavigateHome={() => navigateTo('/')}
      />
    );
  }

  return (
    <Storefront
      customer={customer}
      onOpenLogin={() => navigateTo('/login')}
      onLogoutCustomer={handleCustomerLogout}
    />
  );
}
