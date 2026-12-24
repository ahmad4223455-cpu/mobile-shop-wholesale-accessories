import React, { useMemo, useState } from 'react';
import { Banknote, Printer, Search, Wallet } from 'lucide-react';
import { useShopData } from '../../contexts/ShopDataContext';
import { LIMITS, PAYMENT_METHODS } from '../../lib/constants';
import { parseReadableError } from '../../lib/firebase';
import { formatPKR, todayISO } from '../../lib/format';
import { Customer, Invoice, PaymentMethod, PaymentRecord } from '../../lib/types';
import { useToast } from '../Toast';

interface PaymentsViewProps {
  preselectedCustomer?: Customer | null;
  preselectedInvoice?: Invoice | null;
  onClearPreselect: () => void;
  onPrintPayment: (payment: PaymentRecord) => void;
}

export const PaymentsView: React.FC<PaymentsViewProps> = ({
  preselectedCustomer,
  preselectedInvoice,
  onClearPreselect,
  onPrintPayment,
}) => {
  const { customers, payments, collectPaymentAtomic } = useShopData();
  const { showToast } = useToast();

  const [customerId, setCustomerId] = useState(
    preselectedCustomer?.id || preselectedInvoice?.customerId || '',
  );
  const [amount, setAmount] = useState(
    preselectedInvoice && preselectedInvoice.remainingBalance > 0
      ? String(preselectedInvoice.remainingBalance)
      : '',
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [paymentDate, setPaymentDate] = useState(todayISO());
  const [note, setNote] = useState(
    preselectedInvoice ? `Payment for ${preselectedInvoice.invoiceNumber}` : '',
  );
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');

  React.useEffect(() => {
    if (preselectedCustomer) {
      setCustomerId(preselectedCustomer.id);
    } else if (preselectedInvoice) {
      setCustomerId(preselectedInvoice.customerId);
      if (preselectedInvoice.remainingBalance > 0) {
        setAmount(String(preselectedInvoice.remainingBalance));
      }
      setNote(`Payment for ${preselectedInvoice.invoiceNumber}`);
    }
  }, [preselectedCustomer, preselectedInvoice]);

  const selectedCustomer = customers.find((c) => c.id === customerId);
  const numAmount = Math.max(0, Number(amount) || 0);
  const projectedBalance = selectedCustomer
    ? Math.round((selectedCustomer.currentBalance - numAmount) * 100) / 100
    : 0;

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return payments;
    return payments.filter(
      (p) =>
        p.receiptNumber.toLowerCase().includes(q) ||
        p.customerName.toLowerCase().includes(q) ||
        p.paymentMethod.toLowerCase().includes(q) ||
        p.invoiceNumber.toLowerCase().includes(q),
    );
  }, [payments, search]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId) {
      showToast('Select a customer first.', 'error');
      return;
    }
    if (numAmount <= 0) {
      showToast('Enter a payment amount greater than zero.', 'error');
      return;
    }

    setSaving(true);
    try {
      const record = await collectPaymentAtomic({
        customerId,
        amount: numAmount,
        paymentMethod,
        invoiceId: preselectedInvoice?.id,
        invoiceNumber: preselectedInvoice?.invoiceNumber,
        note,
        paymentDate,
      });
      setAmount('');
      setNote('');
      onClearPreselect();
      showToast(`Receipt ${record.receiptNumber} recorded.`);
      onPrintPayment(record);
    } catch (err) {
      showToast(parseReadableError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
          Payment Collection
        </h2>
        <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
          Receive customer payments at any time and automatically reduce their Udhaar balance.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Collect Payment Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Banknote className="h-4 w-4 text-teal-700" />
            <h3 className="font-display text-sm font-bold text-slate-900">Record Payment</h3>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Customer *</label>
            <select
              required
              value={customerId}
              onChange={(e) => {
                setCustomerId(e.target.value);
                onClearPreselect();
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-teal-700 focus:outline-none"
            >
              <option value="">Select customer...</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.customerName} ({formatPKR(c.currentBalance)})
                </option>
              ))}
            </select>
          </div>

          {selectedCustomer && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1 tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-500">Current Outstanding</span>
                <span className="font-mono font-bold text-red-700">
                  {formatPKR(selectedCustomer.currentBalance)}
                </span>
              </div>
              {numAmount > 0 && (
                <div className="flex justify-between border-t border-slate-200 pt-1">
                  <span className="text-slate-600">Balance After Payment</span>
                  <span
                    className={`font-mono font-bold ${
                      projectedBalance > 0 ? 'text-amber-700' : 'text-emerald-700'
                    }`}
                  >
                    {formatPKR(projectedBalance)}
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Amount (PKR) *</label>
              <input
                required
                type="number"
                min="1"
                step="1"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 5000"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm font-bold text-emerald-700 focus:border-teal-700 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Payment Date</label>
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-xs focus:border-teal-700 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Payment Method *</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {PAYMENT_METHODS.map((method) => (
                <button
                  key={method}
                  type="button"
                  onClick={() => setPaymentMethod(method)}
                  className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                    paymentMethod === method
                      ? 'border-teal-700 bg-teal-50 text-teal-900'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {method}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Reference / Note</label>
            <input
              maxLength={LIMITS.NOTE_MAX}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Transaction ID, JazzCash #, or note"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={saving || !customerId}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 py-3 text-xs font-bold text-white hover:bg-teal-800 transition-colors min-h-[46px] disabled:opacity-50"
          >
            <Printer className="h-4 w-4" />
            {saving ? 'Recording Payment...' : 'Save Payment & Generate Receipt'}
          </button>
        </form>

        {/* Payment History Table */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 p-4">
            <h3 className="font-display text-sm font-bold text-slate-900">
              Payment History ({filteredPayments.length})
            </h3>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search receipt or customer..."
                className="w-full rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-xs focus:border-teal-700 focus:outline-none"
              />
            </div>
          </div>

          {filteredPayments.length === 0 ? (
            <div className="p-10 text-center">
              <Wallet className="mx-auto h-9 w-9 text-slate-300" />
              <p className="mt-2.5 text-xs text-slate-500">No payment receipts recorded yet.</p>
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium sticky top-0">
                  <tr>
                    <th className="px-4 py-2.5">Receipt #</th>
                    <th className="px-4 py-2.5">Customer</th>
                    <th className="px-4 py-2.5">Method</th>
                    <th className="px-4 py-2.5 text-right">Received</th>
                    <th className="px-4 py-2.5 text-right">New Bal</th>
                    <th className="px-4 py-2.5 text-right">Print</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPayments.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5">
                        <div className="font-mono font-semibold text-slate-900">
                          {p.receiptNumber}
                        </div>
                        <div className="font-mono text-[10px] text-slate-500">{p.paymentDate}</div>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-slate-900">{p.customerName}</div>
                        <div className="text-[11px] text-slate-500">
                          {p.invoiceNumber || p.note || '—'}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap">
                        {p.paymentMethod}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                        {formatPKR(p.amount)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                        {formatPKR(p.newBalance)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => onPrintPayment(p)}
                          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          title="Print receipt"
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
