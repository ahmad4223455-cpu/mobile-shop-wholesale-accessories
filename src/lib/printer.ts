import { APP_BRAND } from './constants';
import { formatDateTime, formatPKR } from './format';
import {
  Invoice,
  InvoiceItem,
  PaperSize,
  PaymentRecord,
  PrinterConnectionType,
  PrinterPreferences,
  Shop,
} from './types';

function padLine(left: string, right: string, width: number): string {
  const safeRight = right.slice(0, width - 2);
  const safeLeft = left.slice(0, Math.max(1, width - safeRight.length - 1));
  const gap = Math.max(1, width - safeLeft.length - safeRight.length);
  return `${safeLeft}${' '.repeat(gap)}${safeRight}`;
}

function centerLine(text: string, width: number): string {
  const clean = text.slice(0, width);
  const leftPad = Math.max(0, Math.floor((width - clean.length) / 2));
  return `${' '.repeat(leftPad)}${clean}`;
}

function divider(width: number, char = '-'): string {
  return char.repeat(width);
}

function wrapTextLines(text: string, width: number): string[] {
  if (!text) return [];
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word.slice(0, width);
    } else if (current.length + 1 + word.length <= width) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word.slice(0, width);
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function buildEscPosInvoiceText(
  shop: Shop,
  invoice: Invoice,
  items: InvoiceItem[],
  paperSize: PaperSize,
  isReprint = false,
  feedLines = 3,
): string {
  const w = paperSize === '58mm' ? 32 : 48;
  const lines: string[] = [];

  lines.push(centerLine(shop.shopName.toUpperCase(), w));
  if (shop.address) {
    for (const l of wrapTextLines(shop.address, w)) lines.push(centerLine(l, w));
  }
  lines.push(centerLine(`Tel: ${shop.mobileNumber}`, w));
  if (isReprint) lines.push(centerLine('*** REPRINT COPY ***', w));
  lines.push(divider(w, '='));

  lines.push(padLine(`Inv: ${invoice.invoiceNumber}`, invoice.invoiceDate, w));
  lines.push(`Cust: ${invoice.customerName.slice(0, w - 6)}`);
  if (invoice.customerShopName) {
    lines.push(`Shop: ${invoice.customerShopName.slice(0, w - 6)}`);
  }
  if (invoice.customerMobile) lines.push(`Mob:  ${invoice.customerMobile}`);
  lines.push(divider(w));

  lines.push(padLine('ITEM (RATE x QTY)', 'TOTAL', w));
  lines.push(divider(w));

  for (const item of items) {
    for (const l of wrapTextLines(item.productName, w)) lines.push(l);
    const detail = `  ${Math.round(item.unitPrice)} x ${item.quantity}`;
    const total = `${Math.round(item.totalPrice).toLocaleString('en-PK')}`;
    lines.push(padLine(detail, total, w));
  }

  lines.push(divider(w));
  lines.push(padLine('Subtotal:', formatPKR(invoice.subtotal), w));
  if (invoice.discountAmount > 0) {
    const discLabel =
      invoice.discountType === 'percentage'
        ? `Discount (${invoice.discountValue}%):`
        : 'Discount:';
    lines.push(padLine(discLabel, `-${formatPKR(invoice.discountAmount)}`, w));
  }
  lines.push(padLine('Net Invoice:', formatPKR(invoice.netAmount), w));
  lines.push(padLine('Prev Balance:', formatPKR(invoice.previousBalance), w));
  lines.push(divider(w, '='));
  lines.push(padLine('TOTAL PAYABLE:', formatPKR(invoice.totalPayable), w));
  lines.push(padLine(`Paid (${invoice.paymentMethod}):`, formatPKR(invoice.paidAmount), w));
  lines.push(padLine('REMAINING BAL:', formatPKR(invoice.remainingBalance), w));
  lines.push(divider(w, '='));

  if (invoice.notes) {
    for (const l of wrapTextLines(`Note: ${invoice.notes}`, w)) lines.push(l);
    lines.push(divider(w));
  }
  if (shop.invoiceFooterNote) {
    for (const l of wrapTextLines(shop.invoiceFooterNote, w)) lines.push(centerLine(l, w));
  }
  lines.push(centerLine(formatDateTime(invoice.createdAt || new Date()), w));
  lines.push('');
  // Mandatory immutable developer branding footer
  lines.push(centerLine(APP_BRAND.DEVELOPER_NAME, w));
  lines.push(centerLine(APP_BRAND.DEVELOPER_CONTACT, w));
  lines.push(centerLine(APP_BRAND.DEVELOPER_FOOTER_LINE, w));
  lines.push('\n'.repeat(Math.max(1, Math.min(8, feedLines))));

  return lines.join('\n');
}

