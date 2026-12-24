import { Timestamp } from 'firebase/firestore';

export type UserRole = 'super_admin' | 'shop_owner';
export type ShopStatus = 'active' | 'inactive' | 'blocked';
export type SubscriptionPlanId = 'six_months' | 'one_year' | 'lifetime';
export type SubscriptionStatus = 'active' | 'expired' | 'suspended';
export type PaymentMethod = 'Cash' | 'Bank Transfer' | 'JazzCash' | 'Easypaisa' | 'Other';
export type DiscountType = 'none' | 'percentage' | 'fixed';
export type InvoicePaymentStatus = 'paid' | 'partial' | 'unpaid';
export type PaperSize = '58mm' | '80mm' | 'A4';
export type StockTxType = 'initial' | 'in' | 'out' | 'sale' | 'adjustment';

export type PrinterConnectionType =
  | 'browser'
  | 'bluetooth'
  | 'usb_webusb'
  | 'usb_serial'
  | 'wifi_network'
  | 'android_native';

export type PrinterConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface PrinterPreferences {
  paperSize: PaperSize;
  connectionType: PrinterConnectionType;
  defaultPrinterName: string;
  networkBridgeUrl: string;
  networkBridgeToken: string;
  serialBaudRate: number;
  autoCut: boolean;
  feedLines: number;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  shopId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Shop {
  shopId: string;
  tenantId: string;
  shopName: string;
  ownerName: string;
  mobileNumber: string;
  shopGmail: string;
  address: string;
  loginEmail: string;
  logoDataUrl: string;
  status: ShopStatus;
  paperSize: PaperSize;
  invoicePrefix: string;
  invoiceFooterNote: string;
  allowNegativeStock: boolean;
  registeredAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
  createdBy: string;
}

export interface Subscription {
  shopId: string;
  tenantId: string;
  plan: SubscriptionPlanId;
  status: SubscriptionStatus;
  isLifetime: boolean;
  startedAt?: Timestamp | null;
  expiresAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
  updatedBy: string;
}

export interface SubscriptionLog {
  id: string;
  shopId: string;
  action: string;
  plan: SubscriptionPlanId;
  note: string;
  createdBy: string;
  createdAt?: Timestamp | null;
}

export interface Product {
  id: string;
  tenantId: string;
  shopId?: string;
  name: string;
  code: string;
  category: string;
  purchasePrice: number;
  wholesalePrice: number;
  retailPrice: number;
  quantity: number;
  lowStockAlert: number;
  description: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Customer {
  id: string;
  tenantId: string;
  customerName: string;
  shopName: string;
  mobileNumber: string;
  address: string;
  openingBalance: number;
  totalPurchases: number;
  totalPayments: number;
  currentBalance: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Invoice {
  id: string;
  tenantId: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  customerShopName: string;
  customerMobile: string;
  subtotal: number;
  discountType: DiscountType;
  discountValue: number;
  discountAmount: number;
  netAmount: number;
  previousBalance: number;
  totalPayable: number;
  paidAmount: number;
  remainingBalance: number;
  paymentMethod: PaymentMethod;
  paymentStatus: InvoicePaymentStatus;
  totalCost: number;
  profit: number;
  itemCount: number;
  notes: string;
  invoiceDate: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
  createdBy: string;
}

export interface InvoiceItem {
  id: string;
  tenantId: string;
  invoiceId: string;
  productId: string;
  productName: string;
  productCode: string;
  purchasePrice: number;
  unitPrice: number;
  quantity: number;
  totalPrice: number;
  createdAt?: Timestamp | null;
}

export interface PaymentRecord {
  id: string;
  tenantId: string;
  receiptNumber: string;
  customerId: string;
  customerName: string;
  customerMobile: string;
  invoiceId: string;
  invoiceNumber: string;
  amount: number;
  previousBalance: number;
  newBalance: number;
  paymentMethod: PaymentMethod;
  note: string;
  paymentDate: string;
  createdAt?: Timestamp | null;
  createdBy: string;
}

export interface StockTransaction {
  id: string;
  tenantId: string;
  productId: string;
  productName: string;
  productCode: string;
  type: StockTxType;
  quantityChange: number;
  previousQuantity: number;
  newQuantity: number;
  unitCost: number;
  referenceId: string;
  note: string;
  createdAt?: Timestamp | null;
  createdBy: string;
}

export interface CartItem {
  productId: string;
  productName: string;
  productCode: string;
  purchasePrice: number;
  unitPrice: number;
  quantity: number;
  availableStock: number;
}
