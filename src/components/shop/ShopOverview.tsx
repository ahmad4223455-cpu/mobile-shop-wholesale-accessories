import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  Package,
  Printer,
  ShoppingCart,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useShopData } from '../../contexts/ShopDataContext';
import { formatDate, formatNumber, formatPKR, todayISO } from '../../lib/format';
import { Invoice } from '../../lib/types';

export type ShopNavTab =
  | 'dashboard'
  | 'pos'
  | 'products'
  | 'customers'
  | 'invoices'
  | 'payments'
  | 'reports'
  | 'printers'
  | 'settings';

interface ShopOverviewProps {
  onNavigate: (tab: ShopNavTab) => void;
  onReprintInvoice: (invoice: Invoice) => void;
}

export const ShopOverview: React.FC<ShopOverviewProps> = ({
  onNavigate,
  onReprintInvoice,
}) => {
  const { products, customers, invoices, payments, loading } = useShopData();
  const today = todayISO();

  const metrics = useMemo(() => {
    let todaySales = 0;
    let totalSales = 0;
    let totalProfit = 0;
    for (const inv of invoices) {
      totalSales += inv.netAmount;
      totalProfit += inv.profit;
      if (inv.invoiceDate === today) {
        todaySales += inv.netAmount;
      }
    }
    const totalReceived = payments.reduce((sum, p) => sum + p.amount, 0);
    const totalOutstanding = customers.reduce((sum, c) => sum + Math.max(0, c.currentBalance), 0);
    const lowStockProducts = products.filter((p) => p.quantity <= p.lowStockAlert);

    return {
      todaySales,
      totalSales,
      totalProfit,
      totalReceived,
      totalOutstanding,
      lowStockProducts,
    };
  }, [products, customers, invoices, payments, today]);

  const chartData = useMemo(() => {
    const days: { date: string; label: string; sales: number; collections: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate(),
      ).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-PK', { weekday: 'short', day: 'numeric' });
      const sales = invoices
        .filter((inv) => inv.invoiceDate === iso)
        .reduce((s, inv) => s + inv.netAmount, 0);
      const collections = payments
        .filter((p) => p.paymentDate === iso)
        .reduce((s, p) => s + p.amount, 0);
      days.push({ date: iso, label, sales, collections });
    }
    return days;
  }, [invoices, payments]);

  const recentInvoices = invoices.slice(0, 8);

  if (loading && products.length === 0 && invoices.length === 0) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-slate-200/70 animate-pulse" />
          ))}
        </div>
        <div className="h-64 rounded-xl bg-slate-200/70 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
            Dashboard Overview
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
            Real-time wholesale performance, Udhaar receivables, and stock health.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('payments')}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 min-h-[42px] whitespace-nowrap"
          >
            <Banknote className="h-4 w-4 text-teal-700" />
            Collect Payment
          </button>
          <button
            type="button"
            onClick={() => onNavigate('pos')}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 min-h-[42px] whitespace-nowrap"
          >
            <ShoppingCart className="h-4 w-4" />
            New Bill (POS)
          </button>
        </div>
      </div>

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">Today's Sales</div>
          <div className="mt-2 font-mono text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
            {formatPKR(metrics.todaySales)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">{formatDate(today)}</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">Total Sales</div>
          <div className="mt-2 font-mono text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
            {formatPKR(metrics.totalSales)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {formatNumber(invoices.length)} invoices recorded
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">Total Received</div>
          <div className="mt-2 font-mono text-xl sm:text-2xl font-bold text-emerald-700 tabular-nums">
            {formatPKR(metrics.totalReceived)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {formatNumber(payments.length)} payment entries
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">Outstanding Udhaar</div>
          <div className="mt-2 font-mono text-xl sm:text-2xl font-bold text-red-700 tabular-nums">
            {formatPKR(metrics.totalOutstanding)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Across active customer ledgers</div>
        </div>
      </div>

      {/* Secondary Count Strip */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => onNavigate('customers')}
          className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 text-left hover:bg-slate-50 transition-colors"
        >
          <div>
            <div className="text-xs text-slate-500">Total Customers</div>
            <div className="mt-1 font-mono text-lg sm:text-xl font-bold text-slate-900 tabular-nums">
              {formatNumber(customers.length)}
            </div>
          </div>
          <Users className="h-5 w-5 text-slate-400 shrink-0 hidden sm:block" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('products')}
          className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 text-left hover:bg-slate-50 transition-colors"
        >
          <div>
            <div className="text-xs text-slate-500">Total Products</div>
            <div className="mt-1 font-mono text-lg sm:text-xl font-bold text-slate-900 tabular-nums">
              {formatNumber(products.length)}
            </div>
          </div>
          <Package className="h-5 w-5 text-slate-400 shrink-0 hidden sm:block" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('products')}
          className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 text-left hover:bg-slate-50 transition-colors"
        >
          <div>
            <div className="text-xs text-slate-500">Low Stock Items</div>
            <div
              className={`mt-1 font-mono text-lg sm:text-xl font-bold tabular-nums ${
                metrics.lowStockProducts.length > 0 ? 'text-amber-700' : 'text-slate-900'
              }`}
            >
              {formatNumber(metrics.lowStockProducts.length)}
            </div>
          </div>
          <AlertTriangle
            className={`h-5 w-5 shrink-0 hidden sm:block ${
              metrics.lowStockProducts.length > 0 ? 'text-amber-600' : 'text-slate-400'
            }`}
          />
        </button>
      </div>

      {/* Chart & Low Stock Alert Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                7-Day Sales &amp; Collections (PKR)
              </h3>
              <p className="text-xs text-slate-500">Daily net invoices compared to received payments</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap"
            >
              Reports
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 5, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
                />
                <Tooltip
                  formatter={(value) => formatPKR(Number(value))}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="sales" name="Net Sales" fill="#0F172A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="collections" name="Collections" fill="#0F766E" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Low Stock Alert Panel */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm font-bold text-slate-900">Low Stock Alerts</h3>
            <span className="text-xs font-mono text-slate-500">
              {metrics.lowStockProducts.length} items
            </span>
          </div>
          {metrics.lowStockProducts.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
              <Package className="h-8 w-8 text-slate-300" />
              <p className="mt-2 text-xs text-slate-500">
                {products.length === 0
                  ? 'Add your first product to track stock levels.'
                  : 'All products are above their low-stock alert threshold.'}
              </p>
            </div>
          ) : (
            <div className="flex-1 divide-y divide-slate-100 overflow-y-auto max-h-60">
              {metrics.lowStockProducts.slice(0, 8).map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 truncate">{p.name}</div>
                    <div className="text-[11px] text-slate-500">{p.category || 'General'}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono font-bold text-amber-700 tabular-nums">
                      {p.quantity} left
                    </div>
                    <div className="text-[10px] text-slate-400">Alert: {p.lowStockAlert}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Invoices */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h3 className="font-display text-sm font-bold text-slate-900">Recent Invoices</h3>
          <button
            type="button"
            onClick={() => onNavigate('invoices')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap"
          >
            View All Invoices
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {recentInvoices.length === 0 ? (
          <div className="p-10 text-center">
            <Wallet className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-2.5 text-sm font-medium text-slate-700">No invoices yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Create your first wholesale bill using the POS Billing screen.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('pos')}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
            >
              Open POS Billing
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Invoice #</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Net Amount</th>
                  <th className="px-4 py-3 text-right">Paid</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Print</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {inv.invoiceNumber}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{inv.customerName}</div>
                      <div className="text-[11px] text-slate-500">{inv.customerMobile}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                      {inv.invoiceDate}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-medium text-slate-900 tabular-nums">
                      {formatPKR(inv.netAmount)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-emerald-700 tabular-nums">
                      {formatPKR(inv.paidAmount)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-red-700 tabular-nums">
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
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onReprintInvoice(inv)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Printer className="h-3 w-3" />
                        Reprint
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
  );
};
