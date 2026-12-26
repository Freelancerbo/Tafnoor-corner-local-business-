import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  AlertCircle,
  Cloud,
  CloudCheck,
  CloudDownload,
  CloudUpload,
  Loader2,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { firebaseAuth, googleProvider } from '../../lib/firebase';
import {
  pullFullStoreFromCloud,
  pushFullStoreToCloud,
  type CloudSnapshotPayload,
} from '../../lib/cloudStore';

const ALLOWED_ADMIN_EMAILS = new Set([
  'haidertafseer3@gmail.com',
  'workerst6@gmail.com',
]);

function isAuthorizedAdmin(user: User | null): boolean {
  if (!user || !user.email) return false;
  return user.emailVerified && ALLOWED_ADMIN_EMAILS.has(user.email.toLowerCase());
}

function countSnapshotItems(snap: CloudSnapshotPayload): number {
  return (
    snap.products.length +
    snap.orders.length +
    snap.demands.length +
    snap.feedback.length +
    snap.suppliers.length +
    snap.coupons.length +
    snap.customers.length
  );
}

interface AdminCloudSyncBarProps {
  token: string;
  localDataReady: boolean;
  localProductCount: number;
  localOrderCount: number;
  syncVersion: number;
  onRestored: () => Promise<void> | void;
  onToast: (msg: string) => void;
}