export function buildEscPosPaymentText(
  shop: Shop,
  payment: PaymentRecord,
  paperSize: PaperSize,
  feedLines = 3,
): string {
  const w = paperSize === '58mm' ? 32 : 48;
  const lines: string[] = [];

  lines.push(centerLine(shop.shopName.toUpperCase(), w));
  if (shop.address) {
    for (const l of wrapTextLines(shop.address, w)) lines.push(centerLine(l, w));
  }
  lines.push(centerLine(`Tel: ${shop.mobileNumber}`, w));
  lines.push(centerLine('PAYMENT RECEIPT', w));
  lines.push(divider(w, '='));

  lines.push(padLine(`Rcpt: ${payment.receiptNumber}`, payment.paymentDate, w));
  lines.push(`Cust: ${payment.customerName.slice(0, w - 6)}`);
  if (payment.customerMobile) lines.push(`Mob:  ${payment.customerMobile}`);
  if (payment.invoiceNumber) lines.push(`Ref:  ${payment.invoiceNumber}`);
  lines.push(`Mode: ${payment.paymentMethod}`);
  lines.push(divider(w));
  lines.push(padLine('Previous Balance:', formatPKR(payment.previousBalance), w));
  lines.push(padLine('AMOUNT RECEIVED:', formatPKR(payment.amount), w));
  lines.push(padLine('NEW BALANCE:', formatPKR(payment.newBalance), w));
  if (payment.note) {
    lines.push(divider(w));
    for (const l of wrapTextLines(`Note: ${payment.note}`, w)) lines.push(l);
  }
  lines.push(divider(w, '='));
  lines.push(centerLine('Thank you for your payment!', w));
  lines.push('');
  // Mandatory immutable developer branding footer
  lines.push(centerLine(APP_BRAND.DEVELOPER_NAME, w));
  lines.push(centerLine(APP_BRAND.DEVELOPER_CONTACT, w));
  lines.push(centerLine(APP_BRAND.DEVELOPER_FOOTER_LINE, w));
  lines.push('\n'.repeat(Math.max(1, Math.min(8, feedLines))));

  return lines.join('\n');
}

export function buildEscPosTestPrintText(
  shop: Shop,
  paperSize: PaperSize,
  connectionLabel: string,
  feedLines = 3,
): string {
  const w = paperSize === '58mm' ? 32 : 48;
  const lines: string[] = [];

  lines.push(centerLine(shop.shopName.toUpperCase(), w));
  lines.push(centerLine('PRINTER TEST RECEIPT', w));
  lines.push(divider(w, '='));
  lines.push(padLine('Paper Width:', paperSize, w));
  lines.push(padLine('Connection:', connectionLabel.slice(0, w - 12), w));
  lines.push(padLine('Status:', 'VERIFIED OK', w));
  lines.push(padLine('Date:', formatDateTime(new Date()), w));
  lines.push(divider(w));
  lines.push(centerLine('1234567890 ABCDEFGHIJ', w));
  lines.push(centerLine('Urdu/PKR Ready: Rs. 1,250', w));
  lines.push(divider(w, '='));
  lines.push(centerLine(APP_BRAND.DEVELOPER_NAME, w));
  lines.push(centerLine(APP_BRAND.DEVELOPER_CONTACT, w));
  lines.push(centerLine(APP_BRAND.DEVELOPER_FOOTER_LINE, w));
  lines.push('\n'.repeat(Math.max(1, Math.min(8, feedLines))));

  return lines.join('\n');
}

