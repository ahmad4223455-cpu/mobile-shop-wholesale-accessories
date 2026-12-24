import React, { useMemo, useState } from 'react';
import {
  Plus,
  Printer,
  Search,
  ShoppingCart,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useShopData } from '../../contexts/ShopDataContext';
import { LIMITS, PAYMENT_METHODS } from '../../lib/constants';
import { parseReadableError } from '../../lib/firebase';
import { formatPKR, todayISO } from '../../lib/format';
import {
  CartItem,
  Customer,
  DiscountType,
  Invoice,
  InvoiceItem,
  PaymentMethod,
  Product,
} from '../../lib/types';
import { useToast } from '../Toast';

interface POSBillingViewProps {
  onInvoiceCreated: (invoice: Invoice, items: InvoiceItem[]) => void;
}

export const POSBillingView: React.FC<POSBillingViewProps> = ({ onInvoiceCreated }) => {
  const { shop } = useAuth();
  const { products, customers, saveCustomer, createInvoiceAtomic } = useShopData();
  const { showToast } = useToast();

  // Customer selection
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustShop, setNewCustShop] = useState('');
  const [newCustMobile, setNewCustMobile] = useState('');
  const [newCustAddress, setNewCustAddress] = useState('');
  const [newCustOpening, setNewCustOpening] = useState('0');

  // Product selection & cart
  const [productSearch, setProductSearch] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);

  // Discount & payment
  const [discountType, setDiscountType] = useState<DiscountType>('none');
  const [discountValue, setDiscountValue] = useState('');
  const [paidAmount, setPaidAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [notes, setNotes] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(todayISO());
  const [submitting, setSubmitting] = useState(false);

  const selectedCustomer: Customer | undefined = customers.find(
    (c) => c.id === selectedCustomerId,
  );

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers.slice(0, 8);
    return customers
      .filter(
        (c) =>
          c.customerName.toLowerCase().includes(q) ||
          c.mobileNumber.toLowerCase().includes(q) ||
          c.shopName.toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [customers, customerSearch]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    const list = q
      ? products.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.code.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q),
        )
      : products;
    return list.slice(0, 30);
  }, [products, productSearch]);

  const addToCart = (product: Product) => {
    if (!shop?.allowNegativeStock && product.quantity <= 0) {
      showToast(`"${product.name}" is out of stock.`, 'error');
      return;
    }
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        const nextQty = existing.quantity + 1;
        if (!shop?.allowNegativeStock && nextQty > product.quantity) {
          showToast(`Only ${product.quantity} available in stock.`, 'error');
          return prev;
        }
        return prev.map((i) =>
          i.productId === product.id ? { ...i, quantity: nextQty } : i,
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          productName: product.name,
          productCode: product.code,
          purchasePrice: product.purchasePrice,
          unitPrice: product.wholesalePrice,
          quantity: 1,
          availableStock: product.quantity,
        },
      ];
    });
  };

  const updateCartItem = (productId: string, field: 'unitPrice' | 'quantity', rawValue: string) => {
    const num = Math.max(0, Number(rawValue) || 0);
    setCart((prev) =>
      prev.map((item) => {
        if (item.productId !== productId) return item;
        if (field === 'quantity' && !shop?.allowNegativeStock && num > item.availableStock) {
          showToast(`Max available stock for "${item.productName}" is ${item.availableStock}.`, 'error');
          return { ...item, quantity: item.availableStock };
        }
        return { ...item, [field]: num };
      }),
    );
  };

  const removeCartItem = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.productId !== productId));
  };

  const calc = useMemo(() => {
    const subtotal = cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
    const val = Math.max(0, Number(discountValue) || 0);
    let discountAmount = 0;
    if (discountType === 'percentage') {
      discountAmount = Math.round(((subtotal * Math.min(100, val)) / 100) * 100) / 100;
    } else if (discountType === 'fixed') {
      discountAmount = Math.min(subtotal, val);
    }
    const netAmount = Math.max(0, Math.round((subtotal - discountAmount) * 100) / 100);
    const previousBalance = selectedCustomer ? selectedCustomer.currentBalance : 0;
    const totalPayable = Math.round((previousBalance + netAmount) * 100) / 100;
    const paid = Math.max(0, Number(paidAmount) || 0);
    const remainingBalance = Math.round((totalPayable - paid) * 100) / 100;

    return {
      subtotal: Math.round(subtotal * 100) / 100,
      discountAmount,
      netAmount,
      previousBalance,
      totalPayable,
      paid,
      remainingBalance,
    };
  }, [cart, discountType, discountValue, selectedCustomer, paidAmount]);

  const handleQuickCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await saveCustomer({
        customerName: newCustName,
        shopName: newCustShop,
        mobileNumber: newCustMobile,
        address: newCustAddress,
        openingBalance: Number(newCustOpening) || 0,
      });
      setSelectedCustomerId(created.id);
      setCustomerSearch('');
      setShowNewCustomer(false);
      setNewCustName('');
      setNewCustShop('');
      setNewCustMobile('');
      setNewCustAddress('');
      setNewCustOpening('0');
      showToast(`Customer "${created.customerName}" created and selected.`);
    } catch (err) {
      showToast(parseReadableError(err), 'error');
    }
  };

  const handleCompleteInvoice = async () => {
    if (!selectedCustomerId) {
      showToast('Please select or add a customer before saving the invoice.', 'error');
      return;
    }
    if (cart.length === 0) {
      showToast('Add at least one product to the bill.', 'error');
      return;
    }
    const zeroQty = cart.find((i) => i.quantity <= 0);
    if (zeroQty) {
      showToast(`Quantity for "${zeroQty.productName}" must be at least 1.`, 'error');
      return;
    }

    setSubmitting(true);
    try {
      const { invoice, items } = await createInvoiceAtomic({
        customerId: selectedCustomerId,
        items: cart,
        discountType,
        discountValue: Number(discountValue) || 0,
        paidAmount: Number(paidAmount) || 0,
        paymentMethod,
        notes,
        invoiceDate,
      });

      // Reset bill
      setCart([]);
      setDiscountType('none');
      setDiscountValue('');
      setPaidAmount('');
      setNotes('');
      showToast(`Invoice ${invoice.invoiceNumber} saved successfully.`);
      onInvoiceCreated(invoice, items);
    } catch (err) {
      showToast(parseReadableError(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
            POS Billing Terminal
          </h2>
          <p className="text-xs sm:text-sm text-slate-500">
            Fast invoicing with automatic stock deduction and Udhaar balance calculation.
          </p>
        </div>
        <input
          type="date"
          value={invoiceDate}
          onChange={(e) => setInvoiceDate(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-700 w-fit"
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT: Customer & Product Picker */}
        <div className="xl:col-span-5 space-y-4">
          {/* Customer Selection */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between">
              <label className="font-display text-xs font-bold text-slate-900">
                1. Customer Account
              </label>
              <button
                type="button"
                onClick={() => setShowNewCustomer(true)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Add New
              </button>
            </div>

            {selectedCustomer ? (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-teal-200 bg-teal-50/50 p-3">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 truncate">
                    {selectedCustomer.customerName}
                  </div>
                  <div className="text-xs text-slate-600 font-mono">
                    {selectedCustomer.mobileNumber}
                    {selectedCustomer.shopName ? ` · ${selectedCustomer.shopName}` : ''}
                  </div>
                  <div className="mt-1 text-xs font-semibold text-red-700 tabular-nums">
                    Previous Balance: {formatPKR(selectedCustomer.currentBalance)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCustomerId('')}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-white"
                  title="Change customer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder="Search customer by name or mobile..."
                    className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-teal-700 focus:outline-none min-h-[42px]"
                  />
                </div>
                <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {filteredCustomers.length === 0 ? (
                    <p className="p-3 text-center text-xs text-slate-500">
                      No matching customer. Click "+ Add New" above.
                    </p>
                  ) : (
                    filteredCustomers.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setSelectedCustomerId(c.id);
                          setCustomerSearch('');
                        }}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left text-xs hover:bg-slate-50 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">{c.customerName}</div>
                          <div className="font-mono text-[11px] text-slate-500">{c.mobileNumber}</div>
                        </div>
                        <span
                          className={`font-mono text-[11px] font-semibold shrink-0 tabular-nums ${
                            c.currentBalance > 0 ? 'text-red-700' : 'text-emerald-700'
                          }`}
                        >
                          {formatPKR(c.currentBalance)}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Product Picker */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <label className="block font-display text-xs font-bold text-slate-900">
              2. Add Products to Bill
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Search product name, SKU code..."
                className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-teal-700 focus:outline-none min-h-[42px]"
              />
            </div>

            <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200">
              {filteredProducts.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500">
                  {products.length === 0
                    ? 'No products in inventory yet. Add products first.'
                    : 'No products match your search.'}
                </p>
              ) : (
                filteredProducts.map((p) => {
                  const outOfStock = !shop?.allowNegativeStock && p.quantity <= 0;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={outOfStock}
                      onClick={() => addToCart(p)}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left text-xs hover:bg-teal-50/40 transition-colors disabled:opacity-45"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">{p.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {p.code ? `${p.code} · ` : ''}
                          Stock:{' '}
                          <span
                            className={`font-mono font-semibold ${
                              p.quantity <= p.lowStockAlert ? 'text-amber-700' : 'text-slate-700'
                            }`}
                          >
                            {p.quantity}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono font-bold text-slate-900 tabular-nums">
                          {formatPKR(p.wholesalePrice)}
                        </span>
                        <span className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-100 text-slate-700">
                          <Plus className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* RIGHT: Active Invoice Cart & Automatic Udhaar Summary */}
        <div className="xl:col-span-7 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 bg-slate-50">
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-4 w-4 text-teal-700" />
                <span className="font-display text-xs font-bold text-slate-900">
                  Invoice Items ({cart.length})
                </span>
              </div>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="text-xs font-medium text-red-600 hover:text-red-700"
                >
                  Clear Bill
                </button>
              )}
            </div>

            {cart.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                Tap products from the list to build this wholesale invoice.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-white text-slate-500 font-medium">
                    <tr>
                      <th className="px-3.5 py-2.5">Product Name</th>
                      <th className="px-2 py-2.5 text-right w-28">Unit Price</th>
                      <th className="px-2 py-2.5 text-right w-24">Quantity</th>
                      <th className="px-3.5 py-2.5 text-right w-28">Total Price</th>
                      <th className="px-2 py-2.5 w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {cart.map((item) => (
                      <tr key={item.productId}>
                        <td className="px-3.5 py-2.5">
                          <div className="font-semibold text-slate-900">{item.productName}</div>
                          <div className="text-[10px] text-slate-400">
                            Stock: {item.availableStock}
                          </div>
                        </td>
                        <td className="px-2 py-2.5 text-right">
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={item.unitPrice}
                            onChange={(e) =>
                              updateCartItem(item.productId, 'unitPrice', e.target.value)
                            }
                            className="w-24 rounded border border-slate-300 px-2 py-1 text-right font-mono text-xs tabular-nums focus:border-teal-700 focus:outline-none"
                          />
                        </td>
                        <td className="px-2 py-2.5 text-right">
                          <input
                            type="number"
                            min="1"
                            step="1"
                            value={item.quantity}
                            onChange={(e) =>
                              updateCartItem(item.productId, 'quantity', e.target.value)
                            }
                            className="w-20 rounded border border-slate-300 px-2 py-1 text-right font-mono text-xs tabular-nums focus:border-teal-700 focus:outline-none"
                          />
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatPKR(item.unitPrice * item.quantity)}
                        </td>
                        <td className="px-2 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => removeCartItem(item.productId)}
                            className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            aria-label="Remove item"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Discount + Automatic Udhaar Calculation */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Discount Control */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Discount Type
                </label>
                <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
                  {([
                    { id: 'none', label: 'None' },
                    { id: 'percentage', label: 'Percent (%)' },
                    { id: 'fixed', label: 'Fixed (PKR)' },
                  ] as const).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => {
                        setDiscountType(d.id);
                        if (d.id === 'none') setDiscountValue('');
                      }}
                      className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors ${
                        discountType === d.id
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
                {discountType !== 'none' && (
                  <input
                    type="number"
                    min="0"
                    max={discountType === 'percentage' ? '100' : undefined}
                    step="0.01"
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value)}
                    placeholder={discountType === 'percentage' ? 'e.g. 5%' : 'e.g. 200'}
                    className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-700 focus:outline-none"
                  />
                )}
              </div>

              {/* Payment Method */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Payment Method
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 min-h-[40px] focus:border-teal-700 focus:outline-none"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <input
                  maxLength={LIMITS.NOTE_MAX}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional invoice note..."
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-teal-700 focus:outline-none"
                />
              </div>
            </div>

            {/* Automatic Udhaar Calculation Breakdown */}
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs tabular-nums">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-mono font-medium text-slate-900">
                  {formatPKR(calc.subtotal)}
                </span>
              </div>
              {calc.discountAmount > 0 && (
                <div className="flex justify-between text-amber-700">
                  <span>
                    Discount
                    {discountType === 'percentage' ? ` (${discountValue || 0}%)` : ''}
                  </span>
                  <span className="font-mono font-medium">
                    -{formatPKR(calc.discountAmount)}
                  </span>
                </div>
              )}
              <div className="flex justify-between font-semibold text-slate-900 border-t border-slate-200 pt-2">
                <span>Net Invoice Amount</span>
                <span className="font-mono">{formatPKR(calc.netAmount)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Previous Udhaar Balance</span>
                <span className="font-mono font-medium text-slate-800">
                  {formatPKR(calc.previousBalance)}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-300 pt-2 text-sm font-bold text-slate-900">
                <span>Total Payable</span>
                <span className="font-mono">{formatPKR(calc.totalPayable)}</span>
              </div>

              <div className="pt-2 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="pos-paid" className="font-semibold text-slate-800">
                    Customer Pays (PKR)
                  </label>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPaidAmount('0')}
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Udhaar (0)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaidAmount(String(calc.netAmount))}
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Full Bill
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaidAmount(String(Math.max(0, calc.totalPayable)))}
                      className="rounded border border-teal-300 bg-teal-50 px-2 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-100"
                    >
                      Clear All
                    </button>
                  </div>
                </div>
                <input
                  id="pos-paid"
                  type="number"
                  min="0"
                  step="1"
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(e.target.value)}
                  placeholder="Enter received amount"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-right font-mono text-base font-bold text-emerald-700 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                />
              </div>

              <div className="flex justify-between border-t border-slate-300 pt-2.5 text-sm font-bold">
                <span className="text-slate-900">New Outstanding Balance</span>
                <span
                  className={`font-mono ${
                    calc.remainingBalance > 0 ? 'text-red-700' : 'text-emerald-700'
                  }`}
                >
                  {formatPKR(calc.remainingBalance)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCompleteInvoice}
              disabled={submitting || cart.length === 0 || !selectedCustomerId}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 py-3.5 text-sm font-bold text-white hover:bg-teal-800 transition-colors min-h-[50px] disabled:opacity-50"
            >
              <Printer className="h-4 w-4" />
              {submitting ? 'Saving Invoice...' : 'Complete Invoice & Print Receipt'}
            </button>
          </div>
        </div>
      </div>

      {/* Inline Add Customer Modal */}
      {showNewCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-base font-bold text-slate-900">
                Quick Add Customer
              </h3>
              <button
                type="button"
                onClick={() => setShowNewCustomer(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleQuickCreateCustomer} className="mt-4 space-y-3.5">
              <input
                required
                maxLength={LIMITS.NAME_MAX}
                value={newCustName}
                onChange={(e) => setNewCustName(e.target.value)}
                placeholder="Customer Name *"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                maxLength={LIMITS.NAME_MAX}
                value={newCustShop}
                onChange={(e) => setNewCustShop(e.target.value)}
                placeholder="Customer Shop Name"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                required
                maxLength={LIMITS.PHONE_MAX}
                value={newCustMobile}
                onChange={(e) => setNewCustMobile(e.target.value)}
                placeholder="Mobile Number * (e.g. 03001234567)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
              <input
                maxLength={LIMITS.ADDRESS_MAX}
                value={newCustAddress}
                onChange={(e) => setNewCustAddress(e.target.value)}
                placeholder="Address"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Previous Balance (PKR)
                </label>
                <input
                  type="number"
                  min="0"
                  value={newCustOpening}
                  onChange={(e) => setNewCustOpening(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewCustomer(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  Save &amp; Select
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
