import React, { useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { KeyRound, Lock, Save, Smartphone, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { APP_BRAND, LIMITS } from '../../lib/constants';
import { db, parseReadableError } from '../../lib/firebase';
import { compressLogoFile, formatDate, getPlanLabel } from '../../lib/format';
import { PaperSize } from '../../lib/types';
import { PWAInstallButton } from '../PWAInstallButton';
import { useToast } from '../Toast';

export const SettingsView: React.FC = () => {
  const { shop, subscription, refreshShopData, changePassword } = useAuth();
  const { showToast } = useToast();

  const [shopName, setShopName] = useState(shop?.shopName || '');
  const [ownerName, setOwnerName] = useState(shop?.ownerName || '');
  const [mobileNumber, setMobileNumber] = useState(shop?.mobileNumber || '');
  const [address, setAddress] = useState(shop?.address || '');
  const [logoDataUrl, setLogoDataUrl] = useState(shop?.logoDataUrl || '');
  const [paperSize, setPaperSize] = useState<PaperSize>(shop?.paperSize || '80mm');
  const [invoicePrefix, setInvoicePrefix] = useState(shop?.invoicePrefix || 'INV');
  const [invoiceFooterNote, setInvoiceFooterNote] = useState(shop?.invoiceFooterNote || '');
  const [allowNegativeStock, setAllowNegativeStock] = useState(!!shop?.allowNegativeStock);
  const [saving, setSaving] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPass, setChangingPass] = useState(false);

  if (!shop) return null;

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressLogoFile(file);
      setLogoDataUrl(compressed);
      showToast('Logo ready. Click "Save Settings" to apply it to invoices.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Logo upload failed.', 'error');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateDoc(doc(db, 'shops', shop.shopId), {
        shopName: shopName.trim().slice(0, LIMITS.NAME_MAX),
        ownerName: ownerName.trim().slice(0, LIMITS.NAME_MAX),
        mobileNumber: mobileNumber.trim().slice(0, LIMITS.PHONE_MAX),
        address: address.trim().slice(0, LIMITS.ADDRESS_MAX),
        logoDataUrl,
        paperSize,
        invoicePrefix: (invoicePrefix.trim() || 'INV').slice(0, 12),
        invoiceFooterNote: invoiceFooterNote.trim().slice(0, 200),
        allowNegativeStock,
        updatedAt: serverTimestamp(),
      });
      await refreshShopData();
      showToast('Business settings saved.');
    } catch (err) {
      showToast(parseReadableError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      showToast('Password must be at least 6 characters long.', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('Passwords do not match.', 'error');
      return;
    }
    setChangingPass(true);
    try {
      await changePassword(newPassword);
      setNewPassword('');
      setConfirmPassword('');
      showToast('Password updated successfully.');
    } catch (err) {
      showToast(parseReadableError(err), 'error');
    } finally {
      setChangingPass(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
          Business Settings
        </h2>
        <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
          Manage your shop profile, thermal invoice preferences, logo, and security.
        </p>
      </div>

      {/* Subscription Summary Strip */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="text-xs text-slate-500">Current Subscription</div>
          <div className="mt-0.5 font-display text-base font-bold text-slate-900">
            {getPlanLabel(subscription?.plan)} Plan
          </div>
          <div className="text-xs text-slate-600">
            Shop ID: <span className="font-mono">{shop.shopId}</span> ·{' '}
            {subscription?.isLifetime
              ? 'Lifetime access (never expires)'
              : `Expires on ${formatDate(subscription?.expiresAt)}`}
          </div>
        </div>
        <div className="text-xs text-slate-500">
          For renewal call{' '}
          <span className="font-mono font-semibold text-slate-900">
            {APP_BRAND.DEVELOPER_CONTACT}
          </span>
        </div>
      </div>

      {/* Business & Invoice Settings Form */}
      <form
        onSubmit={handleSaveSettings}
        className="rounded-xl border border-slate-200 bg-white p-6 space-y-5"
      >
        <h3 className="font-display text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
          Shop Profile &amp; Invoice Header
        </h3>

        {/* Logo Upload */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
            {logoDataUrl ? (
              <img src={logoDataUrl} alt="Shop logo" className="h-full w-full object-contain p-1" />
            ) : (
              <span className="text-[11px] text-slate-400">No Logo</span>
            )}
          </div>
          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-700">Shop Logo (prints at top of invoices)</div>
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                <Upload className="h-3.5 w-3.5" />
                Upload Logo
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
              </label>
              {logoDataUrl && (
                <button
                  type="button"
                  onClick={() => setLogoDataUrl('')}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              Automatically resized and compressed for thermal receipt printing.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Shop Name *</label>
            <input
              required
              maxLength={LIMITS.NAME_MAX}
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Owner Name *</label>
            <input
              required
              maxLength={LIMITS.NAME_MAX}
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Mobile Number *</label>
            <input
              required
              maxLength={LIMITS.PHONE_MAX}
              value={mobileNumber}
              onChange={(e) => setMobileNumber(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-700 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Invoice Prefix</label>
            <input
              required
              maxLength={12}
              value={invoicePrefix}
              onChange={(e) => setInvoicePrefix(e.target.value.toUpperCase())}
              placeholder="INV"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-700 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Shop Address</label>
            <input
              maxLength={LIMITS.ADDRESS_MAX}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Invoice Thank-You Note
            </label>
            <input
              maxLength={200}
              value={invoiceFooterNote}
              onChange={(e) => setInvoiceFooterNote(e.target.value)}
              placeholder="e.g. Goods once sold can be exchanged within 7 days."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
            />
          </div>
        </div>

        {/* Default Invoice Paper Size */}
        <div className="border-t border-slate-100 pt-4">
          <label className="block text-xs font-semibold text-slate-800 mb-2">
            Default Invoice Paper Size
          </label>
          <div className="flex flex-wrap gap-2">
            {(['58mm', '80mm', 'A4'] as PaperSize[]).map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => setPaperSize(size)}
                className={`rounded-lg border px-5 py-2.5 text-xs font-mono font-semibold transition-colors ${
                  paperSize === size
                    ? 'border-teal-700 bg-teal-50 text-teal-900'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {size === 'A4' ? 'A4 Sheet' : `${size} Thermal`}
              </button>
            ))}
          </div>
        </div>

        {/* Negative Stock Authorization */}
        <label className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 cursor-pointer">
          <input
            type="checkbox"
            checked={allowNegativeStock}
            onChange={(e) => setAllowNegativeStock(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
          />
          <div className="text-xs">
            <div className="font-semibold text-slate-900">Allow Negative Stock Billing</div>
            <div className="text-slate-500">
              Keep unchecked to prevent billing more items than available inventory.
            </div>
          </div>
        </label>

        {/* Immutable Developer Footer Preview */}
        <div className="rounded-lg border border-slate-200 bg-slate-100/80 p-4 flex items-start gap-3">
          <Lock className="h-4 w-4 text-slate-500 shrink-0 mt-0.5" />
          <div className="text-xs text-slate-600">
            <div className="font-semibold text-slate-800">
              Mandatory Invoice Footer (Locked by Software Provider)
            </div>
            <div className="mt-1 font-mono text-[11px] text-slate-700">
              {APP_BRAND.DEVELOPER_NAME} · {APP_BRAND.DEVELOPER_CONTACT}
              <br />
              {APP_BRAND.DEVELOPER_FOOTER_LINE}
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-xs font-bold text-white hover:bg-teal-800 transition-colors min-h-[44px] disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Saving Settings...' : 'Save Settings'}
        </button>
      </form>

      {/* Password Change */}
      <form
        onSubmit={handlePasswordChange}
        className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
      >
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <KeyRound className="h-4 w-4 text-slate-700" />
          <h3 className="font-display text-sm font-bold text-slate-900">Change Login Password</h3>
        </div>
        <p className="text-xs text-slate-500">
          Applies to Email/Password accounts. Google Sign-In users manage passwords via their Google account.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <input
            type="password"
            minLength={6}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New password (min 6 chars)"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
          />
          <input
            type="password"
            minLength={6}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Confirm new password"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={changingPass || !newPassword}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
        >
          {changingPass ? 'Updating...' : 'Update Password'}
        </button>
      </form>

      {/* PWA & Android APK Installation */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-teal-700" />
            <h3 className="font-display text-sm font-bold text-slate-900">
              Install App &amp; Android APK Guide
            </h3>
          </div>
          <PWAInstallButton />
        </div>
        <div className="space-y-2 text-xs leading-relaxed text-slate-600">
          <p>
            <strong>Direct Android Install (PWA):</strong> Open this web app in Google Chrome on Android, tap <em>Install App</em> (or Chrome menu → <em>Add to Home screen</em>). It installs as a standalone full-screen app with offline shell caching.
          </p>
          <p>
            <strong>Build Standalone Android APK (TWA / Bubblewrap):</strong> After publishing this site to HTTPS, run{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-800">
              npx @bubblewrap/cli init --manifest https://YOUR-DOMAIN/manifest.webmanifest
            </code>{' '}
            followed by{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-800">
              npx @bubblewrap/cli build
            </code>{' '}
            to package a signed Android APK / Play Store AAB using your existing PWA manifest and icons.
          </p>
        </div>
      </div>
    </div>
  );
};
