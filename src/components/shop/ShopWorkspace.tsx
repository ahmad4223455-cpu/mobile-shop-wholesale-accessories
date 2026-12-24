import React, { useState } from 'react';
import {
  Banknote,
  BarChart3,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Printer,
  RefreshCw,
  Settings,
  ShoppingCart,
  Store,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { PrinterProvider, usePrinter } from '../../contexts/PrinterContext';
import { ShopDataProvider, useShopData } from '../../contexts/ShopDataContext';
import { APP_BRAND } from '../../lib/constants';
import { daysUntilExpiry, formatDate, getPlanLabel } from '../../lib/format';
import {
  downloadInvoiceImage,
  downloadInvoicePdf,
  shareInvoiceOnWhatsApp,
} from '../../lib/invoiceExport';
import { Customer, Invoice, InvoiceItem, PaymentRecord } from '../../lib/types';
import { PWAInstallButton } from '../PWAInstallButton';
import { ReceiptPayload, ThermalReceiptModal } from '../ThermalReceiptModal';
import { useToast } from '../Toast';
import { CustomersView } from './CustomersView';
import { InvoicesView } from './InvoicesView';
import { PaymentsView } from './PaymentsView';
import { POSBillingView } from './POSBillingView';
import { PrinterSettingsView } from './PrinterSettingsView';
import { ProductsView } from './ProductsView';
import { ReportsView } from './ReportsView';
import { SettingsView } from './SettingsView';
import { ShopNavTab, ShopOverview } from './ShopOverview';

const NAV_ITEMS: { id: ShopNavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'pos', label: 'POS Billing', icon: ShoppingCart },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'invoices', label: 'Invoices', icon: FileText },
  { id: 'payments', label: 'Payments', icon: Banknote },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'printers', label: 'Printer Settings', icon: Printer },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const ShopWorkspaceInner: React.FC = () => {
  const { shop, subscription, logout } = useAuth();
  const { loading, refreshAll, fetchInvoiceItems } = useShopData();
  const { prefs } = usePrinter();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<ShopNavTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [receiptPayload, setReceiptPayload] = useState<ReceiptPayload | null>(null);
  const [preselectedCustomer, setPreselectedCustomer] = useState<Customer | null>(null);
  const [preselectedInvoice, setPreselectedInvoice] = useState<Invoice | null>(null);

  if (!shop) return null;

  const daysLeft = daysUntilExpiry(subscription);

  const navigateTo = (tab: ShopNavTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  const handleInvoiceCreated = (invoice: Invoice, items: InvoiceItem[]) => {
    setReceiptPayload({ type: 'invoice', invoice, items, isReprint: false });
  };

  const handleReprintInvoice = async (invoice: Invoice) => {
    try {
      const items = await fetchInvoiceItems(invoice.id);
      setReceiptPayload({ type: 'invoice', invoice, items, isReprint: true });
    } catch {
      showToast('Could not load invoice line items.', 'error');
    }
  };

  const handleQuickExportImage = async (invoice: Invoice, format: 'png' | 'jpg') => {
    try {
      const items = await fetchInvoiceItems(invoice.id);
      const res = await downloadInvoiceImage(
        shop,
        { type: 'invoice', invoice, items, isReprint: false },
        prefs.paperSize || shop.paperSize || '80mm',
        format,
      );
      showToast(`Saved ${res.filename}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Image export failed.', 'error');
    }
  };

  const handleQuickDownloadPdf = async (invoice: Invoice) => {
    try {
      const items = await fetchInvoiceItems(invoice.id);
      const res = await downloadInvoicePdf(
        shop,
        { type: 'invoice', invoice, items, isReprint: false },
        prefs.paperSize || shop.paperSize || '80mm',
      );
      showToast(`Downloaded ${res.filename}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'PDF export failed.', 'error');
    }
  };

  const handleQuickShareWhatsApp = async (invoice: Invoice) => {
    try {
      const items = await fetchInvoiceItems(invoice.id);
      const mode = await shareInvoiceOnWhatsApp(
        shop,
        { type: 'invoice', invoice, items, isReprint: false },
        prefs.paperSize || shop.paperSize || '80mm',
      );
      showToast(
        mode === 'native_share'
          ? 'Invoice image ready to share on WhatsApp.'
          : 'Invoice PNG downloaded & WhatsApp opened.',
      );
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      showToast(err instanceof Error ? err.message : 'Could not share invoice.', 'error');
    }
  };

  const handlePrintPayment = (payment: PaymentRecord) => {
    setReceiptPayload({ type: 'payment', payment });
  };

  const handleCollectForCustomer = (customer: Customer) => {
    setPreselectedInvoice(null);
    setPreselectedCustomer(customer);
    setActiveTab('payments');
  };

  const handleCollectForInvoice = (invoice: Invoice) => {
    setPreselectedCustomer(null);
    setPreselectedInvoice(invoice);
    setActiveTab('payments');
  };

  const activeLabel = NAV_ITEMS.find((i) => i.id === activeTab)?.label || 'Dashboard';

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Fixed Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-slate-900 text-slate-300 z-30">
        <div className="flex h-16 items-center gap-3 border-b border-slate-800 px-5">
          {shop.logoDataUrl ? (
            <img
              src={shop.logoDataUrl}
              alt={shop.shopName}
              className="h-9 w-9 rounded-lg bg-white object-contain p-0.5 shrink-0"
            />
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-700 text-white">
              <Store className="h-5 w-5" />
            </div>
          )}
          <div className="min-w-0">
            <div className="font-display text-sm font-bold text-white truncate">
              {shop.shopName}
            </div>
            <div className="text-[11px] font-mono text-slate-400 truncate">{shop.shopId}</div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors min-h-[42px] ${
                  active
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800 p-4 space-y-3 text-xs">
          <div className="rounded-lg bg-slate-800/80 p-3 space-y-0.5">
            <div className="font-semibold text-slate-200">
              {getPlanLabel(subscription?.plan)} Plan
            </div>
            <div className="text-[11px] text-slate-400">
              {subscription?.isLifetime
                ? 'Lifetime · Never expires'
                : `Exp: ${formatDate(subscription?.expiresAt)}`}
            </div>
            {daysLeft !== null && daysLeft <= 15 && (
              <div className="text-[11px] font-semibold text-amber-400">
                Renew soon ({daysLeft} days left)
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={logout}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors min-h-[40px]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>

          <div className="text-center text-[10px] text-slate-500 leading-snug pt-1">
            <div>{APP_BRAND.DEVELOPER_NAME}</div>
            <div className="font-mono">{APP_BRAND.DEVELOPER_CONTACT}</div>
          </div>
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative flex w-72 max-w-[85vw] flex-col bg-slate-900 text-slate-200 h-full z-10">
            <div className="flex h-14 items-center justify-between border-b border-slate-800 px-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-700 text-white">
                  <Store className="h-4 w-4" />
                </div>
                <span className="font-display text-sm font-bold text-white truncate">
                  {shop.shopName}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-3 text-sm font-medium min-h-[44px] ${
                      active
                        ? 'bg-teal-700 text-white'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-slate-800 p-4 space-y-3">
              <PWAInstallButton variant="dark" />
              <button
                type="button"
                onClick={logout}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 py-2.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
              <div className="text-center text-[10px] text-slate-500">
                {APP_BRAND.DEVELOPER_NAME} · {APP_BRAND.DEVELOPER_CONTACT}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-20 flex h-14 lg:h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 backdrop-blur-sm px-4 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100 min-h-[40px] min-w-[40px] flex items-center justify-center"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="font-display text-sm font-bold text-slate-900 truncate">
                {activeLabel}
              </div>
              <div className="hidden sm:block text-[11px] text-slate-500 truncate">
                {shop.shopName} · {shop.ownerName}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:block">
              <PWAInstallButton variant="compact" />
            </div>
            <button
              type="button"
              onClick={refreshAll}
              className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 min-h-[40px] min-w-[40px]"
              aria-label="Refresh data"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </header>

        {/* Active View Content */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-5 pb-24 lg:pb-8 max-w-[1440px] w-full mx-auto">
          {activeTab === 'dashboard' && (
            <ShopOverview
              onNavigate={navigateTo}
              onReprintInvoice={handleReprintInvoice}
            />
          )}
          {activeTab === 'pos' && (
            <POSBillingView onInvoiceCreated={handleInvoiceCreated} />
          )}
          {activeTab === 'products' && <ProductsView />}
          {activeTab === 'customers' && (
            <CustomersView
              onCollectPayment={handleCollectForCustomer}
              onReprintInvoice={handleReprintInvoice}
              onPrintPayment={handlePrintPayment}
            />
          )}
          {activeTab === 'invoices' && (
            <InvoicesView
              onReprintInvoice={handleReprintInvoice}
              onCollectInvoicePayment={handleCollectForInvoice}
              onDownloadImage={handleQuickExportImage}
              onDownloadPdf={handleQuickDownloadPdf}
              onShareWhatsApp={handleQuickShareWhatsApp}
            />
          )}
          {activeTab === 'payments' && (
            <PaymentsView
              preselectedCustomer={preselectedCustomer}
              preselectedInvoice={preselectedInvoice}
              onClearPreselect={() => {
                setPreselectedCustomer(null);
                setPreselectedInvoice(null);
              }}
              onPrintPayment={handlePrintPayment}
            />
          )}
          {activeTab === 'reports' && <ReportsView />}
          {activeTab === 'printers' && <PrinterSettingsView />}
          {activeTab === 'settings' && <SettingsView />}
        </main>

        <footer className="no-print hidden lg:block border-t border-slate-200 bg-white px-8 py-3 text-center text-xs text-slate-500">
          {APP_BRAND.DEVELOPER_FOOTER_LINE} ·{' '}
          <span className="font-mono font-medium text-slate-700">
            {APP_BRAND.DEVELOPER_CONTACT}
          </span>
        </footer>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="no-print fixed bottom-0 left-0 right-0 z-30 lg:hidden border-t border-slate-200 bg-white/95 backdrop-blur-md grid grid-cols-5 h-16 pb-safe">
        {([
          { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
          { id: 'pos', label: 'POS', icon: ShoppingCart },
          { id: 'products', label: 'Stock', icon: Package },
          { id: 'customers', label: 'Udhaar', icon: Users },
          { id: 'reports', label: 'Reports', icon: BarChart3 },
        ] as const).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                active ? 'text-teal-700' : 'text-slate-500'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Thermal & A4 Receipt Export / Print Modal */}
      <ThermalReceiptModal
        shop={shop}
        payload={receiptPayload}
        onClose={() => setReceiptPayload(null)}
        onOpenPrinterSettings={() => navigateTo('printers')}
      />
    </div>
  );
};

export const ShopWorkspace: React.FC = () => (
  <ShopDataProvider>
    <PrinterProvider>
      <ShopWorkspaceInner />
    </PrinterProvider>
  </ShopDataProvider>
);