export function encodeEscPosBytes(text: string, autoCut = true): Uint8Array {
  const encoder = new TextEncoder();
  const init = new Uint8Array([0x1b, 0x40]); // ESC @ initialize
  const body = encoder.encode(text);
  const cut = autoCut ? new Uint8Array([0x1d, 0x56, 0x41, 0x03]) : new Uint8Array([]);
  const out = new Uint8Array(init.length + body.length + cut.length);
  out.set(init, 0);
  out.set(body, init.length);
  out.set(cut, init.length + body.length);
  return out;
}

// =========================================================================
// BROWSER & DEVICE CAPABILITY DETECTION
// =========================================================================
export function isWebBluetoothSupported(): boolean {
  return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
}

export function isWebUsbSupported(): boolean {
  return typeof navigator !== 'undefined' && 'usb' in navigator;
}

export function isWebSerialSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serial' in navigator;
}

export function isAndroidDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /android/i.test(navigator.userAgent || '');
}

interface AndroidNativeBridge {
  printEscPos?: (base64Data: string, printerType?: string) => boolean | void;
  getPrinterName?: () => string;
  isConnected?: () => boolean;
  disconnect?: () => void;
}

function getAndroidNativeBridge(): AndroidNativeBridge | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as { AndroidPrinter?: AndroidNativeBridge };
  return win.AndroidPrinter || null;
}

export function isAndroidNativeBridgeAvailable(): boolean {
  const bridge = getAndroidNativeBridge();
  return !!(bridge && typeof bridge.printEscPos === 'function');
}

export function getConnectionSupportInfo(type: PrinterConnectionType): {
  supported: boolean;
  label: string;
  hint: string;
} {
  switch (type) {
    case 'browser':
      return {
        supported: typeof window !== 'undefined' && typeof window.print === 'function',
        label: 'Browser / System Print',
        hint: 'Works with laptops, Wi-Fi/Mopria/AirPrint printers, USB desktop printers, and Android print services (A4, 80mm, 58mm).',
      };
    case 'bluetooth':
      return {
        supported: isWebBluetoothSupported(),
        label: 'Bluetooth Thermal (Web Bluetooth)',
        hint: isWebBluetoothSupported()
          ? 'Direct BLE thermal printing (Chrome/Edge desktop & Android). Pair printer first.'
          : 'Not supported in this browser. Use Chrome/Edge or Android RawBT / Browser Print.',
      };
    case 'usb_webusb':
      return {
        supported: isWebUsbSupported(),
        label: 'USB Thermal (WebUSB)',
        hint: isWebUsbSupported()
          ? 'Direct USB ESC/POS printing (Chrome/Edge on laptop or Android USB OTG).'
          : 'Not supported in this browser. Use Chrome/Edge desktop/Android or Browser Print.',
      };
    case 'usb_serial':
      return {
        supported: isWebSerialSupported(),
        label: 'USB Serial / COM Thermal',
        hint: isWebSerialSupported()
          ? 'Direct USB-to-Serial thermal printer connection (Chrome/Edge desktop).'
          : 'Not supported in this browser. Use Chrome/Edge desktop or Browser Print.',
      };
    case 'wifi_network':
      return {
        supported: true,
        label: 'Wi-Fi / Network Print Bridge',
        hint: 'Connects to a local HTTP ESC/POS print server on your Wi-Fi network (browsers block raw TCP port 9100 directly). For direct driverless Wi-Fi printing, use Browser Print.',
      };
    case 'android_native':
      return {
        supported: isAndroidNativeBridgeAvailable() || isAndroidDevice(),
        label: 'Android APK / RawBT Printing',
        hint: isAndroidNativeBridgeAvailable()
          ? 'Native Android APK printer bridge detected (Bluetooth SPP, USB OTG & Wi-Fi TCP:9100).'
          : isAndroidDevice()
            ? 'Sends ESC/POS bytes via RawBT Print Service intent (supports Bluetooth, USB OTG & Wi-Fi printers on Android).'
            : 'Available inside the Android APK build or on Android devices with RawBT installed.',
      };
  }
}

