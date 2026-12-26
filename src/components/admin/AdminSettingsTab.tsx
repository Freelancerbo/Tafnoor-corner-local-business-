import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { AlertCircle, Check, CheckCircle2, ImagePlus, Loader2, Mail, Palette, Send, Shield } from 'lucide-react';
import type { StoreSettings, StoreThemeTemplate } from '../../types';
import { STORE_THEMES, resolveThemeTemplate } from '../../lib/storeThemes';
import { SmartImage } from '../SmartImage';

interface AdminSettingsTabProps {
  token: string;
  settings: StoreSettings;
  usesEnvPassword: boolean;
  onRefresh: () => Promise<void>;
  onTokenRotated: (newToken: string) => void;
  onToast: (msg: string) => void;
}

export function AdminSettingsTab({
  token,
  settings,
  usesEnvPassword,
  onRefresh,
  onTokenRotated,
  onToast,
}: AdminSettingsTabProps) {
  const [storeName, setStoreName] = useState(settings.storeName);
  const [tagline, setTagline] = useState(settings.tagline);
  const [logoUrl, setLogoUrl] = useState(settings.logoUrl);
  const [whatsappDisplay, setWhatsappDisplay] = useState(settings.whatsappDisplay);
  const [deliveryText, setDeliveryText] = useState(settings.deliveryText);
  const [city, setCity] = useState(settings.city);
  const [lowStockThreshold, setLowStockThreshold] = useState(String(settings.lowStockThreshold));
  const [themeTemplate, setThemeTemplate] = useState<StoreThemeTemplate>(
    resolveThemeTemplate(settings.themeTemplate)
  );
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Email delivery status & test sender (no API key input UI — secrets live strictly in server env)
  const [emailConfigured, setEmailConfigured] = useState<boolean | null>(null);
  const [emailProvider, setEmailProvider] = useState<string | null>(null);
  const [testEmailTo, setTestEmailTo] = useState('');
  const [sendingTest, setSendingTest] = useState(false);
  const [testFeedback, setTestFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  useEffect(() => {
    fetch('/api/admin/email/status', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((d) => {
        setEmailConfigured(Boolean(d.configured));
        setEmailProvider(d.provider || null);
      })
      .catch(() => {
        setEmailConfigured(false);
      });
  }, [token]);

  async function handleSendTestEmail() {
    if (!testEmailTo.trim()) return;
    setSendingTest(true);
    setTestFeedback(null);
    try {
      const res = await fetch('/api/admin/email/test', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ toEmail: testEmailTo.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTestFeedback({ ok: false, msg: data.error || 'Could not send test email.' });
      } else {
        setTestFeedback({ ok: true, msg: `Test email sent via ${data.provider || 'email provider'}!` });
        setTestEmailTo('');
      }
    } catch {
      setTestFeedback({ ok: false, msg: 'Network error while testing email.' });
    } finally {
      setSendingTest(false);
    }
  }

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);

  async function handleLogoUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed.');
      setLogoUrl(data.url as string);
      onToast('Logo uploaded — click Save Settings to apply');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Logo upload failed.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          storeName: storeName.trim(),
          tagline: tagline.trim(),
          logoUrl: logoUrl.trim(),
          whatsappDisplay: whatsappDisplay.trim(),
          deliveryText: deliveryText.trim(),
          city: city.trim(),
          lowStockThreshold: Math.max(1, Math.min(100, Number(lowStockThreshold) || 5)),
          themeTemplate,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not save settings.');
        return;
      }
      onToast('Store settings saved');
      await onRefresh();
    } catch {
      setError('Network error while saving settings.');
    } finally {
      setSaving(false);
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setPwError(null);
    if (newPassword !== confirmPassword) {
      setPwError('New passwords do not match.');
      return;
    }
    setPwSaving(true);
    try {
      const res = await fetch('/api/admin/auth/change-password', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPwError(data.error || 'Could not update password.');
        return;
      }
      if (data.token) onTokenRotated(data.token as string);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onToast('Owner password updated');
    } catch {
      setPwError('Network error while updating password.');
    } finally {
      setPwSaving(false);
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h2 className="font-display text-2xl font-bold text-[#280726]">Store Settings</h2>
        <p className="text-sm text-[#3B0D38]/65">
          Update your store name, logo, WhatsApp number, and delivery message.
        </p>
      </div>

      <form onSubmit={handleSaveSettings} className="bg-white rounded-2xl border border-[#3B0D38]/10 p-6 space-y-4">
        {error && (
          <div className="flex items-start gap-2 rounded-xl bg-[#FCE6F0] text-[#9E1255] text-xs px-3.5 py-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full overflow-hidden border border-[#3B0D38]/15 shrink-0 bg-[#F6EFF3]">
            <SmartImage src={logoUrl} alt={storeName} fallbackLabel="Logo" className="w-full h-full" />
          </div>
          <div className="flex-1 space-y-2">
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F4E9F1] hover:bg-[#FCE6F0] text-[#3B0D38] text-xs font-semibold cursor-pointer">
                {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />}
                Upload Logo
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
              </label>
              {logoUrl && (
                <button
                  type="button"
                  onClick={() => setLogoUrl('')}
                  className="px-3 py-1.5 rounded-full text-xs text-[#9E1255] hover:bg-[#FCE6F0] cursor-pointer"
                >
                  Remove
                </button>
              )}
            </div>
            <input
              type="url"
              value={logoUrl}
              onChange={(e) => setLogoUrl(e.target.value)}
              placeholder="Or paste logo image URL"
              className="w-full h-9 px-3 rounded-lg bg-[#FCF9FA] border border-[#3B0D38]/15 text-xs focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#3B0D38] mb-1">Store Name *</label>
            <input
              type="text"
              required
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#3B0D38] mb-1">WhatsApp Number *</label>
            <input
              type="tel"
              required
              value={whatsappDisplay}
              onChange={(e) => setWhatsappDisplay(e.target.value)}
              placeholder="03099709880"
              className="w-full h-11 px-3.5 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#3B0D38] mb-1">Tagline</label>
          <input
            type="text"
            required
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            className="w-full h-11 px-3.5 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#3B0D38] mb-1">Delivery Text *</label>
          <input
            type="text"
            required
            value={deliveryText}
            onChange={(e) => setDeliveryText(e.target.value)}
            className="w-full h-11 px-3.5 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#3B0D38] mb-1">Main City *</label>
            <input
              type="text"
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#3B0D38] mb-1">Low-Stock Alert Threshold</label>
            <input
              type="number"
              min={1}
              max={100}
              value={lowStockThreshold}
              onChange={(e) => setLowStockThreshold(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
            />
          </div>
        </div>

        {/* Storefront Flagship Template Switcher */}
        <div className="pt-3 border-t border-[#3B0D38]/10 space-y-3">
          <div className="flex items-center gap-2">
            <Palette className="w-4 h-4 text-[#C2186A]" />
            <label className="text-sm font-bold text-[#280726]">Storefront Flagship Template</label>
          </div>
          <p className="text-xs text-[#3B0D38]/65">
            Switch your entire public storefront design, colors, and card geometry instantly.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {STORE_THEMES.map((tpl) => {
              const selected = themeTemplate === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setThemeTemplate(tpl.id)}
                  className={`text-left rounded-2xl border p-3 transition-all cursor-pointer ${
                    selected
                      ? 'border-[#C2186A] ring-2 ring-[#C2186A]/20 bg-[#FAF5F8]'
                      : 'border-[#3B0D38]/12 bg-white hover:border-[#3B0D38]/30'
                  }`}
                >
                  <div
                    className="h-14 rounded-xl mb-2.5 p-2 flex items-end justify-between"
                    style={{ background: tpl.previewBg }}
                  >
                    <div className="flex items-center gap-1">
                      {tpl.swatches.map((hex) => (
                        <span
                          key={hex}
                          className="w-3.5 h-3.5 rounded-full border border-white/40"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                    {selected && (
                      <span className="w-5 h-5 rounded-full bg-white text-[#280726] flex items-center justify-center">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-bold text-[#280726]">{tpl.name}</p>
                  <p className="text-[11px] text-[#3B0D38]/65 mt-0.5 line-clamp-2">{tpl.subtitle}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="h-11 px-6 rounded-full bg-[#C2186A] hover:bg-[#9E1255] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            Save Settings
          </button>
        </div>
      </form>

      {/* Order Confirmation Email Delivery Status (Env-configured, zero key inputs in UI) */}
      <div className="bg-white rounded-2xl border border-[#3B0D38]/10 p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Mail className="w-5 h-5 text-[#C2186A]" />
            <h3 className="font-display text-xl font-bold text-[#280726]">Order Confirmation Emails</h3>
          </div>
          {emailConfigured !== null && (
            <span
              className={`text-xs font-semibold ${
                emailConfigured ? 'text-emerald-700' : 'text-[#9E1255]'
              }`}
            >
              {emailConfigured ? `Active (${emailProvider})` : 'Setup Needed'}
            </span>
          )}
        </div>

        <p className="text-xs text-[#3B0D38]/70 leading-relaxed">
          {emailConfigured
            ? 'Customers who enter their email at checkout automatically receive a branded Tafnoor Corner order confirmation receipt with order number, itemized PKR total, and delivery details.'
            : 'Checkout already collects customer email and formats a full receipt. To send real emails directly to customer inboxes, add RESEND_API_KEY (or BREVO_API_KEY) and EMAIL_FROM in your AI Studio Secrets panel — no code changes needed.'}
        </p>

        {emailConfigured && (
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="email"
              value={testEmailTo}
              onChange={(e) => setTestEmailTo(e.target.value)}
              placeholder="Send test email to..."
              className="flex-1 h-10 px-3.5 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-xs focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
            />
            <button
              type="button"
              disabled={sendingTest || !testEmailTo.trim()}
              onClick={handleSendTestEmail}
              className="h-10 px-4 rounded-xl bg-[#3B0D38] hover:bg-[#4F164B] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {sendingTest ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Send Test
            </button>
          </div>
        )}

        {testFeedback && (
          <div
            className={`flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-xs ${
              testFeedback.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-[#FCE6F0] text-[#9E1255]'
            }`}
          >
            {testFeedback.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{testFeedback.msg}</span>
          </div>
        )}
      </div>

      {/* Owner Password Change */}
      <div className="bg-white rounded-2xl border border-[#3B0D38]/10 p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-[#3B0D38]" />
          <h3 className="font-display text-xl font-bold text-[#280726]">Owner Password</h3>
        </div>

        {usesEnvPassword ? (
          <p className="text-sm text-[#3B0D38]/70">
            Your owner password is currently managed via the <code className="text-xs bg-[#F4E9F1] px-1.5 py-0.5 rounded">ADMIN_PASSWORD</code> environment secret.
          </p>
        ) : (
          <form onSubmit={handleChangePassword} className="space-y-3">
            {pwError && (
              <div className="text-xs text-[#9E1255] bg-[#FCE6F0] rounded-xl px-3.5 py-2.5">{pwError}</div>
            )}
            <input
              type="password"
              required
              placeholder="Current password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="password"
                required
                minLength={10}
                placeholder="New strong password (10+ chars)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
              />
              <input
                type="password"
                required
                minLength={10}
                placeholder="Confirm new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#FCF9FA] border border-[#3B0D38]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2186A]"
              />
            </div>
            <button
              type="submit"
              disabled={pwSaving}
              className="h-10 px-5 rounded-full bg-[#3B0D38] hover:bg-[#4F164B] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {pwSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Update Password
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
