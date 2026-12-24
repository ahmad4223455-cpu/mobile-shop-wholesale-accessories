import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Download,
  FileDown,
  Image as ImageIcon,
  Printer,
  RotateCcw,
  Save,
  Settings2,
  Share2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { usePrinter } from '../contexts/PrinterContext';
import {
  archiveInvoiceFileToStorage,
  downloadInvoiceImage,
  downloadInvoicePdf,
  ExportReceiptPayload,
  generateInvoiceImageBlob,
  generateInvoicePdfBlob,
  shareInvoiceOnWhatsApp,
} from '../lib/invoiceExport';
import {
  buildEscPosInvoiceText,
  buildEscPosPaymentText,
  triggerBrowserReceiptPrint,
} from '../lib/printer';
import { PaperSize, Shop } from '../lib/types';
import { ReceiptPreview } from './ReceiptPreview';
import { useToast } from './Toast';

export type ReceiptPayload = ExportReceiptPayload;

interface ThermalReceiptModalProps {
  shop: Shop;
  payload: ReceiptPayload | null;
  onClose: () => void;
  onOpenPrinterSettings?: () => void;
}

export const ThermalReceiptModal: React.FC<ThermalReceiptModalProps> = ({
  shop,
  payload,
  onClose,
  onOpenPrinterSettings,
}) => {
  const { showToast } = useToast();
  const { prefs, status: printerStatus, connectedDeviceName, printRawEscPos } = usePrinter();

  const [paperSize, setPaperSize] = useState<PaperSize>(prefs.paperSize || shop.paperSize || '80mm');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [forceReprintMode, setForceReprintMode] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    setPaperSize(prefs.paperSize || shop.paperSize || '80mm');
    setForceReprintMode(false);
    setSavedNotice(null);
  }, [payload, prefs.paperSize, shop.paperSize]);

  if (!payload) return null;

  const isReprint = payload.type === 'invoice' ? !!(payload.isReprint || forceReprintMode) : false;

  const effectivePayload: ReceiptPayload =
    payload.type === 'invoice'
      ? { ...payload, isReprint }
      : payload;

  const docNumber =
    payload.type === 'invoice' ? payload.invoice.invoiceNumber : payload.payment.receiptNumber;

  const executePrint = async (asReprint: boolean) => {
    const printLabel = asReprint ? 'reprint' : 'print';
    setBusyAction(printLabel);
    setForceReprintMode(asReprint);

    try {
      // Allow React portal to update *** REPRINT COPY *** watermark before browser printing
      if (prefs.connectionType === 'browser' || paperSize === 'A4') {
        await new Promise((r) => setTimeout(r, 90));
        triggerBrowserReceiptPrint(paperSize);
        showToast(
          asReprint
            ? `Reprinting ${docNumber} (${paperSize}) — no duplicate saved.`
            : `Printing ${docNumber} (${paperSize}).`,
        );
        return;
      }

      const escText =
        payload.type === 'invoice'
          ? buildEscPosInvoiceText(
              shop,
              payload.invoice,
              payload.items,
              paperSize,
              asReprint,
              prefs.feedLines,
            )
          : buildEscPosPaymentText(shop, payload.payment, paperSize, prefs.feedLines);

      const msg = await printRawEscPos(escText, paperSize);
      showToast(asReprint ? `Reprint sent: ${msg}` : msg);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Printing failed.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveInvoiceArchive = async () => {
    setBusyAction('save');
    setSavedNotice(null);
    try {
      if (payload.type === 'invoice') {
        // Primary record is already saved atomically in Firestore on creation — never duplicate it.
        // Also archive tenant-scoped PNG + PDF copies to Firebase Storage when configured.
        try {
          const [pngRes, pdfRes] = await Promise.all([
            generateInvoiceImageBlob(shop, effectivePayload, paperSize, 'png'),
            generateInvoicePdfBlob(shop, effectivePayload, paperSize),
          ]);
          await Promise.all([
            archiveInvoiceFileToStorage(
              shop.shopId,
              payload.invoice.id,
              pngRes.blob,
              pngRes.filename,
              pngRes.contentType,
            ),
            archiveInvoiceFileToStorage(
              shop.shopId,
              payload.invoice.id,
              pdfRes.blob,
              pdfRes.filename,
              pdfRes.contentType,
            ),
          ]);
          const msg = `Invoice ${docNumber} saved in Firestore & archived (PNG + PDF) to your shop's secure Storage.`;
          setSavedNotice(msg);
          showToast(msg);
        } catch {
          const msg = `Invoice ${docNumber} is already saved in Firestore (no duplicate created). To also archive PDF/PNG files to cloud Storage, enable Firebase Storage and deploy storage.rules.`;
          setSavedNotice(msg);
          showToast(`Invoice ${docNumber} verified saved in Firestore.`);
        }
      } else {
        const msg = `Payment receipt ${docNumber} is saved in Firestore.`;
        setSavedNotice(msg);
        showToast(msg);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadImage = async (format: 'png' | 'jpg') => {
    setBusyAction(format);
    try {
      const res = await downloadInvoiceImage(shop, effectivePayload, paperSize, format);
      showToast(`Saved ${res.filename}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : `Failed to export ${format.toUpperCase()}.`, 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadPdf = async () => {
    setBusyAction('pdf');
    try {
      const res = await downloadInvoicePdf(shop, effectivePayload, paperSize);
      showToast(`Downloaded ${res.filename} (${paperSize})`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'PDF export failed.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleWhatsAppShare = async () => {
    setBusyAction('whatsapp');
    try {
      const mode = await shareInvoiceOnWhatsApp(shop, effectivePayload, paperSize);
      showToast(
        mode === 'native_share'
          ? 'Invoice image ready to share on WhatsApp.'
          : 'Invoice PNG downloaded & WhatsApp opened with bill summary.',
      );
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return; // user cancelled share sheet
      }
      showToast(err instanceof Error ? err.message : 'Could not share invoice.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const printPortalTarget =
    typeof document !== 'undefined' ? document.getElementById('thermal-print-root') : null;

  const isHardwareConnected = printerStatus === 'connected' && !!connectedDeviceName;

  return (
    <>
      <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-4 backdrop-blur-sm overflow-y-auto">
        <div className="my-4 flex w-full max-w-4xl max-h-[94vh] flex-col rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xl">
          {/* Header */}
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 sm:px-5 py-3 bg-white shrink-0">
            <div className="min-w-0">
              <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 truncate">
                {payload.type === 'invoice'
                  ? isReprint
                    ? 'Invoice Reprint & Export'
                    : 'Invoice Saved — Export & Print'
                  : 'Payment Receipt — Export & Print'}
              </h3>
              <p className="text-[11px] font-mono text-slate-500 truncate">
                {docNumber}
                {payload.type === 'invoice' ? ` · ${payload.invoice.customerName}` : ` · ${payload.payment.customerName}`}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {onOpenPrinterSettings && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenPrinterSettings();
                  }}
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <Settings2 className="h-3.5 w-3.5" />
                  Printer Settings
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Paper Size & Active Printer Status Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 sm:px-5 py-2 shrink-0">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-600">Format:</span>
              <div className="flex items-center gap-1 rounded-md bg-slate-200/80 p-0.5">
                {(['58mm', '80mm', 'A4'] as PaperSize[]).map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setPaperSize(size)}
                    className={`rounded px-2.5 py-1 font-mono text-[11px] font-bold transition-colors ${
                      paperSize === size
                        ? 'bg-white text-teal-800 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-[11px]">
              {prefs.connectionType === 'browser' || paperSize === 'A4' ? (
                <span className="inline-flex items-center gap-1 text-slate-600 font-medium">
                  <Printer className="h-3.5 w-3.5 text-teal-700" />
                  Browser / System Print ({paperSize})
                </span>
              ) : isHardwareConnected ? (
                <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                  <Wifi className="h-3.5 w-3.5" />
                  {connectedDeviceName}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                  <WifiOff className="h-3.5 w-3.5" />
                  {prefs.connectionType === 'android_native'
                    ? 'Android RawBT / Native'
                    : 'Not connected (will prompt)'}
                </span>
              )}
            </div>
          </div>

          {/* Body: Live Preview + Action Panel */}
          <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 min-h-0">
            {/* Live Invoice Preview */}
            <div className="lg:col-span-7 xl:col-span-8 bg-slate-100 p-4 sm:p-5 overflow-auto border-b lg:border-b-0 lg:border-r border-slate-200">
              <div className={`mx-auto ${paperSize === 'A4' ? 'w-full' : 'w-fit'} rounded border border-slate-300 shadow-sm bg-white overflow-hidden`}>
                <ReceiptPreview shop={shop} payload={effectivePayload} paperSize={paperSize} />
              </div>
            </div>

            {/* Save / Export / Print / Share Controls */}
            <div className="lg:col-span-5 xl:col-span-4 p-4 sm:p-5 space-y-3 bg-white flex flex-col justify-between">
              <div className="space-y-2.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Invoice Actions
                </div>

                {savedNotice && (
                  <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-[11px] text-emerald-900">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 mt-0.5" />
                    <span>{savedNotice}</span>
                  </div>
                )}

                {/* 1. Save Invoice */}
                <button
                  type="button"
                  disabled={!!busyAction}
                  onClick={handleSaveInvoiceArchive}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-teal-700 bg-teal-50 px-3.5 py-2.5 text-xs font-bold text-teal-900 hover:bg-teal-100 transition-colors min-h-[42px] disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  {busyAction === 'save' ? 'Saving...' : 'Save Invoice'}
                </button>

                {/* 2 & 3. Save as JPG / PNG */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!!busyAction}
                    onClick={() => handleDownloadImage('jpg')}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 min-h-[42px] disabled:opacity-50"
                  >
                    <ImageIcon className="h-3.5 w-3.5 text-slate-600" />
                    {busyAction === 'jpg' ? 'Creating...' : 'Save as JPG Image'}
                  </button>
                  <button
                    type="button"
                    disabled={!!busyAction}
                    onClick={() => handleDownloadImage('png')}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 min-h-[42px] disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5 text-slate-600" />
                    {busyAction === 'png' ? 'Creating...' : 'Save as PNG Image'}
                  </button>
                </div>

                {/* 4. Download PDF */}
                <button
                  type="button"
                  disabled={!!busyAction}
                  onClick={handleDownloadPdf}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-slate-900 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-slate-800 transition-colors min-h-[42px] disabled:opacity-50"
                >
                  <FileDown className="h-4 w-4" />
                  {busyAction === 'pdf'
                    ? 'Generating PDF...'
                    : `Download PDF (${paperSize})`}
                </button>

                {/* 5. Print Invoice */}
                <button
                  type="button"
                  disabled={!!busyAction}
                  onClick={() => executePrint(false)}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-teal-800 transition-colors min-h-[44px] disabled:opacity-50"
                >
                  <Printer className="h-4 w-4" />
                  {busyAction === 'print' ? 'Printing...' : 'Print Invoice'}
                </button>

                {/* 6. Reprint Invoice */}
                {payload.type === 'invoice' && (
                  <button
                    type="button"
                    disabled={!!busyAction}
                    onClick={() => executePrint(true)}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors min-h-[42px] disabled:opacity-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5 text-slate-600" />
                    {busyAction === 'reprint' ? 'Reprinting...' : 'Reprint Invoice'}
                  </button>
                )}

                {/* 7. Share on WhatsApp */}
                <button
                  type="button"
                  disabled={!!busyAction}
                  onClick={handleWhatsAppShare}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 transition-colors min-h-[44px] disabled:opacity-50"
                >
                  <Share2 className="h-4 w-4" />
                  {busyAction === 'whatsapp' ? 'Preparing...' : 'Share Invoice on WhatsApp'}
                </button>
              </div>

              <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600 leading-relaxed">
                <div>
                  <strong>No Duplicates:</strong> Reprinting or exporting never creates a duplicate invoice or deducts stock again.
                </div>
                {onOpenPrinterSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenPrinterSettings();
                    }}
                    className="mt-2 inline-flex sm:hidden items-center gap-1 font-semibold text-teal-700 hover:underline"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                    Configure Bluetooth / USB / Wi-Fi Printer
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Dedicated clean print portal */}
      {printPortalTarget &&
        createPortal(
          <ReceiptPreview shop={shop} payload={effectivePayload} paperSize={paperSize} />,
          printPortalTarget,
        )}
    </>
  );
};
