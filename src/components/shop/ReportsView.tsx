import React, { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { useShopData } from '../../contexts/ShopDataContext';
import { PAYMENT_METHODS } from '../../lib/constants';
import { downloadCSV, formatPKR, todayISO } from '../../lib/format';

type ReportTab =
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'purchase'
  | 'profit'
  | 'outstanding'
  | 'payments'
  | 'stock';

const REPORT_TABS: { id: ReportTab; label: string }[] = [
  { id: 'daily', label: 'Daily Sales' },
  { id: 'weekly', label: 'Weekly Sales' },
  { id: 'monthly', label: 'Monthly Sales' },
  { id: 'purchase', label: 'Purchases' },
  { id: 'profit', label: 'Profit Report' },
  { id: 'outstanding', label: 'Outstanding' },
  { id: 'payments', label: 'Collections' },
  { id: 'stock', label: 'Stock Report' },
];

export const ReportsView: React.FC = () => {
  const { products, customers, invoices, payments, stockTransactions } = useShopData();
  const [activeTab, setActiveTab] = useState<ReportTab>('daily');
  const [selectedDate, setSelectedDate] = useState(todayISO());
  const [selectedMonth, setSelectedMonth] = useState(todayISO().slice(0, 7));

  const dailyInvoices = useMemo(
    () => invoices.filter((i) => i.invoiceDate === selectedDate),
    [invoices, selectedDate],
  );

  const weeklyInvoices = useMemo(() => {
    const start = new Date();
    start.setDate(start.getDate() - 6);
    const startIso = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(
      start.getDate(),
    ).padStart(2, '0')}`;
    return invoices.filter((i) => i.invoiceDate >= startIso);
  }, [invoices]);

  const monthlyInvoices = useMemo(
    () => invoices.filter((i) => i.invoiceDate.startsWith(selectedMonth)),
    [invoices, selectedMonth],
  );

  const purchaseEntries = useMemo(
    () => stockTransactions.filter((t) => t.type === 'in' || t.type === 'initial'),
    [stockTransactions],
  );

  const outstandingCustomers = useMemo(
    () =>
      [...customers]
        .filter((c) => c.currentBalance > 0)
        .sort((a, b) => b.currentBalance - a.currentBalance),
    [customers],
  );

  const paymentsByMethod = useMemo(
    () =>
      PAYMENT_METHODS.map((method) => {
        const list = payments.filter((p) => p.paymentMethod === method);
        return {
          method,
          count: list.length,
          total: list.reduce((s, p) => s + p.amount, 0),
        };
      }),
    [payments],
  );

  const totals = useMemo(() => {
    const list =
      activeTab === 'daily'
        ? dailyInvoices
        : activeTab === 'weekly'
          ? weeklyInvoices
          : activeTab === 'monthly'
            ? monthlyInvoices
            : invoices;
    return {
      sales: list.reduce((s, i) => s + i.netAmount, 0),
      discount: list.reduce((s, i) => s + i.discountAmount, 0),
      cost: list.reduce((s, i) => s + i.totalCost, 0),
      profit: list.reduce((s, i) => s + i.profit, 0),
      paid: list.reduce((s, i) => s + i.paidAmount, 0),
    };
  }, [activeTab, dailyInvoices, weeklyInvoices, monthlyInvoices, invoices]);

  const stockTotals = useMemo(() => {
    return {
      units: products.reduce((s, p) => s + Math.max(0, p.quantity), 0),
      costValue: products.reduce((s, p) => s + Math.max(0, p.quantity) * p.purchasePrice, 0),
      wholesaleValue: products.reduce((s, p) => s + Math.max(0, p.quantity) * p.wholesalePrice, 0),
      lowCount: products.filter((p) => p.quantity <= p.lowStockAlert).length,
    };
  }, [products]);

  const handleExportCSV = () => {
    if (activeTab === 'daily' || activeTab === 'weekly' || activeTab === 'monthly' || activeTab === 'profit') {
      const list =
        activeTab === 'daily'
          ? dailyInvoices
          : activeTab === 'weekly'
            ? weeklyInvoices
            : activeTab === 'monthly'
              ? monthlyInvoices
              : invoices;
      downloadCSV(
        `${activeTab}-report-${todayISO()}.csv`,
        ['Invoice #', 'Date', 'Customer', 'Subtotal', 'Discount', 'Net Sales', 'Purchase Cost', 'Profit', 'Paid'],
        list.map((i) => [
          i.invoiceNumber,
          i.invoiceDate,
          i.customerName,
          i.subtotal,
          i.discountAmount,
          i.netAmount,
          i.totalCost,
          i.profit,
          i.paidAmount,
        ]),
      );
    } else if (activeTab === 'outstanding') {
      downloadCSV(
        `outstanding-udhaar-${todayISO()}.csv`,
        ['Customer', 'Shop', 'Mobile', 'Total Purchases', 'Total Paid', 'Current Balance'],
        outstandingCustomers.map((c) => [
          c.customerName,
          c.shopName,
          c.mobileNumber,
          c.totalPurchases,
          c.totalPayments,
          c.currentBalance,
        ]),
      );
    } else if (activeTab === 'payments') {
      downloadCSV(
        `payment-collections-${todayISO()}.csv`,
        ['Receipt #', 'Date', 'Customer', 'Method', 'Amount', 'Note'],
        payments.map((p) => [p.receiptNumber, p.paymentDate, p.customerName, p.paymentMethod, p.amount, p.note]),
      );
    } else if (activeTab === 'stock') {
      downloadCSV(
        `stock-report-${todayISO()}.csv`,
        ['Product', 'Code', 'Category', 'Qty', 'Purchase Price', 'Wholesale Price', 'Cost Value'],
        products.map((p) => [
          p.name,
          p.code,
          p.category,
          p.quantity,
          p.purchasePrice,
          p.wholesalePrice,
          Math.max(0, p.quantity) * p.purchasePrice,
        ]),
      );
    } else if (activeTab === 'purchase') {
      downloadCSV(
        `purchase-stockin-${todayISO()}.csv`,
        ['Product', 'Type', 'Qty Added', 'Unit Cost', 'Total Cost', 'Note'],
        purchaseEntries.map((t) => [
          t.productName,
          t.type,
          t.quantityChange,
          t.unitCost,
          Math.max(0, t.quantityChange) * t.unitCost,
          t.note,
        ]),
      );
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
            Business Reports
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
            Sales, profit (purchase cost vs net sale after discounts), Udhaar, and inventory analytics.
          </p>
        </div>
        <div className="flex items-center gap-2 no-print">
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 min-h-[40px]"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 min-h-[40px]"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Report
          </button>
        </div>
      </div>

      {/* Report Tabs */}
      <div className="no-print flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1.5 overflow-x-auto">
        {REPORT_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap min-h-[38px] ${
              activeTab === tab.id
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Date/Month Picker where applicable */}
      {activeTab === 'daily' && (
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-slate-600">Select Date:</label>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono"
          />
        </div>
      )}
      {activeTab === 'monthly' && (
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-slate-600">Select Month:</label>
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono"
          />
        </div>
      )}

      {/* SALES / PROFIT REPORTS */}
      {(activeTab === 'daily' ||
        activeTab === 'weekly' ||
        activeTab === 'monthly' ||
        activeTab === 'profit') && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Net Sales (After Discount)</div>
              <div className="mt-1.5 font-mono text-xl font-bold text-slate-900 tabular-nums">
                {formatPKR(totals.sales)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Total Discounts Given</div>
              <div className="mt-1.5 font-mono text-xl font-bold text-amber-700 tabular-nums">
                {formatPKR(totals.discount)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Cost of Goods Sold</div>
              <div className="mt-1.5 font-mono text-xl font-bold text-slate-700 tabular-nums">
                {formatPKR(totals.cost)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Net Profit</div>
              <div
                className={`mt-1.5 font-mono text-xl font-bold tabular-nums ${
                  totals.profit >= 0 ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {formatPKR(totals.profit)}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                <tr>
                  <th className="px-4 py-3">Invoice #</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3 text-right">Net Sale</th>
                  <th className="px-4 py-3 text-right">Discount</th>
                  <th className="px-4 py-3 text-right">Cost</th>
                  <th className="px-4 py-3 text-right">Profit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(activeTab === 'daily'
                  ? dailyInvoices
                  : activeTab === 'weekly'
                    ? weeklyInvoices
                    : activeTab === 'monthly'
                      ? monthlyInvoices
                      : invoices
                ).map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">
                      {inv.invoiceNumber}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600">
                      {inv.invoiceDate}
                    </td>
                    <td className="px-4 py-2.5 text-slate-800">{inv.customerName}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                      {formatPKR(inv.netAmount)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-amber-700 tabular-nums">
                      {inv.discountAmount > 0 ? formatPKR(inv.discountAmount) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-600 tabular-nums">
                      {formatPKR(inv.totalCost)}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right font-mono font-bold tabular-nums ${
                        inv.profit >= 0 ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {formatPKR(inv.profit)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PURCHASE REPORT */}
      {activeTab === 'purchase' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 max-w-xl">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Total Stock-In Value</div>
              <div className="mt-1.5 font-mono text-xl font-bold text-slate-900 tabular-nums">
                {formatPKR(
                  purchaseEntries.reduce(
                    (s, t) => s + Math.max(0, t.quantityChange) * t.unitCost,
                    0,
                  ),
                )}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Total Units Purchased</div>
              <div className="mt-1.5 font-mono text-xl font-bold text-slate-900 tabular-nums">
                {purchaseEntries.reduce((s, t) => s + Math.max(0, t.quantityChange), 0)}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                <tr>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 text-right">Qty Added</th>
                  <th className="px-4 py-3 text-right">Unit Cost</th>
                  <th className="px-4 py-3 text-right">Total Purchase</th>
                  <th className="px-4 py-3">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {purchaseEntries.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{t.productName}</td>
                    <td className="px-4 py-2.5 capitalize text-slate-600">{t.type}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                      {t.quantityChange}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                      {formatPKR(t.unitCost)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {formatPKR(Math.max(0, t.quantityChange) * t.unitCost)}
                    </td>
                    <td className="px-4 py-2.5 text-slate-500">{t.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CUSTOMER OUTSTANDING */}
      {activeTab === 'outstanding' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
          <div className="border-b border-slate-200 p-4 flex items-center justify-between">
            <span className="font-display text-sm font-bold text-slate-900">
              Customer Outstanding Balances ({outstandingCustomers.length})
            </span>
            <span className="font-mono text-sm font-bold text-red-700 tabular-nums">
              {formatPKR(outstandingCustomers.reduce((s, c) => s + c.currentBalance, 0))}
            </span>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
              <tr>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Mobile</th>
                <th className="px-4 py-3 text-right">Total Purchases</th>
                <th className="px-4 py-3 text-right">Total Paid</th>
                <th className="px-4 py-3 text-right">Outstanding Udhaar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {outstandingCustomers.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-semibold text-slate-900">
                    {c.customerName}
                    {c.shopName && <div className="text-[11px] font-normal text-slate-500">{c.shopName}</div>}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-700">{c.mobileNumber}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                    {formatPKR(c.totalPurchases)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-emerald-700 tabular-nums">
                    {formatPKR(c.totalPayments)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-bold text-red-700 tabular-nums">
                    {formatPKR(c.currentBalance)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* PAYMENT COLLECTIONS */}
      {activeTab === 'payments' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {paymentsByMethod.map((row) => (
              <div key={row.method} className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="text-xs font-medium text-slate-500">{row.method}</div>
                <div className="mt-1 font-mono text-lg font-bold text-emerald-700 tabular-nums">
                  {formatPKR(row.total)}
                </div>
                <div className="text-[11px] text-slate-400">{row.count} receipts</div>
              </div>
            ))}
          </div>
          <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                <tr>
                  <th className="px-4 py-3">Receipt #</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">{p.receiptNumber}</td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600">{p.paymentDate}</td>
                    <td className="px-4 py-2.5 text-slate-800">{p.customerName}</td>
                    <td className="px-4 py-2.5 text-slate-600">{p.paymentMethod}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-emerald-700 tabular-nums">
                      {formatPKR(p.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* STOCK REPORT */}
      {activeTab === 'stock' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Total Units in Stock</div>
              <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                {stockTotals.units}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Stock Cost Value</div>
              <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                {formatPKR(stockTotals.costValue)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Wholesale Stock Value</div>
              <div className="mt-1 font-mono text-xl font-bold text-teal-700 tabular-nums">
                {formatPKR(stockTotals.wholesaleValue)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Low Stock SKUs</div>
              <div className="mt-1 font-mono text-xl font-bold text-amber-700 tabular-nums">
                {stockTotals.lowCount}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                <tr>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Qty</th>
                  <th className="px-4 py-3 text-right">Cost</th>
                  <th className="px-4 py-3 text-right">Wholesale</th>
                  <th className="px-4 py-3 text-right">Stock Cost Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{p.name}</td>
                    <td className="px-4 py-2.5 text-slate-600">{p.category}</td>
                    <td
                      className={`px-4 py-2.5 text-right font-mono font-bold tabular-nums ${
                        p.quantity <= p.lowStockAlert ? 'text-amber-700' : 'text-slate-900'
                      }`}
                    >
                      {p.quantity}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                      {formatPKR(p.purchasePrice)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                      {formatPKR(p.wholesalePrice)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {formatPKR(Math.max(0, p.quantity) * p.purchasePrice)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
