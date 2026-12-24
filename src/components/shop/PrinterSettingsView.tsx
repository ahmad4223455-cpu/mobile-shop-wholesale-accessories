import React, { useMemo, useState } from 'react';
import {
  Bluetooth,
  CheckCircle2,
  FileDown,
  Globe,
  Monitor,
  Plug,
  Printer,
  Smartphone,
  Unplug,
  Usb,
  Wifi,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { usePrinter } from '../../contexts/PrinterContext';
import { useShopData } from '../../contexts/ShopDataContext';
import {
  downloadInvoiceImage,
  downloadInvoicePdf,
  ExportReceiptPayload,
} from '../../lib/invoiceExport';
import { getConnectionSupportInfo, triggerBrowserReceiptPrint } from '../../lib/printer';
import { PaperSize, PrinterConnectionType } from '../../lib/types';
import { createPortal } from 'react-dom';
import { ReceiptPreview } from '../ReceiptPreview';
import { useToast } from '../Toast';

const CONNECTION_OPTIONS: {
  id: PrinterConnectionType;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'browser', shortLabel: 'Browser / System', icon: Monitor },
  { id: 'bluetooth', shortLabel: 'Bluetooth Thermal', icon: Bluetooth },
  { id: 'usb_webusb', shortLabel: 'USB (WebUSB)', icon: Usb },
  { id: 'usb_serial', shortLabel: 'USB Serial / COM', icon: Plug },
  { id: 'wifi_network', shortLabel: 'Wi-Fi / LAN Bridge', icon: Wifi },
  { id: 'android_native', shortLabel: 'Android APK / RawBT', icon: Smartphone },
];