// =========================================================================
// ACTIVE HARDWARE SESSION TYPES & REAL CONNECTION MANAGERS
// =========================================================================
interface BluetoothCharacteristicLike {
  properties: { write?: boolean; writeWithoutResponse?: boolean };
  writeValue?: (data: BufferSource) => Promise<void>;
  writeValueWithoutResponse?: (data: BufferSource) => Promise<void>;
}

interface BluetoothDeviceLike {
  name?: string;
  gatt?: {
    connected?: boolean;
    connect: () => Promise<{
      getPrimaryServices: () => Promise<Array<{
        getCharacteristics: () => Promise<BluetoothCharacteristicLike[]>;
      }>>;
    }>;
    disconnect?: () => void;
  };
  addEventListener?: (event: string, listener: () => void) => void;
  removeEventListener?: (event: string, listener: () => void) => void;
}

interface UsbEndpointLike {
  direction: 'in' | 'out';
  type: 'bulk' | 'interrupt' | 'isochronous';
  endpointNumber: number;
}

interface UsbDeviceLike {
  productName?: string;
  manufacturerName?: string;
  opened: boolean;
  configuration?: {
    configurationValue: number;
    interfaces: Array<{
      interfaceNumber: number;
      alternate: { endpoints: UsbEndpointLike[] };
      alternates: Array<{ alternateSetting: number; endpoints: UsbEndpointLike[] }>;
    }>;
  } | null;
  configurations: Array<{ configurationValue: number }>;
  open: () => Promise<void>;
  close: () => Promise<void>;
  selectConfiguration: (configurationValue: number) => Promise<void>;
  claimInterface: (interfaceNumber: number) => Promise<void>;
  releaseInterface: (interfaceNumber: number) => Promise<void>;
  transferOut: (endpointNumber: number, data: BufferSource) => Promise<{ status: string }>;
}

interface SerialPortLike {
  open: (opts: { baudRate: number }) => Promise<void>;
  close: () => Promise<void>;
  writable?: WritableStream<Uint8Array> | null;
  getInfo?: () => { usbVendorId?: number; usbProductId?: number };
}

export interface BluetoothSession {
  device: BluetoothDeviceLike;
  characteristic: BluetoothCharacteristicLike;
  name: string;
}

export interface UsbSession {
  device: UsbDeviceLike;
  interfaceNumber: number;
  endpointNumber: number;
  name: string;
}

export interface SerialSession {
  port: SerialPortLike;
  baudRate: number;
  name: string;
}

const BT_PRINTER_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
];

export async function connectBluetoothPrinter(
  onDisconnected?: () => void,
): Promise<BluetoothSession> {
  if (!isWebBluetoothSupported()) {
    throw new Error('Web Bluetooth is not supported in this browser. Use Chrome/Edge or Browser Print.');
  }
  const nav = navigator as unknown as {
    bluetooth: {
      requestDevice: (opts: unknown) => Promise<BluetoothDeviceLike>;
    };
  };
  const device = await nav.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: BT_PRINTER_SERVICES,
  });

  if (onDisconnected && device.addEventListener) {
    device.addEventListener('gattserverdisconnected', onDisconnected);
  }

  const server = await device.gatt?.connect();
  if (!server || !device.gatt?.connected) {
    throw new Error('Could not establish Bluetooth GATT connection to the printer.');
  }

  const services = await server.getPrimaryServices();
  let writable: BluetoothCharacteristicLike | null = null;
  for (const svc of services) {
    try {
      const chars = await svc.getCharacteristics();
      for (const ch of chars) {
        if (ch.properties.write || ch.properties.writeWithoutResponse) {
          writable = ch;
          break;
        }
      }
      if (writable) break;
    } catch {
      // Skip inaccessible service
    }
  }
  if (!writable) {
    device.gatt?.disconnect?.();
    throw new Error('No writable thermal print channel found on the selected Bluetooth device.');
  }

  return {
    device,
    characteristic: writable,
    name: device.name?.trim() || 'Bluetooth Thermal Printer',
  };
}

