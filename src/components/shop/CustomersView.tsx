import React, { useMemo, useState } from 'react';
import {
  Banknote,
  Edit3,
  Eye,
  Plus,
  Printer,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useShopData } from '../../contexts/ShopDataContext';
import { LIMITS } from '../../lib/constants';
import { parseReadableError } from '../../lib/firebase';
import { formatDate, formatPKR } from '../../lib/format';
import { Customer, Invoice, PaymentRecord } from '../../lib/types';
import { ConfirmDialog } from '../ConfirmDialog';
import { useToast } from '../Toast';

interface CustomersViewProps {
  onCollectPayment: (customer: Customer) => void;
  onReprintInvoice: (invoice: Invoice) => void;
  onPrintPayment: (payment: PaymentRecord) => void;
}

export const CustomersView: React.FC<CustomersViewProps> = ({
  onCollectPayment,
  onReprintInvoice,
  onPrintPayment,
}) => {
  const { customers, invoices, payments, saveCustomer, deleteCustomer } = useShopData();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [showOutstandingOnly, setShowOutstandingOnly] = useState(false);

  // Add/Edit Modal
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [saving, setSaving] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [shopName, setShopName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [address, setAddress] = useState('');
  const [openingBalance, setOpeningBalance] = useState('0');

  // Profile Drawer/Modal
  const [profileCustomer, setProfileCustomer] = useState<Customer | null>(null);
  const [profileTab, setProfileTab] = useState<'invoices' | 'payments'>('invoices');
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (showOutstandingOnly && c.currentBalance <= 0) return false;
      if (!q) return true;
      return (
        c.customerName.toLowerCase().includes(q) ||
        c.mobileNumber.toLowerCase().includes(q) ||
        c.shopName.toLowerCase().includes(q)
      );
    });
  }, [customers, search, showOutstandingOnly]);

  const totalUdhaar = useMemo(
    () => customers.reduce((s, c) => s + Math.max(0, c.currentBalance), 0),
    [customers],
  );

  const openCreate = () => {
    setEditing(null);
    setCustomerName('');
    setShopName('');
    setMobileNumber('');
    setAddress('');
    setOpeningBalance('0');
    setShowForm(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setCustomerName(c.customerName);
    setShopName(c.shopName);
    setMobileNumber(c.mobileNumber);
    setAddress(c.address);
    setOpeningBalance(String(c.openingBalance));
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveCustomer(
        {
          customerName,
          shopName,
          mobileNumber,
          address,
          openingBalance: Number(openingBalance) || 0,
        },
        editing?.id,
      );
      showToast(editing ? 'Customer updated.' : 'Customer added.');
      setShowForm(false);
    } catch (err) {
      showToast(parseReadableError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteCustomer(deleteTarget.id);
      showToast('Customer deleted.');
      setDeleteTarget(null);
    } catch (err) {
      showToast(parseReadableError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const activeProfile = profileCustomer
    ? customers.find((c) => c.id === profileCustomer.id) || profileCustomer
    : null;

  const customerInvoices = useMemo(
    () =>
      activeProfile
        ? invoices.filter((inv) => inv.customerId === activeProfile.id)
        : [],
    [activeProfile, invoices],
  );

  const customerPayments = useMemo(
    () =>
      activeProfile
        ? payments.filter((p) => p.customerId === activeProfile.id)
        : [],
    [activeProfile, payments],
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
            Customers &amp; Udhaar Ledger
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
            {customers.length} customers · Total receivable:{' '}
            <span className="font-mono font-semibold text-red-700">{formatPKR(totalUdhaar)}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 min-h-[42px] whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          Add Customer
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 border-b border-slate-200 p-4">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer by name, shop, or mobile..."
              className="w-full rounded-lg border border-slate-300 pl-9 pr-3.5 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15 min-h-[40px]"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowOutstandingOnly((v) => !v)}
            className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors min-h-[40px] whitespace-nowrap ${
              showOutstandingOnly
                ? 'border-red-600 bg-red-50 text-red-800'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Outstanding Balance Only
          </button>
        </div>

        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <Users className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-3 text-sm font-medium text-slate-700">
              {customers.length === 0 ? 'No customers added yet' : 'No customers match your filter'}
            </p>
            {customers.length === 0 && (
              <button
                type="button"
                onClick={openCreate}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Add First Customer
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                <tr>
                  <th className="px-4 py-3">Customer / Shop</th>
                  <th className="px-4 py-3">Mobile</th>
                  <th className="px-4 py-3 text-right">Total Purchases</th>
                  <th className="px-4 py-3 text-right">Total Paid</th>
                  <th className="px-4 py-3 text-right">Current Balance</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => {
                          setProfileCustomer(c);
                          setProfileTab('invoices');
                        }}
                        className="text-left group"
                      >
                        <div className="font-semibold text-slate-900 group-hover:text-teal-700">
                          {c.customerName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {c.shopName || c.address || '—'}
                        </div>
                      </button>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-700 whitespace-nowrap">
                      {c.mobileNumber}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                      {formatPKR(c.totalPurchases)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-emerald-700 tabular-nums">
                      {formatPKR(c.totalPayments)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold tabular-nums">
                      <span className={c.currentBalance > 0 ? 'text-red-700' : 'text-emerald-700'}>
                        {formatPKR(c.currentBalance)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => onCollectPayment(c)}
                          title="Collect payment"
                          className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2 py-1.5 text-[11px] font-semibold text-teal-800 hover:bg-teal-100"
                        >
                          <Banknote className="h-3.5 w-3.5" />
                          <span className="hidden xl:inline">Pay</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setProfileCustomer(c);
                            setProfileTab('invoices');
                          }}
                          title="View profile & history"
                          className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          title="Edit customer"
                          className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        {c.totalPurchases === 0 && c.totalPayments === 0 && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(c)}
                            title="Delete customer"
                            className="rounded-md p-2 text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Customer Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {editing ? 'Edit Customer' : 'Add New Customer'}
              </h3>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Customer Name *</label>
                <input
                  required
                  maxLength={LIMITS.NAME_MAX}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Tariq Mahmood"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Customer Shop Name</label>
                <input
                  maxLength={LIMITS.NAME_MAX}
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="e.g. Tariq Telecom"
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
                  placeholder="03001234567"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
                <input
                  maxLength={LIMITS.ADDRESS_MAX}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Market / Street / City"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                />
              </div>
              {!editing && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Previous Opening Balance (PKR)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={openingBalance}
                    onChange={(e) => setOpeningBalance(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-700 focus:outline-none"
                  />
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-teal-700 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editing ? 'Update' : 'Save Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customer Profile History Modal */}
      {activeProfile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm overflow-y-auto">
          <div className="my-6 w-full max-w-2xl rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex items-start justify-between border-b border-slate-200 p-5 bg-slate-50">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  {activeProfile.customerName}
                </h3>
                <p className="text-xs text-slate-600">
                  {activeProfile.shopName ? `${activeProfile.shopName} · ` : ''}
                  <span className="font-mono">{activeProfile.mobileNumber}</span>
                  {activeProfile.address ? ` · ${activeProfile.address}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProfileCustomer(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-b border-slate-200 p-4 text-xs">
              <div>
                <div className="text-slate-500">Opening Bal</div>
                <div className="mt-0.5 font-mono font-semibold text-slate-800 tabular-nums">
                  {formatPKR(activeProfile.openingBalance)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Total Purchases</div>
                <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                  {formatPKR(activeProfile.totalPurchases)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Total Paid</div>
                <div className="mt-0.5 font-mono font-semibold text-emerald-700 tabular-nums">
                  {formatPKR(activeProfile.totalPayments)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Outstanding Bal</div>
                <div className="mt-0.5 font-mono font-bold text-red-700 tabular-nums">
                  {formatPKR(activeProfile.currentBalance)}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-2.5">
              <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setProfileTab('invoices')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                    profileTab === 'invoices' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Invoices ({customerInvoices.length})
                </button>
                <button
                  type="button"
                  onClick={() => setProfileTab('payments')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                    profileTab === 'payments' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Payments ({customerPayments.length})
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  const target = activeProfile;
                  setProfileCustomer(null);
                  onCollectPayment(target);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
              >
                <Banknote className="h-3.5 w-3.5" />
                Collect Payment
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 p-4">
              {profileTab === 'invoices' ? (
                customerInvoices.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500">No invoices yet for this customer.</p>
                ) : (
                  customerInvoices.map((inv) => (
                    <div key={inv.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="font-mono font-semibold text-slate-900">
                          {inv.invoiceNumber} · <span className="font-sans font-normal text-slate-500">{inv.invoiceDate}</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
                          Net: {formatPKR(inv.netAmount)} · Paid: {formatPKR(inv.paidAmount)} · Rem: {formatPKR(inv.remainingBalance)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onReprintInvoice(inv)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 shrink-0"
                      >
                        <Printer className="h-3 w-3" />
                        Reprint
                      </button>
                    </div>
                  ))
                )
              ) : customerPayments.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">No payment records yet.</p>
              ) : (
                customerPayments.map((p) => (
                  <div key={p.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-mono font-semibold text-slate-900">
                        {p.receiptNumber} · <span className="font-sans font-normal text-slate-500">{formatDate(p.paymentDate)}</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-600">
                        {p.paymentMethod} {p.invoiceNumber ? `· ${p.invoiceNumber}` : ''} · Bal: {formatPKR(p.previousBalance)} → {formatPKR(p.newBalance)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono font-bold text-emerald-700 tabular-nums">
                        {formatPKR(p.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onPrintPayment(p)}
                        className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                        title="Print payment receipt"
                      >
                        <Printer className="h-3.5 w-3.5" />
                      </button>
                    </div>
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
        title="Delete Customer?"
        description={`Delete "${deleteTarget?.customerName}"? Only customers with zero invoice or payment history can be removed.`}
        confirmLabel="Delete"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
