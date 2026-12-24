import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CalendarClock,
  CheckCircle2,
  Copy,
  Edit3,
  History,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { APP_BRAND, LIMITS, SUBSCRIPTION_PLANS } from '../lib/constants';
import {
  db,
  handleFirestoreError,
  OperationType,
  parseReadableError,
} from '../lib/firebase';
import {
  computeExpiryDate,
  daysUntilExpiry,
  formatDate,
  formatDateTime,
  generateId,
  getPlanLabel,
  isSubscriptionExpired,
} from '../lib/format';
import { Shop, ShopStatus, Subscription, SubscriptionLog, SubscriptionPlanId } from '../lib/types';
import { ConfirmDialog } from './ConfirmDialog';
import { PWAInstallButton } from './PWAInstallButton';
import { useToast } from './Toast';

interface ShopWithSub {
  shop: Shop;
  sub: Subscription | null;
}

export const SuperAdminDashboard: React.FC = () => {
  const { firebaseUser, logout } = useAuth();
  const { showToast } = useToast();

  const [records, setRecords] = useState<ShopWithSub[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive' | 'blocked' | 'expired'>('all');

  // Modals
  const [showForm, setShowForm] = useState(false);
  const [editingShop, setEditingShop] = useState<Shop | null>(null);
  const [subModalShop, setSubModalShop] = useState<ShopWithSub | null>(null);
  const [logsModalShop, setLogsModalShop] = useState<Shop | null>(null);
  const [subLogs, setSubLogs] = useState<SubscriptionLog[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<Shop | null>(null);
  const [saving, setSaving] = useState(false);

  // Shop form fields
  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [shopGmail, setShopGmail] = useState('');
  const [address, setAddress] = useState('');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [plan, setPlan] = useState<SubscriptionPlanId>('six_months');

  // Subscription renewal fields
  const [renewPlan, setRenewPlan] = useState<SubscriptionPlanId>('one_year');
  const [renewNote, setRenewNote] = useState('');

  const loadShops = useCallback(async () => {
    setLoading(true);
    try {
      const [shopsSnap, subsSnap] = await Promise.all([
        getDocs(query(collection(db, 'shops'), orderBy('registeredAt', 'desc'), limit(200))),
        getDocs(query(collection(db, 'subscriptions'), limit(200))),
      ]);

      const subMap = new Map<string, Subscription>();
      subsSnap.forEach((d) => {
        const s = d.data() as Subscription;
        subMap.set(s.shopId, s);
      });

      const merged: ShopWithSub[] = shopsSnap.docs.map((d) => {
        const shop = d.data() as Shop;
        return { shop, sub: subMap.get(shop.shopId) || null };
      });
      setRecords(merged);
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.LIST, 'shops');
      } catch (wrapped) {
        showToast(parseReadableError(wrapped), 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadShops();
  }, [loadShops]);

  const stats = useMemo(() => {
    let active = 0;
    let inactive = 0;
    let blocked = 0;
    let expired = 0;
    let lifetime = 0;

    for (const r of records) {
      if (r.shop.status === 'blocked') blocked++;
      else if (r.shop.status === 'inactive') inactive++;
      else if (isSubscriptionExpired(r.sub)) expired++;
      else active++;
      if (r.sub?.isLifetime || r.sub?.plan === 'lifetime') lifetime++;
    }
    return { total: records.length, active, inactive, blocked, expired, lifetime };
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter(({ shop, sub }) => {
      const expired = isSubscriptionExpired(sub);
      if (statusFilter === 'active' && (shop.status !== 'active' || expired)) return false;
      if (statusFilter === 'inactive' && shop.status !== 'inactive') return false;
      if (statusFilter === 'blocked' && shop.status !== 'blocked') return false;
      if (statusFilter === 'expired' && !expired) return false;
      if (!q) return true;
      return (
        shop.shopName.toLowerCase().includes(q) ||
        shop.ownerName.toLowerCase().includes(q) ||
        shop.shopGmail.toLowerCase().includes(q) ||
        shop.loginEmail.toLowerCase().includes(q) ||
        shop.mobileNumber.toLowerCase().includes(q) ||
        shop.shopId.toLowerCase().includes(q)
      );
    });
  }, [records, searchQuery, statusFilter]);

  const openCreateModal = () => {
    setEditingShop(null);
    setShopName('');
    setOwnerName('');
    setMobileNumber('');
    setShopGmail('');
    setAddress('');
    setLoginEmail('');
    setLoginPassword('');
    setPlan('six_months');
    setShowForm(true);
  };

  const openEditModal = (shop: Shop) => {
    setEditingShop(shop);
    setShopName(shop.shopName);
    setOwnerName(shop.ownerName);
    setMobileNumber(shop.mobileNumber);
    setShopGmail(shop.shopGmail);
    setAddress(shop.address);
    setLoginEmail(shop.loginEmail);
    setLoginPassword('');
    setShowForm(true);
  };

  const handleSaveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;

    const cleanName = shopName.trim().slice(0, LIMITS.NAME_MAX);
    const cleanOwner = ownerName.trim().slice(0, LIMITS.NAME_MAX);
    const cleanMobile = mobileNumber.trim().slice(0, LIMITS.PHONE_MAX);
    const cleanGmail = shopGmail.trim().toLowerCase().slice(0, LIMITS.EMAIL_MAX);
    const cleanLogin = (loginEmail.trim() || cleanGmail).toLowerCase().slice(0, LIMITS.EMAIL_MAX);
    const cleanAddress = address.trim().slice(0, LIMITS.ADDRESS_MAX);

    if (cleanName.length < 2 || cleanOwner.length < 2 || cleanMobile.length < LIMITS.PHONE_MIN) {
      showToast('Please enter valid shop name, owner name, and mobile number.', 'error');
      return;
    }
    if (!cleanGmail.includes('@') || !cleanLogin.includes('@')) {
      showToast('Please enter valid Gmail and login email addresses.', 'error');
      return;
    }

    setSaving(true);
    try {
      if (editingShop) {
        await updateDoc(doc(db, 'shops', editingShop.shopId), {
          shopName: cleanName,
          ownerName: cleanOwner,
          mobileNumber: cleanMobile,
          shopGmail: cleanGmail,
          address: cleanAddress,
          loginEmail: cleanLogin,
          updatedAt: serverTimestamp(),
        });
        showToast(`${cleanName} updated successfully.`);
      } else {
        const shopId = generateId('SHP');
        const logId = generateId('SLOG');
        const expiryDate = computeExpiryDate(plan, new Date());
        const isLifetime = plan === 'lifetime';
        const prefix = cleanName.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 3) || 'INV';

        const batch = writeBatch(db);
        batch.set(doc(db, 'shops', shopId), {
          shopId,
          tenantId: shopId,
          shopName: cleanName,
          ownerName: cleanOwner,
          mobileNumber: cleanMobile,
          shopGmail: cleanGmail,
          address: cleanAddress,
          loginEmail: cleanLogin,
          logoDataUrl: '',
          status: 'active',
          paperSize: '80mm',
          invoicePrefix: prefix,
          invoiceFooterNote: 'Thank you for your business!',
          allowNegativeStock: false,
          registeredAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          createdBy: firebaseUser.uid,
        });

        batch.set(doc(db, 'subscriptions', shopId), {
          shopId,
          tenantId: shopId,
          plan,
          status: 'active',
          isLifetime,
          startedAt: serverTimestamp(),
          expiresAt: isLifetime || !expiryDate ? null : Timestamp.fromDate(expiryDate),
          updatedAt: serverTimestamp(),
          updatedBy: firebaseUser.uid,
        });

        batch.set(doc(db, 'subscriptions', shopId, 'logs', logId), {
          id: logId,
          shopId,
          action: 'created',
          plan,
          note: `Initial ${getPlanLabel(plan)} subscription activated on shop creation.`,
          createdBy: firebaseUser.uid,
          createdAt: serverTimestamp(),
        });

        await batch.commit();
        showToast(`Shop created (${shopId}). Owner can sign in using ${cleanLogin}.`);
      }
      setShowForm(false);
      await loadShops();
    } catch (error) {
      showToast(parseReadableError(error), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (shop: Shop, nextStatus: ShopStatus) => {
    try {
      await updateDoc(doc(db, 'shops', shop.shopId), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      showToast(
        nextStatus === 'active'
          ? `${shop.shopName} activated.`
          : nextStatus === 'blocked'
            ? `${shop.shopName} blocked.`
            : `${shop.shopName} deactivated.`,
      );
      await loadShops();
    } catch (error) {
      showToast(parseReadableError(error), 'error');
    }
  };

  const handleRenewSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subModalShop || !firebaseUser) return;

    setSaving(true);
    try {
      const { shop, sub } = subModalShop;
      const isLifetime = renewPlan === 'lifetime';
      // If currently active and not expired, extend from current expiry date; else from today
      const currentExpiry = sub?.expiresAt?.toDate ? sub.expiresAt.toDate() : null;
      const baseDate =
        currentExpiry && currentExpiry.getTime() > Date.now() && !sub?.isLifetime
          ? currentExpiry
          : new Date();
      const nextExpiry = computeExpiryDate(renewPlan, baseDate);
      const logId = generateId('SLOG');

      const batch = writeBatch(db);
      batch.set(
        doc(db, 'subscriptions', shop.shopId),
        {
          shopId: shop.shopId,
          tenantId: shop.shopId,
          plan: renewPlan,
          status: 'active',
          isLifetime,
          startedAt: sub?.startedAt || serverTimestamp(),
          expiresAt: isLifetime || !nextExpiry ? null : Timestamp.fromDate(nextExpiry),
          updatedAt: serverTimestamp(),
          updatedBy: firebaseUser.uid,
        },
        { merge: true },
      );

      batch.set(doc(db, 'subscriptions', shop.shopId, 'logs', logId), {
        id: logId,
        shopId: shop.shopId,
        action: 'renewed',
        plan: renewPlan,
        note: (renewNote.trim() || `Extended to ${getPlanLabel(renewPlan)} plan.`).slice(0, 240),
        createdBy: firebaseUser.uid,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      showToast(`Subscription updated to ${getPlanLabel(renewPlan)} for ${shop.shopName}.`);
      setSubModalShop(null);
      setRenewNote('');
      await loadShops();
    } catch (error) {
      showToast(parseReadableError(error), 'error');
    } finally {
      setSaving(false);
    }
  };

  const openLogsModal = async (shop: Shop) => {
    setLogsModalShop(shop);
    setSubLogs([]);
    try {
      const snap = await getDocs(
        query(collection(db, 'subscriptions', shop.shopId, 'logs'), orderBy('createdAt', 'desc'), limit(50)),
      );
      setSubLogs(snap.docs.map((d) => d.data() as SubscriptionLog));
    } catch (error) {
      showToast(parseReadableError(error), 'error');
    }
  };

  const handleDeleteShop = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'shops', deleteTarget.shopId));
      batch.delete(doc(db, 'subscriptions', deleteTarget.shopId));
      await batch.commit();
      showToast(`${deleteTarget.shopName} account deleted.`);
      setDeleteTarget(null);
      await loadShops();
    } catch (error) {
      showToast(parseReadableError(error), 'error');
    } finally {
      setSaving(false);
    }
  };

  const copyOnboardingText = (shop: Shop, sub: Subscription | null) => {
    const text = [
      `${APP_BRAND.NAME} — Wholesale Account Ready`,
      `Shop: ${shop.shopName}`,
      `Shop ID: ${shop.shopId}`,
      `Login Email: ${shop.loginEmail}`,
      `Plan: ${getPlanLabel(sub?.plan)}`,
      `Expires: ${sub?.isLifetime ? 'Never (Lifetime)' : formatDate(sub?.expiresAt)}`,
      `Sign in at: ${window.location.origin}`,
      `Support: ${APP_BRAND.DEVELOPER_CONTACT}`,
    ].join('\n');
    navigator.clipboard.writeText(text).then(() => {
      showToast('Shop login details copied to clipboard.');
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8 h-16">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white">
              <ShieldCheck className="h-5 w-5 text-teal-400" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-sm font-bold text-slate-900 truncate">
                {APP_BRAND.NAME}
              </h1>
              <p className="text-[11px] text-slate-500 truncate">
                Super Admin · Shop &amp; Subscription Control
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="compact" />
            <button
              type="button"
              onClick={loadShops}
              className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 min-h-[40px] min-w-[40px]"
              aria-label="Refresh shops"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 min-h-[40px] whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Page Heading + Action */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
              Registered Shops &amp; Subscriptions
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-600">
              Create, activate, block, renew, and manage tenant access. Shop billing data stays private to each shop.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 transition-colors min-h-[44px] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Create Shop Account
          </button>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">Total Shops</div>
            <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {stats.total}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">Active</div>
            <div className="mt-1.5 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
              {stats.active}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">Expired</div>
            <div className="mt-1.5 font-mono text-2xl font-bold text-amber-700 tabular-nums">
              {stats.expired}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">Blocked / Inactive</div>
            <div className="mt-1.5 font-mono text-2xl font-bold text-red-700 tabular-nums">
              {stats.blocked + stats.inactive}
            </div>
          </div>
          <div className="col-span-2 lg:col-span-1 rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">Lifetime Plans</div>
            <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {stats.lifetime}
            </div>
          </div>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 border-b border-slate-200 p-4">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by shop name, Gmail, mobile, or ID..."
                className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15 min-h-[40px]"
              />
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 overflow-x-auto">
              {(['all', 'active', 'expired', 'inactive', 'blocked'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap min-h-[34px] ${
                    statusFilter === tab
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {/* Shops Table */}
          {loading ? (
            <div className="p-8 space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-14 rounded-lg bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : filteredRecords.length === 0 ? (
            <div className="p-12 text-center">
              <Store className="mx-auto h-10 w-10 text-slate-300" />
              <h3 className="mt-3 font-display text-sm font-semibold text-slate-900">
                {records.length === 0 ? 'No shops registered yet' : 'No shops match your filter'}
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                {records.length === 0
                  ? 'Click "Create Shop Account" to register your first wholesale tenant.'
                  : 'Try adjusting your search query or status tab.'}
              </p>
              {records.length === 0 && (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Create First Shop
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 font-medium">
                  <tr>
                    <th className="px-4 py-3">Shop &amp; Tenant ID</th>
                    <th className="px-4 py-3">Owner &amp; Contact</th>
                    <th className="px-4 py-3">Subscription</th>
                    <th className="px-4 py-3">Registered</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRecords.map(({ shop, sub }) => {
                    const expired = isSubscriptionExpired(sub);
                    const daysLeft = daysUntilExpiry(sub);
                    const statusText =
                      shop.status === 'blocked'
                        ? 'Blocked'
                        : shop.status === 'inactive'
                          ? 'Inactive'
                          : expired
                            ? 'Expired'
                            : 'Active';
                    const statusColor =
                      statusText === 'Active'
                        ? 'text-emerald-700'
                        : statusText === 'Expired'
                          ? 'text-amber-700'
                          : 'text-red-700';

                    return (
                      <tr key={shop.shopId} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-4 py-3.5 align-top">
                          <div className="font-semibold text-slate-900">{shop.shopName}</div>
                          <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                            {shop.shopId}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500 truncate max-w-[200px]">
                            {shop.address || 'No address'}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <div className="font-medium text-slate-800">{shop.ownerName}</div>
                          <div className="mt-0.5 font-mono text-[11px] text-slate-600">
                            {shop.mobileNumber}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500">{shop.loginEmail}</div>
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <div className="font-semibold text-slate-800">{getPlanLabel(sub?.plan)}</div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            {sub?.isLifetime
                              ? 'Never expires'
                              : `Exp: ${formatDate(sub?.expiresAt)}`}
                          </div>
                          {daysLeft !== null && !expired && daysLeft <= 30 && (
                            <div className="mt-0.5 text-[11px] font-medium text-amber-700">
                              {daysLeft} days left
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 align-top font-mono text-[11px] text-slate-600 whitespace-nowrap">
                          {formatDate(shop.registeredAt)}
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <span className={`font-semibold ${statusColor}`}>{statusText}</span>
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => copyOnboardingText(shop, sub)}
                              title="Copy login details"
                              className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSubModalShop({ shop, sub });
                                setRenewPlan(sub?.plan || 'one_year');
                                setRenewNote('');
                              }}
                              title="Extend / change subscription"
                              className="rounded-md p-2 text-teal-700 hover:bg-teal-50"
                            >
                              <CalendarClock className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openLogsModal(shop)}
                              title="Subscription history"
                              className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            >
                              <History className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(shop)}
                              title="Edit shop"
                              className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            {shop.status === 'active' ? (
                              <button
                                type="button"
                                onClick={() => handleStatusChange(shop, 'blocked')}
                                title="Block shop"
                                className="rounded-md p-2 text-amber-700 hover:bg-amber-50"
                              >
                                <Ban className="h-3.5 w-3.5" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleStatusChange(shop, 'active')}
                                title="Activate / Unblock shop"
                                className="rounded-md p-2 text-emerald-700 hover:bg-emerald-50"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(shop)}
                              title="Delete shop account"
                              className="rounded-md p-2 text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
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
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white px-4 py-4 text-center text-xs text-slate-500">
        {APP_BRAND.DEVELOPER_FOOTER_LINE} · <span className="font-mono">{APP_BRAND.DEVELOPER_CONTACT}</span>
      </footer>

      {/* Create / Edit Shop Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm overflow-y-auto">
          <div className="my-8 w-full max-w-xl rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  {editingShop ? 'Edit Shop Account' : 'Create New Shop Account'}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {editingShop
                    ? `Shop ID: ${editingShop.shopId}`
                    : 'A unique Shop ID and Tenant ID will be generated automatically.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveShop} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Shop Name *</label>
                  <input
                    required
                    maxLength={LIMITS.NAME_MAX}
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    placeholder="e.g. Bilal Mobile Accessories"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Owner Name *</label>
                  <input
                    required
                    maxLength={LIMITS.NAME_MAX}
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="e.g. Muhammad Bilal"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Mobile Number *</label>
                  <input
                    required
                    maxLength={LIMITS.PHONE_MAX}
                    value={mobileNumber}
                    onChange={(e) => setMobileNumber(e.target.value)}
                    placeholder="03001234567"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Shop Gmail *</label>
                  <input
                    required
                    type="email"
                    maxLength={LIMITS.EMAIL_MAX}
                    value={shopGmail}
                    onChange={(e) => {
                      setShopGmail(e.target.value);
                      if (!loginEmail && !editingShop) setLoginEmail(e.target.value);
                    }}
                    placeholder="shopowner@gmail.com"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Shop Address</label>
                <input
                  maxLength={LIMITS.ADDRESS_MAX}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Hall Road / Saddar Mobile Market, City"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Login Email *</label>
                  <input
                    required
                    type="email"
                    maxLength={LIMITS.EMAIL_MAX}
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="shopowner@gmail.com"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                  />
                </div>
                {!editingShop && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Initial Password Reference
                    </label>
                    <input
                      type="password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Set in Firebase Auth (never stored)"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                    />
                  </div>
                )}
              </div>

              {!editingShop && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-2">
                      Subscription Plan *
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {SUBSCRIPTION_PLANS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setPlan(p.id)}
                          className={`rounded-lg border p-3 text-left transition-colors ${
                            plan === p.id
                              ? 'border-teal-700 bg-teal-50/60 text-teal-900'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <div className="text-xs font-bold">{p.label}</div>
                          <div className="mt-0.5 text-[11px] opacity-80">{p.description}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-600">
                    <strong>Security note:</strong> Passwords are never saved in Firestore. Once created, the shop owner can immediately sign in with Google using <strong>{loginEmail || shopGmail || 'their registered Gmail'}</strong>. If you want password login, enable Email/Password in Firebase Console Authentication and create the user there.
                  </p>
                </>
              )}

              {editingShop && (
                <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      handleStatusChange(editingShop, 'active');
                      setShowForm(false);
                    }}
                    className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    Set Active
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleStatusChange(editingShop, 'inactive');
                      setShowForm(false);
                    }}
                    className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                  >
                    Deactivate
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleStatusChange(editingShop, 'blocked');
                      setShowForm(false);
                    }}
                    className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100"
                  >
                    Block Shop
                  </button>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[40px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-teal-700 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-800 min-h-[40px] disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingShop ? 'Save Changes' : 'Create Shop'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Renew / Extend Subscription Modal */}
      {subModalShop && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Manage Subscription
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {subModalShop.shop.shopName} · {subModalShop.shop.shopId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubModalShop(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleRenewSubscription} className="mt-5 space-y-4">
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">Current Plan</span>
                  <span className="font-semibold text-slate-900">{getPlanLabel(subModalShop.sub?.plan)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Current Expiry</span>
                  <span className="font-mono text-slate-700">
                    {subModalShop.sub?.isLifetime
                      ? 'Never (Lifetime)'
                      : formatDate(subModalShop.sub?.expiresAt)}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-700">Select New / Extension Plan</label>
                {SUBSCRIPTION_PLANS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setRenewPlan(p.id)}
                    className={`w-full rounded-lg border p-3 text-left transition-colors ${
                      renewPlan === p.id
                        ? 'border-teal-700 bg-teal-50/70 text-teal-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-bold">{p.label}</div>
                    <div className="text-[11px] opacity-80">{p.description}</div>
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Note (optional)</label>
                <input
                  maxLength={240}
                  value={renewNote}
                  onChange={(e) => setRenewNote(e.target.value)}
                  placeholder="e.g. Renewed via JazzCash payment"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setSubModalShop(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-teal-700 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  {saving ? 'Updating...' : 'Apply Renewal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Subscription Logs Modal */}
      {logsModalShop && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Subscription History
                </h3>
                <p className="text-xs text-slate-500">{logsModalShop.shopName}</p>
              </div>
              <button
                type="button"
                onClick={() => setLogsModalShop(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 max-h-80 overflow-y-auto divide-y divide-slate-100">
              {subLogs.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">No subscription logs found.</p>
              ) : (
                subLogs.map((log) => (
                  <div key={log.id} className="py-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold capitalize text-slate-900">
                        {log.action} · {getPlanLabel(log.plan)}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {formatDateTime(log.createdAt)}
                      </span>
                    </div>
                    {log.note && <p className="mt-1 text-slate-600">{log.note}</p>}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        danger
        loading={saving}
        title="Delete Shop Account?"
        description={`This will permanently remove access and delete the account record for "${deleteTarget?.shopName}" (${deleteTarget?.shopId}). Their historical tenant documents remain locked and inaccessible.`}
        confirmLabel="Delete Account"
        onConfirm={handleDeleteShop}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