export const PrinterSettingsView: React.FC = () => {
  const { shop } = useAuth();
  const { invoices, fetchInvoiceItems } = useShopData();
  const {
    prefs,
    status,
    connectedDeviceName,
    lastError,
    updatePrefs,
    setDefaultPrinter,
    connectPrinter,
    disconnectPrinter,
    testPrint,
  } = usePrinter();
  const { showToast } = useToast();

  const [busy, setBusy] = useState<string | null>(null);
  const [bridgeUrl, setBridgeUrl] = useState(prefs.networkBridgeUrl);
  const [bridgeToken, setBridgeToken] = useState(prefs.networkBridgeToken);
  const [loadedPreviewItems, setLoadedPreviewItems] = useState<
    { invoiceId: string; payload: ExportReceiptPayload } | null
  >(null);

  // Build live sample invoice (uses shop's latest real invoice if available!)
  const samplePayload: ExportReceiptPayload = useMemo(() => {
    if (loadedPreviewItems) return loadedPreviewItems.payload;
    if (shop) {
      return {
        type: 'invoice',
        isReprint: false,
        invoice: {
          id: 'PREVIEW_001',
          tenantId: shop.shopId,
          invoiceNumber: `${shop.invoicePrefix || 'INV'}-0001`,
          customerId: 'PREVIEW_CUST',
          customerName: 'Sample Wholesale Customer',
          customerShopName: 'City Mobile Center',
          customerMobile: '03001234567',
          subtotal: 12500,
          discountType: 'fixed',
          discountValue: 500,
          discountAmount: 500,
          netAmount: 12000,
          previousBalance: 3000,
          totalPayable: 15000,
          paidAmount: 10000,
          remainingBalance: 5000,
          paymentMethod: 'Cash',
          paymentStatus: 'partial',
          totalCost: 9800,
          profit: 2200,
          itemCount: 2,
          notes: 'Preview layout before printing',
          invoiceDate: new Date().toISOString().slice(0, 10),
          createdBy: 'preview',
        },
        items: [
          {
            id: 'PREV_1',
            tenantId: shop.shopId,
            invoiceId: 'PREVIEW_001',
            productId: 'P1',
            productName: '65W Fast Charger Adapter (Original)',
            productCode: 'CHG-65W',
            purchasePrice: 900,
            unitPrice: 1200,
            quantity: 5,
            totalPrice: 6000,
          },
          {
            id: 'PREV_2',
            tenantId: shop.shopId,
            invoiceId: 'PREVIEW_001',
            productId: 'P2',
            productName: 'Type-C Braided Data Cable 1.2m',
            productCode: 'CBL-TC',
            purchasePrice: 190,
            unitPrice: 260,
            quantity: 25,
            totalPrice: 6500,
          },
        ],
      };
    }
    throw new Error('Shop not loaded');
  }, [loadedPreviewItems, shop]);

  if (!shop) return null;

  const latestInvoice = invoices[0];

  const handleLoadLatestInvoice = async () => {
    if (!latestInvoice) return;
    setBusy('preview');
    try {
      const items = await fetchInvoiceItems(latestInvoice.id);
      setLoadedPreviewItems({
        invoiceId: latestInvoice.id,
        payload: { type: 'invoice', invoice: latestInvoice, items, isReprint: false },
      });
      showToast(`Loaded ${latestInvoice.invoiceNumber} into preview.`);
    } catch {
      showToast('Could not load latest invoice items.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleSelectPaper = async (size: PaperSize) => {
    await updatePrefs({ paperSize: size }, true);
    showToast(`Default paper size set to ${size}.`);
  };

  const handleSelectConnection = async (type: PrinterConnectionType) => {
    if (type !== prefs.connectionType) {
      await disconnectPrinter();
    }
    await updatePrefs({ connectionType: type });
  };

  const handleConnect = async () => {
    setBusy('connect');
    try {
      if (prefs.connectionType === 'wifi_network') {
        await updatePrefs({
          networkBridgeUrl: bridgeUrl.trim(),
          networkBridgeToken: bridgeToken.trim(),
        });
      }
      const msg = await connectPrinter(prefs.connectionType);
      showToast(msg);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Connection failed.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleDisconnect = async () => {
    await disconnectPrinter();
    showToast('Printer disconnected.');
  };

  const handleTestPrint = async () => {
    setBusy('test');
    try {
      const msg = await testPrint(() => triggerBrowserReceiptPrint(prefs.paperSize));
      showToast(msg);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Test print failed.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleSetDefault = () => {
    const info = getConnectionSupportInfo(prefs.connectionType);
    const label = connectedDeviceName || info.label;
    setDefaultPrinter(prefs.connectionType, label);
    showToast(`Default printer saved: ${label} (${prefs.paperSize}).`);
  };

  const activeSupport = getConnectionSupportInfo(prefs.connectionType);
  const printPortalTarget =
    typeof document !== 'undefined' ? document.getElementById('thermal-print-root') : null;

  return (
    <>
      <div className="no-print space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
              Printer &amp; Export Settings
            </h2>
            <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
              Configure 58mm, 80mm thermal or A4 printers across Bluetooth, USB, Wi-Fi bridge, laptop, and Android APK.
            </p>
          </div>

          <div
            className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold w-fit ${
              status === 'connected'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : status === 'error'
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            {status === 'connected' ? (
              <>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Verified: {connectedDeviceName}
              </>
            ) : status === 'connecting' ? (
              <span>Connecting...</span>
            ) : status === 'error' ? (
              <>
                <AlertCircle className="h-4 w-4 text-red-600" />
                Connection Failed
              </>
            ) : (
              <span>
                {prefs.connectionType === 'browser'
                  ? 'System Print Ready'
                  : 'No Printer Connected'}
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* LEFT: Settings & Controls */}
          <div className="xl:col-span-6 space-y-5">
            {/* 1. Paper Size */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <h3 className="font-display text-sm font-bold text-slate-900">
                1. Default Paper Size
              </h3>
              <div className="grid grid-cols-3 gap-2.5">
                {([
                  { id: '58mm', title: '58mm Roll', sub: 'Pocket Thermal' },
                  { id: '80mm', title: '80mm Roll', sub: 'Standard POS' },
                  { id: 'A4', title: 'A4 Sheet', sub: 'Full Invoice' },
                ] as { id: PaperSize; title: string; sub: string }[]).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectPaper(p.id)}
                    className={`rounded-lg border p-3 text-left transition-colors ${
                      prefs.paperSize === p.id
                        ? 'border-teal-700 bg-teal-50 text-teal-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="font-mono text-sm font-bold">{p.title}</div>
                    <div className="text-[11px] text-slate-500">{p.sub}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Connection Type */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <h3 className="font-display text-sm font-bold text-slate-900">
                2. Printer Connection Type
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {CONNECTION_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const support = getConnectionSupportInfo(opt.id);
                  const active = prefs.connectionType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectConnection(opt.id)}
                      className={`flex items-start gap-2.5 rounded-lg border p-3 text-left transition-colors ${
                        active
                          ? 'border-teal-700 bg-teal-50/70'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 mt-0.5 ${
                          active ? 'text-teal-700' : 'text-slate-500'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900">{opt.shortLabel}</div>
                        <div
                          className={`text-[10px] font-medium ${
                            support.supported ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {support.supported ? 'Supported' : 'Use Browser / APK'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 leading-relaxed">
                <strong className="text-slate-900">{activeSupport.label}:</strong>{' '}
                {activeSupport.hint}
              </div>

              {/* Connection-specific fields */}
              {prefs.connectionType === 'usb_serial' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Serial Baud Rate
                  </label>
                  <select
                    value={prefs.serialBaudRate}
                    onChange={(e) => updatePrefs({ serialBaudRate: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                  >
                    {[9600, 19200, 38400, 57600, 115200].map((rate) => (
                      <option key={rate} value={rate}>
                        {rate} baud
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {prefs.connectionType === 'wifi_network' && (
                <div className="space-y-3 rounded-lg border border-slate-200 p-3.5 bg-slate-50/50">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Local Wi-Fi Print Bridge URL
                    </label>
                    <input
                      type="url"
                      value={bridgeUrl}
                      onChange={(e) => setBridgeUrl(e.target.value)}
                      placeholder="http://192.168.1.50:8080"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Optional Bridge Token (Bearer)
                    </label>
                    <input
                      type="password"
                      value={bridgeToken}
                      onChange={(e) => setBridgeToken(e.target.value)}
                      placeholder="Leave empty if local LAN server has no token"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Browsers check <code>GET /health</code> before reporting Connected, and send ESC/POS jobs to <code>POST /print</code>. For direct Wi-Fi printers without a bridge server, select <strong>Browser / System Print</strong>.
                  </p>
                </div>
              )}

              {prefs.connectionType !== 'browser' && prefs.paperSize !== 'A4' && (
                <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700">
                    <input
                      type="checkbox"
                      checked={prefs.autoCut}
                      onChange={(e) => updatePrefs({ autoCut: e.target.checked })}
                      className="h-4 w-4 rounded border-slate-300 text-teal-700"
                    />
                    Auto-cut paper after receipt
                  </label>
                  <label className="inline-flex items-center gap-2 text-slate-700">
                    Feed lines:
                    <input
                      type="number"
                      min={1}
                      max={8}
                      value={prefs.feedLines}
                      onChange={(e) =>
                        updatePrefs({ feedLines: Math.max(1, Math.min(8, Number(e.target.value) || 3)) })
                      }
                      className="w-16 rounded border border-slate-300 px-2 py-1 font-mono text-xs"
                    />
                  </label>
                </div>
              )}

              {lastError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800"
                >
                  {lastError}
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex flex-wrap gap-2 pt-1">
                {prefs.connectionType !== 'browser' && (
                  <>
                    <button
                      type="button"
                      disabled={busy === 'connect' || !activeSupport.supported}
                      onClick={handleConnect}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-45 min-h-[42px]"
                    >
                      <Globe className="h-3.5 w-3.5" />
                      {busy === 'connect' ? 'Verifying...' : 'Connect Printer'}
                    </button>
                    <button
                      type="button"
                      disabled={status !== 'connected'}
                      onClick={handleDisconnect}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45 min-h-[42px]"
                    >
                      <Unplug className="h-3.5 w-3.5" />
                      Disconnect
                    </button>
                  </>
                )}
                <button
                  type="button"
                  disabled={busy === 'test'}
                  onClick={handleTestPrint}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-teal-800 min-h-[42px] disabled:opacity-50"
                >
                  <Printer className="h-3.5 w-3.5" />
                  {busy === 'test' ? 'Sending...' : 'Test Print'}
                </button>
                <button
                  type="button"
                  onClick={handleSetDefault}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-teal-700 bg-teal-50 px-4 py-2.5 text-xs font-bold text-teal-900 hover:bg-teal-100 min-h-[42px]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Set Default Printer
                </button>
              </div>

              <div className="text-[11px] text-slate-500 pt-1">
                Saved Default:{' '}
                <strong className="text-slate-800">{prefs.defaultPrinterName}</strong> · Paper:{' '}
                <strong className="font-mono text-slate-800">{prefs.paperSize}</strong>
              </div>
            </div>

            {/* Android APK Guide Summary */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2 text-xs text-slate-600 leading-relaxed">
              <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900">
                <Smartphone className="h-4 w-4 text-teal-700" />
                Android APK Printing (Bluetooth, USB OTG &amp; Wi-Fi)
              </div>
              <p>
                On Android phones, <strong>RawBT Print Service</strong> integrates directly with the{' '}
                <em>Android APK / RawBT</em> mode above to print receipts over classic Bluetooth SPP, USB OTG cables, and Wi-Fi TCP port 9100 printers.
              </p>
              <p>
                For a custom standalone APK build, see <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px] text-slate-800">ANDROID_APK_GUIDE.md</code> for the native <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px] text-slate-800">window.AndroidPrinter</code> JavaScript bridge interface.
              </p>
            </div>
          </div>

          {/* RIGHT: Live Invoice Preview */}
          <div className="xl:col-span-6 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Live Invoice Preview ({prefs.paperSize})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Verify shop logo, layout &amp; developer footer before printing.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {latestInvoice && (
                  <button
                    type="button"
                    disabled={busy === 'preview'}
                    onClick={handleLoadLatestInvoice}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Use Latest Bill
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => downloadInvoiceImage(shop, samplePayload, prefs.paperSize, 'png')}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Test PNG
                </button>
                <button
                  type="button"
                  onClick={() => downloadInvoicePdf(shop, samplePayload, prefs.paperSize)}
                  className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800"
                >
                  <FileDown className="h-3 w-3" />
                  Test PDF
                </button>
              </div>
            </div>
            <div className="max-h-[680px] overflow-auto bg-slate-100 p-4">
              <div
                className={`mx-auto ${
                  prefs.paperSize === 'A4' ? 'w-full' : 'w-fit'
                } rounded border border-slate-300 shadow-sm bg-white overflow-hidden`}
              >
                <ReceiptPreview shop={shop} payload={samplePayload} paperSize={prefs.paperSize} />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Print portal for browser Test Print */}
      {printPortalTarget &&
        createPortal(
          <ReceiptPreview shop={shop} payload={samplePayload} paperSize={prefs.paperSize} />,
          printPortalTarget,
        )}
    </>
  );
};
