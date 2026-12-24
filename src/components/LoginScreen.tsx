import React, { useState } from 'react';
import { Lock, Mail, Phone, ShieldCheck, Store } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { APP_BRAND, LOGIN_HERO_IMAGE } from '../lib/constants';
import { parseReadableError } from '../lib/firebase';
import { PWAInstallButton } from './PWAInstallButton';

export const LoginScreen: React.FC = () => {
  const { signInWithGoogle, signInWithEmail, authError, clearAuthError } = useAuth();
  const [roleTab, setRoleTab] = useState<'shop_owner' | 'super_admin'>('shop_owner');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const errorMessage = localError || (authError ? parseReadableError(authError) : null);

  const handleGoogleSignIn = async () => {
    setLocalError(null);
    clearAuthError();
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setLocalError(parseReadableError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();
    if (!email.trim() || !password) {
      setLocalError('Please enter both email and password.');
      return;
    }
    setBusy(true);
    try {
      await signInWithEmail(email, password);
    } catch (err) {
      setLocalError(parseReadableError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left Brand Showcase Panel (Desktop) */}
      <div className="relative hidden lg:flex lg:w-[46%] xl:w-[44%] flex-col justify-between overflow-hidden bg-slate-900 p-10 text-white">
        {!imgFailed ? (
          <img
            src={LOGIN_HERO_IMAGE}
            alt="Wholesale smartphone chargers, braided data cables, earbuds, and tempered glass"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 h-full w-full object-cover opacity-55"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-slate-800 to-teal-950" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/60 to-slate-950/50" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-700 font-display text-lg font-bold text-white">
            S
          </div>
          <span className="font-display text-sm font-bold tracking-wide text-white">
            {APP_BRAND.NAME}
          </span>
        </div>

        <div className="relative z-10 max-w-md space-y-5">
          <h1 className="font-display text-3xl xl:text-4xl font-bold leading-tight text-white text-balance">
            Wholesale mobile &amp; accessories management built for speed.
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            Manage isolated multi-shop accounts, fast POS billing, automatic customer Udhaar balances, inventory alerts, and 58mm/80mm thermal receipts from any laptop or Android phone.
          </p>
          <div className="grid grid-cols-3 gap-4 border-t border-white/15 pt-5 text-xs">
            <div>
              <div className="font-mono text-base font-semibold text-white">PKR</div>
              <div className="mt-0.5 text-slate-400">Default currency</div>
            </div>
            <div>
              <div className="font-mono text-base font-semibold text-white">58 / 80mm</div>
              <div className="mt-0.5 text-slate-400">Thermal receipts</div>
            </div>
            <div>
              <div className="font-mono text-base font-semibold text-white">PWA</div>
              <div className="mt-0.5 text-slate-400">Android ready</div>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between border-t border-white/10 pt-5 text-xs text-slate-400">
          <span>{APP_BRAND.DEVELOPER_FOOTER_LINE}</span>
          <span className="font-mono text-slate-200">{APP_BRAND.DEVELOPER_CONTACT}</span>
        </div>
      </div>

      {/* Right Sign-In Panel */}
      <div className="flex flex-1 flex-col justify-between px-5 py-8 sm:px-10 lg:px-16">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-700 font-display text-base font-bold text-white">
              S
            </div>
            <span className="font-display text-sm font-bold text-slate-900">
              {APP_BRAND.NAME}
            </span>
          </div>
          <div className="hidden lg:block text-xs text-slate-500">
            Multi-tenant Wholesale Platform
          </div>
          <PWAInstallButton variant="compact" />
        </div>

        <div className="mx-auto my-8 w-full max-w-md">
          <div className="mb-6">
            <h2 className="font-display text-2xl font-bold text-slate-900">
              Sign in to your account
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Choose your portal below to continue securely.
            </p>
          </div>

          {/* Role Selector Tabs */}
          <div className="mb-6 grid grid-cols-2 gap-1 rounded-lg bg-slate-200/70 p-1">
            <button
              type="button"
              onClick={() => {
                setRoleTab('shop_owner');
                setLocalError(null);
                clearAuthError();
              }}
              className={`flex items-center justify-center gap-2 rounded-md py-2.5 text-xs font-semibold transition-colors min-h-[42px] ${
                roleTab === 'shop_owner'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Store className="h-4 w-4" />
              Shop Owner
            </button>
            <button
              type="button"
              onClick={() => {
                setRoleTab('super_admin');
                setLocalError(null);
                clearAuthError();
              }}
              className={`flex items-center justify-center gap-2 rounded-md py-2.5 text-xs font-semibold transition-colors min-h-[42px] ${
                roleTab === 'super_admin'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
              Super Admin
            </button>
          </div>

          {errorMessage && (
            <div className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800 leading-relaxed">
              {errorMessage}
            </div>
          )}

          {/* Primary Google Sign-In */}
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={busy}
            className="flex w-full items-center justify-center gap-3 rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors min-h-[48px] disabled:opacity-60"
          >
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
              <path fill="#34A853" d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.13H1.02v3.14C3.04 21.2 7.21 24 12 24z" />
              <path fill="#FBBC05" d="M5.03 14.04A7.18 7.18 0 0 1 4.65 12c0-.71.13-1.4.38-2.04V6.82H1.02A12.01 12.01 0 0 0 0 12c0 1.94.46 3.77 1.02 5.18l4.01-3.14z" />
              <path fill="#EA4335" d="M12 4.75c1.79 0 3.41.62 4.68 1.83l3.5-3.5C18.07 1.19 15.3 0 12 0 7.21 0 3.04 2.8 1.02 6.82l4.01 3.14c.98-2.94 3.73-5.21 6.97-5.21z" />
            </svg>
            {busy
              ? 'Signing in...'
              : roleTab === 'super_admin'
                ? 'Continue as Super Admin with Google'
                : 'Continue as Shop Owner with Google'}
          </button>

          <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
            <div className="h-px flex-1 bg-slate-200" />
            <span>or sign in with email &amp; password</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <form onSubmit={handleEmailSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                {roleTab === 'super_admin' ? 'Super Admin Email' : 'Shop Login Email'}
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={roleTab === 'super_admin' ? 'ahmad4223455@mail.com' : 'yourshop@gmail.com'}
                  className="w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15 min-h-[44px]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-medium text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15 min-h-[44px]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-teal-700 px-4 py-3 text-sm font-semibold text-white hover:bg-teal-800 transition-colors min-h-[48px] disabled:opacity-60"
            >
              {busy ? 'Authenticating...' : roleTab === 'super_admin' ? 'Sign In to Admin Panel' : 'Sign In to Shop Dashboard'}
            </button>
          </form>

          <p className="mt-5 text-xs leading-relaxed text-slate-500">
            {roleTab === 'shop_owner'
              ? 'New shop owners must first have their account created by the Super Admin. Sign in using your registered Gmail via Google or email/password.'
              : 'Restricted to authorized Super Admin only. Unauthorized accounts cannot access shop management or billing controls.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-5 text-xs text-slate-500">
          <span>{APP_BRAND.DEVELOPER_NAME}</span>
          <span className="inline-flex items-center gap-1.5 font-mono font-medium text-slate-700">
            <Phone className="h-3.5 w-3.5 text-teal-700" />
            {APP_BRAND.DEVELOPER_CONTACT}
          </span>
        </div>
      </div>
    </div>
  );
};
