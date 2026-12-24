import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { useAuth } from './AuthContext';
import { db } from '../lib/firebase';
import {
  BluetoothSession,
  buildEscPosTestPrintText,
  connectBluetoothPrinter,
  connectSerialPrinter,
  connectWebUsbPrinter,
  disconnectBluetoothSession,
  disconnectSerialSession,
  disconnectWebUsbSession,
  encodeEscPosBytes,
  isAndroidDevice,
  isAndroidNativeBridgeAvailable,
  loadPrinterPreferences,
  printViaAndroidNativeOrRawBt,
  savePrinterPreferences,
  sendViaNetworkBridge,
  SerialSession,
  triggerBrowserReceiptPrint,
  UsbSession,
  verifyNetworkBridge,
  writeBluetoothSession,
  writeSerialSession,
  writeWebUsbSession,
} from '../lib/printer';
import {
  PaperSize,
  PrinterConnectionStatus,
  PrinterConnectionType,
  PrinterPreferences,
} from '../lib/types';

interface PrinterContextValue {
  prefs: PrinterPreferences;
  status: PrinterConnectionStatus;
  connectedDeviceName: string;
  lastError: string | null;
  updatePrefs: (patch: Partial<PrinterPreferences>, syncPaperToShop?: boolean) => Promise<void>;
  setDefaultPrinter: (connectionType: PrinterConnectionType, label: string) => void;
  connectPrinter: (overrideType?: PrinterConnectionType) => Promise<string>;
  disconnectPrinter: () => Promise<void>;
  printRawEscPos: (escPosText: string, paperSize?: PaperSize) => Promise<string>;
  testPrint: (onBrowserTestPrint?: () => void) => Promise<string>;
}

const PrinterContext = createContext<PrinterContextValue | undefined>(undefined);