export async function writeBluetoothSession(
  session: BluetoothSession,
  bytes: Uint8Array,
): Promise<void> {
  if (!session.device.gatt?.connected) {
    throw new Error('Bluetooth printer is disconnected. Please reconnect in Printer Settings.');
  }
  const chunkSize = 180;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.slice(i, i + chunkSize);
    if (
      session.characteristic.properties.writeWithoutResponse &&
      session.characteristic.writeValueWithoutResponse
    ) {
      await session.characteristic.writeValueWithoutResponse(slice);
    } else if (session.characteristic.writeValue) {
      await session.characteristic.writeValue(slice);
    } else {
      throw new Error('Bluetooth characteristic is no longer writable.');
    }
  }
}

export function disconnectBluetoothSession(session: BluetoothSession | null): void {
  if (!session) return;
  try {
    session.device.gatt?.disconnect?.();
  } catch {
    // Ignore close errors
  }
}

export async function connectWebUsbPrinter(): Promise<UsbSession> {
  if (!isWebUsbSupported()) {
    throw new Error('WebUSB is not supported in this browser. Use Chrome/Edge desktop/Android or Browser Print.');
  }
  const nav = navigator as unknown as {
    usb: {
      requestDevice: (opts: { filters: unknown[] }) => Promise<UsbDeviceLike>;
    };
  };
  const device = await nav.usb.requestDevice({ filters: [] });
  await device.open();
  if (!device.configuration && device.configurations.length > 0) {
    await device.selectConfiguration(device.configurations[0].configurationValue);
  }
  if (!device.configuration) {
    await device.close();
    throw new Error('Selected USB device has no usable printer configuration.');
  }

  let matchedIface: number | null = null;
  let matchedEndpoint: number | null = null;
  for (const iface of device.configuration.interfaces) {
    const ep = iface.alternate.endpoints.find(
      (e) => e.direction === 'out' && e.type === 'bulk',
    );
    if (ep) {
      matchedIface = iface.interfaceNumber;
      matchedEndpoint = ep.endpointNumber;
      break;
    }
  }
  if (matchedIface === null || matchedEndpoint === null) {
    await device.close();
    throw new Error('No bulk-OUT USB printing endpoint found on this device.');
  }

  await device.claimInterface(matchedIface);
  const label = [device.manufacturerName, device.productName].filter(Boolean).join(' ').trim();
  return {
    device,
    interfaceNumber: matchedIface,
    endpointNumber: matchedEndpoint,
    name: label || 'USB Thermal Printer',
  };
}

export async function writeWebUsbSession(
  session: UsbSession,
  bytes: Uint8Array,
): Promise<void> {
  if (!session.device.opened) {
    throw new Error('USB printer is disconnected. Please reconnect in Printer Settings.');
  }
  const res = await session.device.transferOut(session.endpointNumber, bytes as unknown as BufferSource);
  if (res.status && res.status !== 'ok') {
    throw new Error(`USB printer transfer failed (${res.status}).`);
  }
}

export async function disconnectWebUsbSession(session: UsbSession | null): Promise<void> {
  if (!session) return;
  try {
    await session.device.releaseInterface(session.interfaceNumber);
  } catch {
    // ignore
  }
  try {
    await session.device.close();
  } catch {
    // ignore
  }
}

