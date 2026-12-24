import React, { useMemo, useState } from 'react';
import {
  Banknote,
  Download,
  Eye,
  FileDown,
  FileText,
  Printer,
  Search,
  Share2,
} from 'lucide-react';
import { useShopData } from '../../contexts/ShopDataContext';
import { formatPKR } from '../../lib/format';
import { Invoice } from '../../lib/types';

interface InvoicesViewProps {
  onReprintInvoice: (invoice: Invoice) => void;
  onCollectInvoicePayment: (invoice: Invoice) => void;
  onDownloadImage?: (invoice: Invoice, format: 'png' | 'jpg') => void;
  onDownloadPdf?: (invoice: Invoice) => void;
  onShareWhatsApp?: (invoice: Invoice) => void;
}

export const InvoicesView: React.FC<InvoicesViewProps> = ({
  onReprintInvoice,
  onCollectInvoicePayment,
  onDownloadImage,
  onDownloadPdf,
  onShareWhatsApp,
}) => {
  const { invoices } = useShopData();
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'partial' | 'unpaid'>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (statusFilter !== 'all' && inv.paymentStatus !== statusFilter) return false;
      if (dateFilter && inv.invoiceDate !== dateFilter) return false;
      if (!q) return true;
      return (
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.customerName.toLowerCase().includes(q) ||
        inv.customerMobile.toLowerCase().includes(q)
      );
    });
  }, [invoices, search, dateFilter, statusFilter]);

  const summary = useMemo(() => {
    const total = filtered.reduce((s, i) => s + i.netAmount, 0);
    const paid = filtered.reduce((s, i) => s + i.paidAmount, 0);
    const profit = filtered.reduce((s, i) => s + i.profit, 0);
    return { total, paid, profit };
  }, [filtered]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
          Invoice History
        </h2>
        <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
          {filtered.length} invoices · Net sales:{' '}
          <span className="font-mono font-semibold text-slate-900">{formatPKR(summary.total)}</span>{' '}
          · Paid:{' '}
          <span className="font-mono font-semibold text-emerald-700">{formatPKR(summary.paid)}</span>{' '}
          · Profit:{' '}
          <span className="font-mono font-semibold text-teal-700">{formatPKR(summary.profit)}</span>
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3 border-b border-slate-200 p-4">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by invoice #, customer name, or mobile..."
              className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-teal-700 focus:outline-none min-h-[40px]"
            />
          </div>

          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-700 min-h-[40px]"
          />
          {dateFilter && (
            <button
              type="button"
              onClick={() => setDateFilter('')}
              className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap"
            >
              Clear date
            </button>
          )}

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(['all', 'paid', 'partial', 'unpaid'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize min-h-[34px] ${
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

        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <FileText className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-3 text-sm font-medium text-slate-700">No invoices found</p>
            <p className="mt-1 text-xs text-slate-500">
              Adjust your filters or create a new invoice from POS Billing.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                <tr>
                  <th className="px-4 py-3">Invoice #</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3 text-right">Subtotal</th>
                  <th className="px-4 py-3 text-right">Discount</th>
                  <th className="px-4 py-3 text-right">Net Bill</th>
                  <th className="px-4 py-3 text-right">Paid</th>
                  <th className="px-4 py-3 text-right">Rem Bal</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {inv.invoiceNumber}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                      {inv.invoiceDate}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{inv.customerName}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {inv.customerMobile}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-600 tabular-nums">
                      {formatPKR(inv.subtotal)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-amber-700 tabular-nums">
                      {inv.discountAmount > 0 ? `-${formatPKR(inv.discountAmount)}` : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {formatPKR(inv.netAmount)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-emerald-700 tabular-nums">
                      {formatPKR(inv.paidAmount)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-red-700 tabular-nums">
                      {formatPKR(inv.remainingBalance)}
                    </td>
                    <td className="px-4 py-3 capitalize font-semibold">
                      <span
                        className={
                          inv.paymentStatus === 'paid'
                            ? 'text-emerald-700'
                            : inv.paymentStatus === 'partial'
                              ? 'text-amber-700'
                              : 'text-red-700'
                        }
                      >
                        {inv.paymentStatus}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        {inv.remainingBalance > 0 && (
                          <button
                            type="button"
                            onClick={() => onCollectInvoicePayment(inv)}
                            title="Collect payment"
                            className="rounded-md p-1.5 text-teal-700 hover:bg-teal-50"
                          >
                            <Banknote className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onReprintInvoice(inv)}
                          title="Open saved invoice"
                          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        {onDownloadImage && (
                          <button
                            type="button"
                            onClick={() => onDownloadImage(inv, 'png')}
                            title="Download invoice PNG image"
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {onDownloadPdf && (
                          <button
                            type="button"
                            onClick={() => onDownloadPdf(inv)}
                            title="Download invoice PDF"
                            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <FileDown className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {onShareWhatsApp && (
                          <button
                            type="button"
                            onClick={() => onShareWhatsApp(inv)}
                            title="Share invoice on WhatsApp"
                            className="rounded-md p-1.5 text-emerald-700 hover:bg-emerald-50"
                          >
                            <Share2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onReprintInvoice(inv)}
                          title="Reprint receipt (no duplicate entry)"
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <Printer className="h-3 w-3" />
                          Reprint
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
