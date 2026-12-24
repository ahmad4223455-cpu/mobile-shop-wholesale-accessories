import React, { useState } from 'react';
import { AlertOctagon, CalendarX, LogOut, MailCheck, Phone, RefreshCw, ShieldAlert } from 'lucide-react';
import { AccessState, useAuth } from '../contexts/AuthContext';
import { APP_BRAND } from '../lib/constants';
import { formatDate, getPlanLabel } from '../lib/format';
import { useToast } from './Toast';

interface AccessBlockedScreenProps {
  state: Extract<
    AccessState,
    'unverified_email' | 'no_shop_assigned' | 'shop_inactive' | 'shop_blocked' | 'subscription_expired'
  >;
}

export const AccessBlockedScreen: React.FC<AccessBlockedScreenProps> = ({ state }) => {
  const { firebaseUser, shop, subscription, logout, refreshShopData, resendVerification } = useAuth();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);

  const config = {
    unverified_email: {
      icon: MailCheck,
      iconBg: 'bg-amber-50 text-amber-700',
      title: 'Please verify your email address',
      message: `We sent a verification link to ${firebaseUser?.email || 'your email'}. Verify your inbox first, then reload to access your account.`,
    },
    no_shop_assigned: {
      icon: ShieldAlert,
      iconBg: 'bg-slate-100 text-slate-700',
      title: 'No shop account linked yet',
      message: `The account ${firebaseUser?.email || ''} is not registered to any active shop. Please contact ${APP_BRAND.DEVELOPER_NAME} (${APP_BRAND.DEVELOPER_CONTACT}) so the Super Admin can register your login email.`,
    },
    shop_inactive: {
      icon: AlertOctagon,
      iconBg: 'bg-amber-50 text-amber-700',
      title: 'Shop account is currently inactive',
      message: `${shop?.shopName || 'Your shop'} has been temporarily deactivated by the administrator. All your previous customers, products, and invoices are safely preserved.`,
    },
    shop_blocked: {
      icon: ShieldAlert,
      iconBg: 'bg-red-50 text-red-700',
      title: 'Shop account is blocked',
      message: `${shop?.shopName || 'Your shop'} access has been suspended. Please contact the Super Admin to restore access. All historical data remains intact.`,
    },
    subscription_expired: {
      icon: CalendarX,
      iconBg: 'bg-red-50 text-red-700',
      title: 'Subscription expired',
      message: `The ${getPlanLabel(subscription?.plan)} subscription for ${shop?.shopName || 'your shop'} expired on ${formatDate(subscription?.expiresAt)}. All your products, customers, and Udhaar history are safely preserved. Contact support to renew.`,
    },
  }[state];

  const Icon = config.icon;

  const handleRefresh = async () => {
    setBusy(true);
    try {
      await refreshShopData();
      showToast('Account status checked.', 'info');
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    setBusy(true);
    try {
      await resendVerification();
      showToast('Verification email sent. Check your inbox or spam folder.');
    } catch {
      showToast('Could not send email right now. Please try again in a moment.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-8">
        <div className={`mx-auto flex h-12 w-12 items-center justify-center rounded-xl ${config.iconBg}`}>
          <Icon className="h-6 w-6" />
        </div>
        <h1 className="mt-5 text-center font-display text-xl font-bold text-slate-900">
          {config.title}
        </h1>
        <p className="mt-2.5 text-center text-sm leading-relaxed text-slate-600">
          {config.message}
        </p>

        {shop && (
          <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-500">Shop Name</span>
              <span className="font-semibold text-slate-900">{shop.shopName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Shop ID</span>
              <span className="font-mono text-slate-700">{shop.shopId}</span>
            </div>
            {subscription && (
              <div className="flex justify-between">
                <span className="text-slate-500">Subscription Plan</span>
                <span className="font-medium text-slate-800">
                  {getPlanLabel(subscription.plan)}
                  {subscription.isLifetime ? ' · Never expires' : ` · Exp: ${formatDate(subscription.expiresAt)}`}
                </span>
              </div>
            )}
          </div>
        )}

        <div className="mt-6 flex flex-col sm:flex-row gap-2.5">
          {state === 'unverified_email' ? (
            <button
              type="button"
              onClick={handleResend}
              disabled={busy}
              className="flex-1 rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 transition-colors min-h-[44px]"
            >
              Resend Verification Email
            </button>
          ) : (
            <a
              href={`tel:${APP_BRAND.DEVELOPER_CONTACT}`}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 transition-colors min-h-[44px]"
            >
              <Phone className="h-4 w-4" />
              Call {APP_BRAND.DEVELOPER_CONTACT}
            </a>
          )}
          <button
            type="button"
            onClick={handleRefresh}
            disabled={busy}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors min-h-[44px]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
            Check Again
          </button>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-100 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 transition-colors min-h-[44px]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>

        <div className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
          <div className="font-semibold text-slate-700">{APP_BRAND.DEVELOPER_NAME}</div>
          <div className="mt-0.5 font-mono">{APP_BRAND.DEVELOPER_CONTACT}</div>
        </div>
      </div>
    </div>
  );
};