export async function connectSerialPrinter(baudRate = 9600): Promise<SerialSession> {
  if (!isWebSerialSupported()) {
    throw new Error('Web Serial is not supported in this browser. Use Chrome/Edge desktop or Browser Print.');
  }
  const nav = navigator as unknown as {
    serial: {
      requestPort: () => Promise<SerialPortLike>;
    };
  };
  const port = await nav.serial.requestPort();
  await port.open({ baudRate });
  if (!port.writable) {
    await port.close();
    throw new Error('Selected serial port is not writable.');
  }
  const info = port.getInfo?.();
  const label = info?.usbVendorId
    ? `USB Serial Printer (${info.usbVendorId.toString(16).toUpperCase()})`
    : `USB Serial Printer (${baudRate} baud)`;
  return { port, baudRate, name: label };
}

export async function writeSerialSession(
  session: SerialSession,
  bytes: Uint8Array,
): Promise<void> {
  const writer = session.port.writable?.getWriter();
  if (!writer) {
    throw new Error('USB Serial printer stream is closed. Please reconnect.');
  }
  try {
    await writer.write(bytes);
  } finally {
    writer.releaseLock();
  }
}

export async function disconnectSerialSession(session: SerialSession | null): Promise<void> {
  if (!session) return;
  try {
    await session.port.close();
  } catch {
    // ignore
  }
}