export const PrinterProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { shop, refreshShopData } = useAuth();
  const shopId = shop?.shopId;

  const [prefs, setPrefs] = useState<PrinterPreferences>(() =>
    loadPrinterPreferences(shopId, shop?.paperSize || '80mm'),
  );
  const [status, setStatus] = useState<PrinterConnectionStatus>('disconnected');
  const [connectedDeviceName, setConnectedDeviceName] = useState('');
  const [lastError, setLastError] = useState<string | null>(null);

  const btSessionRef = useRef<BluetoothSession | null>(null);
  const usbSessionRef = useRef<UsbSession | null>(null);
  const serialSessionRef = useRef<SerialSession | null>(null);
  const activeTypeRef = useRef<PrinterConnectionType | null>(null);

  // Sync local preferences when shop switches
  useEffect(() => {
    setPrefs(loadPrinterPreferences(shopId, shop?.paperSize || '80mm'));
  }, [shopId, shop?.paperSize]);

  // Listen for USB physical unplug events
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('usb' in navigator)) return;
    const usb = (navigator as unknown as {
      usb: {
        addEventListener: (ev: string, fn: (e: { device: unknown }) => void) => void;
        removeEventListener: (ev: string, fn: (e: { device: unknown }) => void) => void;
      };
    }).usb;
    const handleDisconnect = (e: { device: unknown }) => {
      if (usbSessionRef.current && e.device === usbSessionRef.current.device) {
        usbSessionRef.current = null;
        activeTypeRef.current = null;
        setStatus('disconnected');
        setConnectedDeviceName('');
        setLastError('USB thermal printer was disconnected.');
      }
    };
    usb.addEventListener('disconnect', handleDisconnect);
    return () => usb.removeEventListener('disconnect', handleDisconnect);
  }, []);

  // Cleanup open hardware handles on unmount
  useEffect(() => {
    return () => {
      disconnectBluetoothSession(btSessionRef.current);
      disconnectWebUsbSession(usbSessionRef.current);
      disconnectSerialSession(serialSessionRef.current);
    };
  }, []);

  const disconnectPrinter = useCallback(async () => {
    disconnectBluetoothSession(btSessionRef.current);
    btSessionRef.current = null;
    await disconnectWebUsbSession(usbSessionRef.current);
    usbSessionRef.current = null;
    await disconnectSerialSession(serialSessionRef.current);
    serialSessionRef.current = null;
    activeTypeRef.current = null;
    setStatus('disconnected');
    setConnectedDeviceName('');
    setLastError(null);
  }, []);

  const updatePrefs = useCallback(
    async (patch: Partial<PrinterPreferences>, syncPaperToShop = false) => {
      setPrefs((prev) => {
        const next = { ...prev, ...patch };
        savePrinterPreferences(next, shopId);
        return next;
      });
      if (syncPaperToShop && patch.paperSize && shopId) {
        try {
          await updateDoc(doc(db, 'shops', shopId), {
            paperSize: patch.paperSize,
            updatedAt: serverTimestamp(),
          });
          await refreshShopData();
        } catch {
          // Keep local preference even if offline
        }
      }
    },
    [shopId, refreshShopData],
  );

  const setDefaultPrinter = useCallback(
    (connectionType: PrinterConnectionType, label: string) => {
      setPrefs((prev) => {
        const next: PrinterPreferences = {
          ...prev,
          connectionType,
          defaultPrinterName: label,
        };
        savePrinterPreferences(next, shopId);
        return next;
      });
    },
    [shopId],
  );

  const connectPrinter = useCallback(
    async (overrideType?: PrinterConnectionType): Promise<string> => {
      const targetType = overrideType || prefs.connectionType;
      setLastError(null);

      // Browser print uses OS dialog and does not maintain a persistent hardware socket
      if (targetType === 'browser') {
        await disconnectPrinter();
        return 'Browser / System Print is always ready (uses device print dialog).';
      }

      await disconnectPrinter();
      setStatus('connecting');

      try {
        if (targetType === 'bluetooth') {
          const session = await connectBluetoothPrinter(() => {
            btSessionRef.current = null;
            activeTypeRef.current = null;
            setStatus('disconnected');
            setConnectedDeviceName('');
            setLastError('Bluetooth printer disconnected.');
          });
          btSessionRef.current = session;
          activeTypeRef.current = 'bluetooth';
          setStatus('connected');
          setConnectedDeviceName(session.name);
          return `Connected to ${session.name}`;
        }

        if (targetType === 'usb_webusb') {
          const session = await connectWebUsbPrinter();
          usbSessionRef.current = session;
          activeTypeRef.current = 'usb_webusb';
          setStatus('connected');
          setConnectedDeviceName(session.name);
          return `Connected to ${session.name}`;
        }

        if (targetType === 'usb_serial') {
          const session = await connectSerialPrinter(prefs.serialBaudRate || 9600);
          serialSessionRef.current = session;
          activeTypeRef.current = 'usb_serial';
          setStatus('connected');
          setConnectedDeviceName(session.name);
          return `Connected to ${session.name}`;
        }

        if (targetType === 'wifi_network') {
          const label = await verifyNetworkBridge(prefs.networkBridgeUrl, prefs.networkBridgeToken);
          activeTypeRef.current = 'wifi_network';
          setStatus('connected');
          setConnectedDeviceName(label);
          return `Verified connection to ${label}`;
        }

        if (targetType === 'android_native') {
          if (isAndroidNativeBridgeAvailable()) {
            const win = window as unknown as {
              AndroidPrinter?: { getPrinterName?: () => string; isConnected?: () => boolean };
            };
            const connected = win.AndroidPrinter?.isConnected?.() ?? false;
            if (!connected) {
              throw new Error('Native Android printer service is installed, but no printer is currently paired/connected.');
            }
            const name = win.AndroidPrinter?.getPrinterName?.() || 'Android Native Printer';
            activeTypeRef.current = 'android_native';
            setStatus('connected');
            setConnectedDeviceName(name);
            return `Connected to ${name}`;
          }
          if (isAndroidDevice()) {
            // RawBT launches on demand per print job; do NOT falsely claim persistent hardware connection.
            setStatus('disconnected');
            return 'Android RawBT print intent is ready. Pairing is verified by the RawBT app when printing.';
          }
          throw new Error('Android native printer bridge is only available inside the Android APK or on Android devices.');
        }

        throw new Error('Unsupported printer connection type.');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not connect to printer.';
        setStatus('error');
        setConnectedDeviceName('');
        setLastError(msg);
        throw new Error(msg);
      }
    },
    [prefs.connectionType, prefs.networkBridgeUrl, prefs.networkBridgeToken, prefs.serialBaudRate, disconnectPrinter],
  );

  const printRawEscPos = useCallback(
    async (escPosText: string, paperSize?: PaperSize): Promise<string> => {
      const size = paperSize || prefs.paperSize;
      const bytes = encodeEscPosBytes(escPosText, prefs.autoCut);
      const target = prefs.connectionType;

      if (target === 'browser') {
        triggerBrowserReceiptPrint(size);
        return 'Opened Browser / System Print dialog.';
      }

      if (target === 'bluetooth') {
        if (!btSessionRef.current || !btSessionRef.current.device.gatt?.connected) {
          const session = await connectBluetoothPrinter(() => {
            btSessionRef.current = null;
            activeTypeRef.current = null;
            setStatus('disconnected');
            setConnectedDeviceName('');
          });
          btSessionRef.current = session;
          activeTypeRef.current = 'bluetooth';
          setStatus('connected');
          setConnectedDeviceName(session.name);
        }
        await writeBluetoothSession(btSessionRef.current, bytes);
        return `Printed on ${btSessionRef.current.name}.`;
      }

      if (target === 'usb_webusb') {
        if (!usbSessionRef.current || !usbSessionRef.current.device.opened) {
          const session = await connectWebUsbPrinter();
          usbSessionRef.current = session;
          activeTypeRef.current = 'usb_webusb';
          setStatus('connected');
          setConnectedDeviceName(session.name);
        }
        await writeWebUsbSession(usbSessionRef.current, bytes);
        return `Printed on ${usbSessionRef.current.name}.`;
      }

      if (target === 'usb_serial') {
        if (!serialSessionRef.current) {
          const session = await connectSerialPrinter(prefs.serialBaudRate || 9600);
          serialSessionRef.current = session;
          activeTypeRef.current = 'usb_serial';
          setStatus('connected');
          setConnectedDeviceName(session.name);
        }
        await writeSerialSession(serialSessionRef.current, bytes);
        return `Printed on ${serialSessionRef.current.name}.`;
      }

      if (target === 'wifi_network') {
        await sendViaNetworkBridge(prefs.networkBridgeUrl, bytes, size, prefs.networkBridgeToken);
        return 'Sent job to Wi-Fi network print bridge.';
      }

      if (target === 'android_native') {
        const mode = printViaAndroidNativeOrRawBt(bytes);
        return mode === 'native'
          ? 'Sent receipt to Android APK native printer.'
          : 'Launched RawBT Print Service on Android.';
      }

      triggerBrowserReceiptPrint(size);
      return 'Opened Browser Print dialog.';
    },
    [prefs],
  );

  const testPrint = useCallback(
    async (onBrowserTestPrint?: () => void): Promise<string> => {
      if (!shop) throw new Error('Shop session not loaded.');
      if (prefs.connectionType === 'browser') {
        if (onBrowserTestPrint) onBrowserTestPrint();
        else triggerBrowserReceiptPrint(prefs.paperSize);
        return 'Opened test print preview.';
      }
      const label = connectedDeviceName || prefs.defaultPrinterName || prefs.connectionType;
      const text = buildEscPosTestPrintText(shop, prefs.paperSize, label, prefs.feedLines);
      return printRawEscPos(text, prefs.paperSize);
    },
    [shop, prefs, connectedDeviceName, printRawEscPos],
  );

  return (
    <PrinterContext.Provider
      value={{
        prefs,
        status,
        connectedDeviceName,
        lastError,
        updatePrefs,
        setDefaultPrinter,
        connectPrinter,
        disconnectPrinter,
        printRawEscPos,
        testPrint,
      }}
    >
      {children}
    </PrinterContext.Provider>
  );
};

export function usePrinter() {
  const ctx = useContext(PrinterContext);
  if (!ctx) throw new Error('usePrinter must be used within PrinterProvider');
  return ctx;
}
