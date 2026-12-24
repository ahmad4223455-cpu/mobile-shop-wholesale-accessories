import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { useAuth } from './AuthContext';
import { LIMITS } from '../lib/constants';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  generateId,
  generateInvoiceNumber,
  generateReceiptNumber,
  todayISO,
} from '../lib/format';
import {
  CartItem,
  Customer,
  DiscountType,
  Invoice,
  InvoiceItem,
  InvoicePaymentStatus,
  PaymentMethod,
  PaymentRecord,
  Product,
  StockTransaction,
  StockTxType,
} from '../lib/types';

export interface CreateInvoicePayload {
  customerId: string;
  items: CartItem[];
  discountType: DiscountType;
  discountValue: number;
  paidAmount: number;
  paymentMethod: PaymentMethod;
  notes: string;
  invoiceDate?: string;
}

export interface CollectPaymentPayload {
  customerId: string;
  amount: number;
  paymentMethod: PaymentMethod;
  invoiceId?: string;
  invoiceNumber?: string;
  note: string;
  paymentDate?: string;
}

interface ShopDataContextValue {
  products: Product[];
  customers: Customer[];
  invoices: Invoice[];
  payments: PaymentRecord[];
  stockTransactions: StockTransaction[];
  loading: boolean;
  refreshAll: () => Promise<void>;
  saveProduct: (data: Omit<Product, 'id' | 'tenantId' | 'shopId' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<void>;
  deleteProduct: (productId: string) => Promise<void>;
  adjustStockAtomic: (productId: string, delta: number, type: StockTxType, unitCost: number, note: string) => Promise<void>;
  saveCustomer: (data: { customerName: string; shopName: string; mobileNumber: string; address: string; openingBalance?: number }, existingId?: string) => Promise<Customer>;
  deleteCustomer: (customerId: string) => Promise<void>;
  createInvoiceAtomic: (payload: CreateInvoicePayload) => Promise<{ invoice: Invoice; items: InvoiceItem[]; payment?: PaymentRecord }>;
  collectPaymentAtomic: (payload: CollectPaymentPayload) => Promise<PaymentRecord>;
  fetchInvoiceItems: (invoiceId: string) => Promise<InvoiceItem[]>;
}

const ShopDataContext = createContext<ShopDataContextValue | undefined>(undefined);

export const ShopDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { shop, firebaseUser } = useAuth();
  const tenantId = shop?.shopId || '';

  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [stockTransactions, setStockTransactions] = useState<StockTransaction[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshAll = useCallback(async () => {
    if (!tenantId) return;
    setLoading(true);
    try {
      const [prodSnap, custSnap, invSnap, paySnap, stkSnap] = await Promise.all([
        getDocs(query(collection(db, 'products'), where('tenantId', '==', tenantId), orderBy('name'), limit(500))),
        getDocs(query(collection(db, 'customers'), where('tenantId', '==', tenantId), orderBy('customerName'), limit(500))),
        getDocs(query(collection(db, 'invoices'), where('tenantId', '==', tenantId), orderBy('createdAt', 'desc'), limit(400))),
        getDocs(query(collection(db, 'payments'), where('tenantId', '==', tenantId), orderBy('createdAt', 'desc'), limit(400))),
        getDocs(query(collection(db, 'stockTransactions'), where('tenantId', '==', tenantId), orderBy('createdAt', 'desc'), limit(300))),
      ]);

      setProducts(prodSnap.docs.map((d) => d.data() as Product));
      setCustomers(custSnap.docs.map((d) => d.data() as Customer));
      setInvoices(invSnap.docs.map((d) => d.data() as Invoice));
      setPayments(paySnap.docs.map((d) => d.data() as PaymentRecord));
      setStockTransactions(stkSnap.docs.map((d) => d.data() as StockTransaction));
    } catch (error) {
      // Fallback if composite index is still building: unordered query by tenantId
      console.warn('Ordered query fallback triggered:', error);
      try {
        const [prodSnap, custSnap, invSnap, paySnap, stkSnap] = await Promise.all([
          getDocs(query(collection(db, 'products'), where('tenantId', '==', tenantId), limit(500))),
          getDocs(query(collection(db, 'customers'), where('tenantId', '==', tenantId), limit(500))),
          getDocs(query(collection(db, 'invoices'), where('tenantId', '==', tenantId), limit(400))),
          getDocs(query(collection(db, 'payments'), where('tenantId', '==', tenantId), limit(400))),
          getDocs(query(collection(db, 'stockTransactions'), where('tenantId', '==', tenantId), limit(300))),
        ]);
        const sortByName = <T extends Record<string, unknown>>(arr: T[], key: string) =>
          arr.sort((a, b) => String(a[key] || '').localeCompare(String(b[key] || '')));
        const sortByCreatedDesc = <T extends { createdAt?: { toMillis?: () => number } | null }>(arr: T[]) =>
          arr.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));

        setProducts(sortByName(prodSnap.docs.map((d) => d.data() as Product) as unknown as Record<string, unknown>[], 'name') as unknown as Product[]);
        setCustomers(sortByName(custSnap.docs.map((d) => d.data() as Customer) as unknown as Record<string, unknown>[], 'customerName') as unknown as Customer[]);
        setInvoices(sortByCreatedDesc(invSnap.docs.map((d) => d.data() as Invoice)));
        setPayments(sortByCreatedDesc(paySnap.docs.map((d) => d.data() as PaymentRecord)));
        setStockTransactions(sortByCreatedDesc(stkSnap.docs.map((d) => d.data() as StockTransaction)));
      } catch (innerError) {
        handleFirestoreError(innerError, OperationType.LIST, `tenant:${tenantId}`);
      }
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const resolveVerifiedShopId = useCallback(async (): Promise<{ uid: string; verifiedShopId: string }> => {
    const activeUser = auth.currentUser || firebaseUser;
    if (!activeUser) {
      throw new Error('You must be signed in as a Shop Owner to manage products.');
    }
    if (!activeUser.emailVerified) {
      throw new Error('Your email address is not verified yet. Please verify your email and try again.');
    }

    const userRef = doc(db, 'users', activeUser.uid);
    let userSnap;
    try {
      userSnap = await getDoc(userRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `users/${activeUser.uid}`);
    }

    if (!userSnap.exists()) {
      throw new Error('Your user profile was not found in Firestore. Please sign out and sign in again.');
    }

    const userData = userSnap.data() as { role?: string; shopId?: string };
    if (userData.role !== 'shop_owner') {
      throw new Error('Only Shop Owner accounts can create, edit, or delete shop products.');
    }

    const assignedShopId = (userData.shopId || '').trim();
    if (!assignedShopId) {
      throw new Error('No shop account is assigned to your user profile. Please contact the Super Admin (03170670155).');
    }

    if (tenantId && assignedShopId !== tenantId) {
      throw new Error('Shop assignment mismatch detected. Please refresh the page and sign in again.');
    }

    return { uid: activeUser.uid, verifiedShopId: assignedShopId };
  }, [firebaseUser, tenantId]);

  const toFinite = (val: unknown, fallback = 0): number => {
    const num = Number(val);
    return Number.isFinite(num) ? num : fallback;
  };

  const saveProduct = async (
    data: Omit<Product, 'id' | 'tenantId' | 'shopId' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => {
    const { uid, verifiedShopId } = await resolveVerifiedShopId();

    const clean = {
      name: data.name.trim().slice(0, LIMITS.PRODUCT_NAME_MAX),
      code: data.code.trim().slice(0, LIMITS.CODE_MAX),
      category: data.category.trim().slice(0, LIMITS.CATEGORY_MAX),
      purchasePrice: Math.max(0, toFinite(data.purchasePrice)),
      wholesalePrice: Math.max(0, toFinite(data.wholesalePrice)),
      retailPrice: Math.max(0, toFinite(data.retailPrice)),
      quantity: toFinite(data.quantity),
      lowStockAlert: Math.max(0, toFinite(data.lowStockAlert)),
      description: data.description.trim().slice(0, LIMITS.DESCRIPTION_MAX),
    };

    if (!clean.name) throw new Error('Product name is required.');
    if (!shop?.allowNegativeStock && clean.quantity < 0) {
      throw new Error('Negative stock is not permitted in your business settings.');
    }

    if (existingId) {
      const productPath = `products/${existingId}`;
      try {
        await updateDoc(doc(db, 'products', existingId), {
          ...clean,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, productPath);
      }
    } else {
      const id = generateId('PRD');
      const txId = generateId('STK');
      const productRef = doc(db, 'products', id);
      const stockTxRef = doc(db, 'stockTransactions', txId);

      try {
        await runTransaction(db, async (tx) => {
          tx.set(productRef, {
            id,
            tenantId: verifiedShopId,
            shopId: verifiedShopId,
            ...clean,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          if (clean.quantity !== 0) {
            tx.set(stockTxRef, {
              id: txId,
              tenantId: verifiedShopId,
              productId: id,
              productName: clean.name,
              productCode: clean.code,
              type: 'initial',
              quantityChange: clean.quantity,
              previousQuantity: 0,
              newQuantity: clean.quantity,
              unitCost: clean.purchasePrice,
              referenceId: id,
              note: 'Initial opening stock',
              createdAt: serverTimestamp(),
              createdBy: uid,
            });
          }
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `products/${id}`);
      }
    }
    await refreshAll();
  };

  const deleteProduct = async (productId: string) => {
    await resolveVerifiedShopId();
    try {
      await deleteDoc(doc(db, 'products', productId));
      await refreshAll();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `products/${productId}`);
    }
  };

  const adjustStockAtomic = async (
    productId: string,
    delta: number,
    type: StockTxType,
    unitCost: number,
    note: string,
  ) => {
    const { uid, verifiedShopId } = await resolveVerifiedShopId();
    if (!Number.isFinite(delta) || delta === 0) throw new Error('Quantity change must be non-zero.');

    const prodRef = doc(db, 'products', productId);
    const txId = generateId('STK');

    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(prodRef);
        if (!snap.exists()) throw new Error('Product no longer exists.');
        const prod = snap.data() as Product;
        if (prod.tenantId !== verifiedShopId) {
          throw new Error('You do not have permission to modify stock for another shop.');
        }
        const prevQty = toFinite(prod.quantity);
        const newQty = prevQty + delta;

        if (!shop?.allowNegativeStock && newQty < 0) {
          throw new Error(`Insufficient stock. Current available quantity is ${prevQty}.`);
        }

        tx.update(prodRef, {
          quantity: newQty,
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'stockTransactions', txId), {
          id: txId,
          tenantId: verifiedShopId,
          productId,
          productName: prod.name,
          productCode: prod.code,
          type,
          quantityChange: delta,
          previousQuantity: prevQty,
          newQuantity: newQty,
          unitCost: Math.max(0, toFinite(unitCost, prod.purchasePrice)),
          referenceId: '',
          note: note.trim().slice(0, LIMITS.NOTE_MAX) || `Stock ${type}`,
          createdAt: serverTimestamp(),
          createdBy: uid,
        });
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `products/${productId}`);
    }

    await refreshAll();
  };

  const saveCustomer = async (
    data: {
      customerName: string;
      shopName: string;
      mobileNumber: string;
      address: string;
      openingBalance?: number;
    },
    existingId?: string,
  ): Promise<Customer> => {
    if (!tenantId) throw new Error('Shop session missing.');
    const customerName = data.customerName.trim().slice(0, LIMITS.NAME_MAX);
    const shopName = data.shopName.trim().slice(0, LIMITS.NAME_MAX);
    const mobileNumber = data.mobileNumber.trim().slice(0, LIMITS.PHONE_MAX);
    const address = data.address.trim().slice(0, LIMITS.ADDRESS_MAX);

    if (!customerName) throw new Error('Customer name is required.');
    if (mobileNumber.length < LIMITS.PHONE_MIN) throw new Error('Valid mobile number is required.');

    if (existingId) {
      await updateDoc(doc(db, 'customers', existingId), {
        customerName,
        shopName,
        mobileNumber,
        address,
        updatedAt: serverTimestamp(),
      });
      await refreshAll();
      const existing = customers.find((c) => c.id === existingId);
      return {
        ...(existing as Customer),
        customerName,
        shopName,
        mobileNumber,
        address,
      };
    }

    const id = generateId('CUS');
    const opening = Math.max(0, Number(data.openingBalance) || 0);
    const newCustomer: Customer = {
      id,
      tenantId,
      customerName,
      shopName,
      mobileNumber,
      address,
      openingBalance: opening,
      totalPurchases: 0,
      totalPayments: 0,
      currentBalance: opening,
    };
    await setDoc(doc(db, 'customers', id), {
      ...newCustomer,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await refreshAll();
    return newCustomer;
  };

  const deleteCustomer = async (customerId: string) => {
    try {
      await deleteDoc(doc(db, 'customers', customerId));
      await refreshAll();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `customers/${customerId}`);
    }
  };

  const createInvoiceAtomic = async (payload: CreateInvoicePayload) => {
    if (!tenantId || !firebaseUser || !shop) throw new Error('Shop session missing.');
    if (!payload.items.length) throw new Error('Add at least one product to the invoice.');

    const invoiceId = generateId('INV');
    const invoiceNumber = generateInvoiceNumber(shop.invoicePrefix);
    const invoiceDate = payload.invoiceDate || todayISO();

    const result = await runTransaction(db, async (tx) => {
      // 1. Read customer fresh inside transaction
      const custRef = doc(db, 'customers', payload.customerId);
      const custSnap = await tx.get(custRef);
      if (!custSnap.exists()) throw new Error('Selected customer does not exist.');
      const customer = custSnap.data() as Customer;
      if (customer.tenantId !== tenantId) throw new Error('Tenant mismatch on customer.');

      // 2. Read all products fresh inside transaction
      const productSnaps: { item: CartItem; prod: Product; ref: ReturnType<typeof doc> }[] = [];
      for (const item of payload.items) {
        const pRef = doc(db, 'products', item.productId);
        const pSnap = await tx.get(pRef);
        if (!pSnap.exists()) throw new Error(`Product "${item.productName}" not found.`);
        const prod = pSnap.data() as Product;
        if (prod.tenantId !== tenantId) throw new Error('Tenant mismatch on product.');
        if (item.quantity <= 0) throw new Error(`Quantity for "${prod.name}" must be greater than zero.`);
        if (!shop.allowNegativeStock && prod.quantity < item.quantity) {
          throw new Error(
            `Insufficient stock for "${prod.name}". Available: ${prod.quantity}, Requested: ${item.quantity}.`,
          );
        }
        productSnaps.push({ item, prod, ref: pRef });
      }

      // 3. Calculate totals & profit strictly
      let subtotal = 0;
      let totalCost = 0;
      const itemRecords: InvoiceItem[] = [];

      for (const { item, prod } of productSnaps) {
        const unitPrice = Math.max(0, Number(item.unitPrice) || 0);
        const qty = Number(item.quantity);
        const lineTotal = Math.round(unitPrice * qty * 100) / 100;
        const lineCost = Math.round(prod.purchasePrice * qty * 100) / 100;
        subtotal += lineTotal;
        totalCost += lineCost;

        itemRecords.push({
          id: generateId('ITM'),
          tenantId,
          invoiceId,
          productId: prod.id,
          productName: prod.name,
          productCode: prod.code,
          purchasePrice: prod.purchasePrice,
          unitPrice,
          quantity: qty,
          totalPrice: lineTotal,
        });
      }

      subtotal = Math.round(subtotal * 100) / 100;
      totalCost = Math.round(totalCost * 100) / 100;

      let discountAmount = 0;
      const rawDiscountVal = Math.max(0, Number(payload.discountValue) || 0);
      if (payload.discountType === 'percentage') {
        const clampedPct = Math.min(100, rawDiscountVal);
        discountAmount = Math.round(((subtotal * clampedPct) / 100) * 100) / 100;
      } else if (payload.discountType === 'fixed') {
        discountAmount = Math.min(subtotal, Math.round(rawDiscountVal * 100) / 100);
      }

      const netAmount = Math.max(0, Math.round((subtotal - discountAmount) * 100) / 100);
      const profit = Math.round((netAmount - totalCost) * 100) / 100;

      // Automatic Udhaar Balance Calculation
      const previousBalance = Math.round((Number(customer.currentBalance) || 0) * 100) / 100;
      const totalPayable = Math.round((previousBalance + netAmount) * 100) / 100;
      const paidAmount = Math.max(0, Math.round((Number(payload.paidAmount) || 0) * 100) / 100);
      const remainingBalance = Math.round((totalPayable - paidAmount) * 100) / 100;

      let paymentStatus: InvoicePaymentStatus = 'unpaid';
      if (paidAmount >= netAmount && remainingBalance <= 0) {
        paymentStatus = 'paid';
      } else if (paidAmount > 0) {
        paymentStatus = 'partial';
      }

      const invoiceData: Invoice = {
        id: invoiceId,
        tenantId,
        invoiceNumber,
        customerId: customer.id,
        customerName: customer.customerName,
        customerShopName: customer.shopName,
        customerMobile: customer.mobileNumber,
        subtotal,
        discountType: payload.discountType,
        discountValue: rawDiscountVal,
        discountAmount,
        netAmount,
        previousBalance,
        totalPayable,
        paidAmount,
        remainingBalance,
        paymentMethod: payload.paymentMethod,
        paymentStatus,
        totalCost,
        profit,
        itemCount: itemRecords.length,
        notes: payload.notes.trim().slice(0, LIMITS.NOTE_MAX),
        invoiceDate,
        createdBy: firebaseUser.uid,
      };

      // 4. Write invoice
      tx.set(doc(db, 'invoices', invoiceId), {
        ...invoiceData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // 5. Write invoice items, deduct stock, log stock transactions
      for (let i = 0; i < productSnaps.length; i++) {
        const { item, prod, ref } = productSnaps[i];
        const rec = itemRecords[i];
        const prevQty = Number(prod.quantity) || 0;
        const newQty = prevQty - Number(item.quantity);

        tx.set(doc(db, 'invoiceItems', rec.id), {
          ...rec,
          createdAt: serverTimestamp(),
        });

        tx.update(ref, {
          quantity: newQty,
          updatedAt: serverTimestamp(),
        });

        const txId = generateId('STK');
        tx.set(doc(db, 'stockTransactions', txId), {
          id: txId,
          tenantId,
          productId: prod.id,
          productName: prod.name,
          productCode: prod.code,
          type: 'sale',
          quantityChange: -Number(item.quantity),
          previousQuantity: prevQty,
          newQuantity: newQty,
          unitCost: prod.purchasePrice,
          referenceId: invoiceNumber,
          note: `Sold to ${customer.customerName} (${invoiceNumber})`,
          createdAt: serverTimestamp(),
          createdBy: firebaseUser.uid,
        });
      }

      // 6. Optional immediate payment record
      let paymentRecord: PaymentRecord | undefined;
      if (paidAmount > 0) {
        const payId = generateId('PAY');
        paymentRecord = {
          id: payId,
          tenantId,
          receiptNumber: generateReceiptNumber(),
          customerId: customer.id,
          customerName: customer.customerName,
          customerMobile: customer.mobileNumber,
          invoiceId,
          invoiceNumber,
          amount: paidAmount,
          previousBalance: totalPayable,
          newBalance: remainingBalance,
          paymentMethod: payload.paymentMethod,
          note: `Payment against invoice ${invoiceNumber}`,
          paymentDate: invoiceDate,
          createdBy: firebaseUser.uid,
        };
        tx.set(doc(db, 'payments', payId), {
          ...paymentRecord,
          createdAt: serverTimestamp(),
        });
      }

      // 7. Update customer lifetime totals & current balance
      tx.update(custRef, {
        totalPurchases: Math.round(((Number(customer.totalPurchases) || 0) + netAmount) * 100) / 100,
        totalPayments: Math.round(((Number(customer.totalPayments) || 0) + paidAmount) * 100) / 100,
        currentBalance: remainingBalance,
        updatedAt: serverTimestamp(),
      });

      return { invoice: invoiceData, items: itemRecords, payment: paymentRecord };
    });

    await refreshAll();
    return result;
  };

  const collectPaymentAtomic = async (payload: CollectPaymentPayload): Promise<PaymentRecord> => {
    if (!tenantId || !firebaseUser) throw new Error('Shop session missing.');
    const amount = Math.round((Number(payload.amount) || 0) * 100) / 100;
    if (amount <= 0) throw new Error('Payment amount must be greater than zero.');

    const paymentId = generateId('PAY');
    const receiptNumber = generateReceiptNumber();
    const paymentDate = payload.paymentDate || todayISO();

    const payment = await runTransaction(db, async (tx) => {
      const custRef = doc(db, 'customers', payload.customerId);
      const custSnap = await tx.get(custRef);
      if (!custSnap.exists()) throw new Error('Customer not found.');
      const customer = custSnap.data() as Customer;
      if (customer.tenantId !== tenantId) throw new Error('Tenant mismatch.');

      let invRef = null;
      let invData: Invoice | null = null;
      if (payload.invoiceId) {
        invRef = doc(db, 'invoices', payload.invoiceId);
        const invSnap = await tx.get(invRef);
        if (invSnap.exists()) {
          invData = invSnap.data() as Invoice;
        }
      }

      const previousBalance = Math.round((Number(customer.currentBalance) || 0) * 100) / 100;
      const newBalance = Math.round((previousBalance - amount) * 100) / 100;

      const record: PaymentRecord = {
        id: paymentId,
        tenantId,
        receiptNumber,
        customerId: customer.id,
        customerName: customer.customerName,
        customerMobile: customer.mobileNumber,
        invoiceId: invData?.id || '',
        invoiceNumber: invData?.invoiceNumber || payload.invoiceNumber || '',
        amount,
        previousBalance,
        newBalance,
        paymentMethod: payload.paymentMethod,
        note: payload.note.trim().slice(0, LIMITS.NOTE_MAX) || 'Udhaar payment received',
        paymentDate,
        createdBy: firebaseUser.uid,
      };

      tx.set(doc(db, 'payments', paymentId), {
        ...record,
        createdAt: serverTimestamp(),
      });

      tx.update(custRef, {
        totalPayments: Math.round(((Number(customer.totalPayments) || 0) + amount) * 100) / 100,
        currentBalance: newBalance,
        updatedAt: serverTimestamp(),
      });

      if (invRef && invData) {
        const updatedPaid = Math.round((invData.paidAmount + amount) * 100) / 100;
        const updatedRemaining = Math.round((invData.remainingBalance - amount) * 100) / 100;
        const updatedStatus: InvoicePaymentStatus =
          updatedPaid >= invData.netAmount ? 'paid' : updatedPaid > 0 ? 'partial' : 'unpaid';
        tx.update(invRef, {
          paidAmount: updatedPaid,
          remainingBalance: updatedRemaining,
          paymentStatus: updatedStatus,
          updatedAt: serverTimestamp(),
        });
      }

      return record;
    });

    await refreshAll();
    return payment;
  };

  const fetchInvoiceItems = useCallback(
    async (invoiceId: string): Promise<InvoiceItem[]> => {
      if (!tenantId) return [];
      try {
        const q = query(
          collection(db, 'invoiceItems'),
          where('tenantId', '==', tenantId),
          where('invoiceId', '==', invoiceId),
          limit(500),
        );
        const snap = await getDocs(q);
        return snap.docs.map((d) => d.data() as InvoiceItem);
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, `invoiceItems:${invoiceId}`);
      }
    },
    [tenantId],
  );

  return (
    <ShopDataContext.Provider
      value={{
        products,
        customers,
        invoices,
        payments,
        stockTransactions,
        loading,
        refreshAll,
        saveProduct,
        deleteProduct,
        adjustStockAtomic,
        saveCustomer,
        deleteCustomer,
        createInvoiceAtomic,
        collectPaymentAtomic,
        fetchInvoiceItems,
      }}
    >
      {children}
    </ShopDataContext.Provider>
  );
};

export function useShopData() {
  const ctx = useContext(ShopDataContext);
  if (!ctx) throw new Error('useShopData must be used within ShopDataProvider');
  return ctx;
}