export async function verifyNetworkBridge(url: string, token?: string): Promise<string> {
  const trimmed = url.trim();
  if (!trimmed || (!trimmed.startsWith('http://') && !trimmed.startsWith('https://'))) {
    throw new Error('Enter a valid Wi-Fi print bridge URL starting with http:// or https://');
  }
  const healthUrl = trimmed.replace(/\/+$/, '').endsWith('/print')
    ? trimmed.replace(/\/print\/?$/, '/health')
    : `${trimmed.replace(/\/+$/, '')}/health`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const headers: Record<string, string> = {};
    if (token?.trim()) headers.Authorization = `Bearer ${token.trim()}`;
    const res = await fetch(healthUrl, { method: 'GET', headers, signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Print bridge responded with HTTP ${res.status}. Verify the server is running.`);
    }
    return `Wi-Fi Bridge (${new URL(trimmed).host})`;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Connection timed out. Ensure the Wi-Fi print bridge is reachable on this network.');
    }
    throw new Error(
      err instanceof Error
        ? err.message
        : 'Could not reach the Wi-Fi print bridge URL.',
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function sendViaNetworkBridge(
  url: string,
  bytes: Uint8Array,
  paperSize: PaperSize,
  token?: string,
): Promise<void> {
  const trimmed = url.trim();
  if (!trimmed) throw new Error('Wi-Fi print bridge URL is not configured.');
  const endpoint = trimmed.replace(/\/+$/, '').endsWith('/print')
    ? trimmed.replace(/\/+$/, '')
    : `${trimmed.replace(/\/+$/, '')}/print`;

  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  const base64 = btoa(binary);

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token?.trim()) headers.Authorization = `Bearer ${token.trim()}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ dataBase64: base64, paperSize, format: 'escpos' }),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Wi-Fi print server rejected job (HTTP ${res.status}).`);
    }
  } finally {
    clearTimeout(timer);
  }
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

export function printViaAndroidNativeOrRawBt(bytes: Uint8Array): 'native' | 'rawbt' {
  const base64 = uint8ToBase64(bytes);
  const bridge = getAndroidNativeBridge();
  if (bridge && typeof bridge.printEscPos === 'function') {
    bridge.printEscPos(base64, 'auto');
    return 'native';
  }
  if (isAndroidDevice()) {
    // RawBT intent URL for Android Bluetooth, USB OTG, and Wi-Fi ESC/POS printers
    const intentUrl = `rawbt:base64,${base64}`;
    const link = document.createElement('a');
    link.href = intentUrl;
    document.body.appendChild(link);
    link.click();
    link.remove();
    return 'rawbt';
  }
  throw new Error('Android native printer bridge is only available inside the Android APK or on Android devices with RawBT.');
}

// One-shot legacy convenience wrappers (kept intact for any direct callers)
export async function printViaBluetooth(escPosText: string): Promise<void> {
  const session = await connectBluetoothPrinter();
  try {
    await writeBluetoothSession(session, encodeEscPosBytes(escPosText));
  } finally {
    disconnectBluetoothSession(session);
  }
}

export async function printViaUsbSerial(escPosText: string, baudRate = 9600): Promise<void> {
  const session = await connectSerialPrinter(baudRate);
  try {
    await writeSerialSession(session, encodeEscPosBytes(escPosText));
  } finally {
    await disconnectSerialSession(session);
  }
}

// =========================================================================
// BROWSER / SYSTEM PRINT WITH DYNAMIC @PAGE PAPER SIZE
// =========================================================================
const DYNAMIC_PAGE_STYLE_ID = 'shahzad-dynamic-print-page';

export function triggerBrowserReceiptPrint(paperSize: PaperSize = '80mm'): void {
  // Inject dynamic @page rule matching selected paper size so A4, 80mm, and 58mm print accurately
  let styleEl = document.getElementById(DYNAMIC_PAGE_STYLE_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = DYNAMIC_PAGE_STYLE_ID;
    document.head.appendChild(styleEl);
  }

  if (paperSize === 'A4') {
    styleEl.textContent = `@media print { @page { size: A4 portrait; margin: 10mm; } }`;
  } else if (paperSize === '58mm') {
    styleEl.textContent = `@media print { @page { size: 58mm auto; margin: 0; } }`;
  } else {
    styleEl.textContent = `@media print { @page { size: 80mm auto; margin: 0; } }`;
  }

  document.body.classList.add('printing-receipt');
  const cleanup = () => {
    document.body.classList.remove('printing-receipt');
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  setTimeout(() => {
    window.print();
    setTimeout(cleanup, 2000);
  }, 100);
}

// =========================================================================
// LOCAL DEVICE PRINTER PREFERENCES STORAGE
// =========================================================================
export const DEFAULT_PRINTER_PREFS: PrinterPreferences = {
  paperSize: '80mm',
  connectionType: 'browser',
  defaultPrinterName: 'Browser / System Print',
  networkBridgeUrl: '',
  networkBridgeToken: '',
  serialBaudRate: 9600,
  autoCut: true,
  feedLines: 3,
};

function getPrefsKey(shopId?: string): string {
  return `shahzad_printer_prefs_${shopId || 'default'}`;
}

export function loadPrinterPreferences(shopId?: string, fallbackPaper?: PaperSize): PrinterPreferences {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_PRINTER_PREFS, paperSize: fallbackPaper || '80mm' };
  }
  try {
    const raw = window.localStorage.getItem(getPrefsKey(shopId));
    if (!raw) {
      return { ...DEFAULT_PRINTER_PREFS, paperSize: fallbackPaper || '80mm' };
    }
    const parsed = JSON.parse(raw) as Partial<PrinterPreferences>;
    return {
      paperSize: parsed.paperSize === '58mm' || parsed.paperSize === '80mm' || parsed.paperSize === 'A4'
        ? parsed.paperSize
        : fallbackPaper || '80mm',
      connectionType: parsed.connectionType || 'browser',
      defaultPrinterName: parsed.defaultPrinterName || 'Browser / System Print',
      networkBridgeUrl: parsed.networkBridgeUrl || '',
      networkBridgeToken: parsed.networkBridgeToken || '',
      serialBaudRate: Number(parsed.serialBaudRate) || 9600,
      autoCut: parsed.autoCut !== false,
      feedLines: Math.max(1, Math.min(8, Number(parsed.feedLines) || 3)),
    };
  } catch {
    return { ...DEFAULT_PRINTER_PREFS, paperSize: fallbackPaper || '80mm' };
  }
}

export function savePrinterPreferences(prefs: PrinterPreferences, shopId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getPrefsKey(shopId), JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}