export function AdminCloudSyncBar({
  token,
  localDataReady,
  localProductCount,
  localOrderCount,
  syncVersion,
  onRestored,
  onToast,
}: AdminCloudSyncBarProps) {
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [busy, setBusy] = useState<'connect' | 'backup' | 'restore' | 'disconnect' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [cloudSummary, setCloudSummary] = useState<{ products: number; feedback: number; demands: number; orders: number } | null>(null);

  const checkedUidRef = useRef<string | null>(null);
  const cloudProductsRef = useRef<number>(0);
  const lastPushedVersionRef = useRef<number>(0);
  const restoringRef = useRef<boolean>(false);

  const fetchLocalSnapshot = useCallback(async (): Promise<CloudSnapshotPayload | null> => {
    const res = await fetch('/api/admin/cloud/snapshot', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { snapshot?: CloudSnapshotPayload };
    return data.snapshot || null;
  }, [token]);

  const performRestore = useCallback(
    async (silentIfEmpty = false) => {
      if (restoringRef.current) return;
      restoringRef.current = true;
      setBusy('restore');
      setError(null);
      try {
        const cloud = await pullFullStoreFromCloud();
        const total = countSnapshotItems(cloud);
        cloudProductsRef.current = cloud.products.length;
        setCloudSummary({
          products: cloud.products.length,
          feedback: cloud.feedback.length,
          demands: cloud.demands.length,
          orders: cloud.orders.length,
        });

        if (total === 0) {
          if (!silentIfEmpty) {
            onToast('Cloud backup is currently empty. Add items and press Backup Now.');
          }
          return;
        }

        const res = await fetch('/api/admin/cloud/restore', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(cloud),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || 'Could not restore cloud data to local store.');
        }
        await onRestored();
        setLastSyncedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
        onToast(
          `Restored ${cloud.products.length} products, ${cloud.orders.length} orders, ${cloud.demands.length} demands & ${cloud.feedback.length} reviews from Cloud.`
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Cloud restore failed.');
      } finally {
        restoringRef.current = false;
        setBusy(null);
      }
    },
    [token, onRestored, onToast]
  );

  const performBackup = useCallback(
    async (isAuto = false) => {
      setBusy('backup');
      setError(null);
      try {
        const snap = await fetchLocalSnapshot();
        if (!snap) {
          throw new Error('Could not read local store snapshot.');
        }

        // CRITICAL ZERO-DATA-LOSS GUARD: never auto-overwrite non-empty cloud catalog with empty local DB
        if (isAuto && snap.products.length === 0 && cloudProductsRef.current > 0) {
          setBusy(null);
          return;
        }

        const totalLocal = countSnapshotItems(snap);
        if (isAuto && totalLocal === 0 && cloudProductsRef.current > 0) {
          setBusy(null);
          return;
        }

        await pushFullStoreToCloud(snap);
        cloudProductsRef.current = snap.products.length;
        setCloudSummary({
          products: snap.products.length,
          feedback: snap.feedback.length,
          demands: snap.demands.length,
          orders: snap.orders.length,
        });
        setLastSyncedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
        if (!isAuto) {
          onToast(
            `Saved to Cloud permanently: ${snap.products.length} products, ${snap.orders.length} orders, ${snap.demands.length} demands & ${snap.feedback.length} reviews.`
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Cloud backup failed.';
        if (!isAuto) {
          setError(msg.includes('permission-denied') ? 'Sign in with haidertafseer3@gmail.com or workerst6@gmail.com to save to Cloud.' : 'Could not sync to Cloud right now. Please try again.');
        }
      } finally {
        setBusy(null);
      }
    },
    [fetchLocalSnapshot, onToast]
  );

  // Track Firebase Google auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(firebaseAuth, async (user) => {
      if (user && !isAuthorizedAdmin(user)) {
        await signOut(firebaseAuth).catch(() => {});
        setGoogleUser(null);
        setError('Please sign in with haidertafseer3@gmail.com or workerst6@gmail.com for Cloud Sync.');
      } else {
        setGoogleUser(user);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Safe initial check on connect: restore first if local store is empty and cloud has data
  useEffect(() => {
    if (!authReady || !googleUser || !localDataReady) return;
    if (checkedUidRef.current === googleUser.uid) return;
    checkedUidRef.current = googleUser.uid;
    lastPushedVersionRef.current = syncVersion;

    let cancelled = false;
    (async () => {
      try {
        const cloud = await pullFullStoreFromCloud();
        if (cancelled) return;
        const cloudTotal = countSnapshotItems(cloud);
        cloudProductsRef.current = cloud.products.length;
        setCloudSummary({
          products: cloud.products.length,
          feedback: cloud.feedback.length,
          demands: cloud.demands.length,
          orders: cloud.orders.length,
        });

        const localLooksEmpty = localProductCount === 0 && localOrderCount === 0;
        if (localLooksEmpty && cloudTotal > 0) {
          await performRestore(true);
        } else if (!localLooksEmpty) {
          const snap = await fetchLocalSnapshot();
          if (cancelled || !snap) return;
          if (snap.products.length >= cloud.products.length) {
            await pushFullStoreToCloud(snap);
            cloudProductsRef.current = snap.products.length;
            setCloudSummary({
              products: snap.products.length,
              feedback: snap.feedback.length,
              demands: snap.demands.length,
              orders: snap.orders.length,
            });
            setLastSyncedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError('Connected to Google, waiting to verify Cloud access. Try pressing Restore or Backup.');
          console.warn('Initial cloud check warning:', err);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, googleUser, localDataReady, localProductCount, localOrderCount, syncVersion, fetchLocalSnapshot, performRestore]);

  // Debounced auto-backup whenever admin saves changes
  useEffect(() => {
    if (!googleUser || !localDataReady) return;
    if (checkedUidRef.current !== googleUser.uid) return;
    if (syncVersion <= lastPushedVersionRef.current) return;

    lastPushedVersionRef.current = syncVersion;
    const timer = window.setTimeout(() => {
      void performBackup(true);
    }, 1400);

    return () => window.clearTimeout(timer);
  }, [googleUser, localDataReady, syncVersion, performBackup]);

  async function handleConnect() {
    setBusy('connect');
    setError(null);
    try {
      const cred = await signInWithPopup(firebaseAuth, googleProvider);
      if (!isAuthorizedAdmin(cred.user)) {
        await signOut(firebaseAuth).catch(() => {});
        setError('Access restricted to owner Gmail (haidertafseer3@gmail.com or workerst6@gmail.com).');
        return;
      }
      checkedUidRef.current = null;
      onToast('Cloud Sync connected!');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('popup-closed-by-user')) {
        setError(null);
      } else if (msg.includes('popup-blocked')) {
        setError('Browser blocked the sign-in popup. Please allow popups and try again.');
      } else {
        setError('Could not connect Google Cloud Sync. Please try again.');
      }
    } finally {
      setBusy(null);
    }
  }

  async function handleDisconnect() {
    setBusy('disconnect');
    setError(null);
    try {
      await signOut(firebaseAuth);
      checkedUidRef.current = null;
      setLastSyncedAt(null);
      onToast('Cloud Sync disconnected.');
    } finally {
      setBusy(null);
    }
  }

  if (!authReady) return null;

  return (
    <div className="mb-5 rounded-2xl border border-[#3B0D38]/12 bg-white px-4 py-3 shadow-xs">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl shrink-0 flex items-center justify-center ${
              googleUser ? 'bg-emerald-50 text-emerald-700' : 'bg-[#F4E9F1] text-[#C2186A]'
            }`}
          >
            {googleUser ? <CloudCheck className="w-4.5 h-4.5" /> : <Cloud className="w-4.5 h-4.5" />}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <p className="text-xs sm:text-sm font-bold text-[#280726]">
                {googleUser ? 'Permanent Cloud Sync Active' : 'Permanent Cloud Backup (Recommended)'}
              </p>
              {googleUser && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {googleUser.email}
                </span>
              )}
            </div>
            <p className="text-[11px] sm:text-xs text-[#3B0D38]/65 mt-0.5 truncate">
              {googleUser ? (
                cloudSummary ? (
                  <>
                    Cloud vault: <span className="tabular-nums font-medium">{cloudSummary.products}</span> products ·{' '}
                    <span className="tabular-nums font-medium">{cloudSummary.orders}</span> orders ·{' '}
                    <span className="tabular-nums font-medium">{cloudSummary.demands}</span> demands ·{' '}
                    <span className="tabular-nums font-medium">{cloudSummary.feedback}</span> reviews
                    {lastSyncedAt ? ` · Synced ${lastSyncedAt}` : ''}
                  </>
                ) : (
                  'Checking permanent cloud vault...'
                )
              ) : (
                'Connect Google once so products, feedback, demands & orders never disappear after restarts.'
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!googleUser ? (
            <button
              type="button"
              onClick={handleConnect}
              disabled={busy !== null}
              className="h-9 px-4 rounded-full bg-[#3B0D38] hover:bg-[#4F164B] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {busy === 'connect' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Cloud className="w-3.5 h-3.5 text-[#F5A623]" />
              )}
              Connect Cloud Sync
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => void performBackup(false)}
                disabled={busy !== null}
                className="h-8 px-3.5 rounded-full bg-[#C2186A] hover:bg-[#9E1255] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                {busy === 'backup' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CloudUpload className="w-3.5 h-3.5" />
                )}
                Backup Now
              </button>
              <button
                type="button"
                onClick={() => void performRestore(false)}
                disabled={busy !== null}
                className="h-8 px-3.5 rounded-full border border-[#3B0D38]/20 hover:bg-[#F4E9F1] text-[#3B0D38] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                {busy === 'restore' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CloudDownload className="w-3.5 h-3.5" />
                )}
                Restore
              </button>
              <button
                type="button"
                onClick={handleDisconnect}
                disabled={busy !== null}
                aria-label="Disconnect Cloud Sync"
                title="Disconnect Google Cloud Sync"
                className="h-8 w-8 rounded-full border border-[#3B0D38]/15 hover:bg-[#F4E9F1] text-[#3B0D38]/70 flex items-center justify-center cursor-pointer disabled:opacity-60"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="mt-2.5 flex items-start gap-2 rounded-xl bg-[#FCE6F0] text-[#9E1255] text-xs px-3 py-2">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
