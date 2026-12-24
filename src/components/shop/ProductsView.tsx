import React, { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  Edit3,
  History,
  Package,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useShopData } from '../../contexts/ShopDataContext';
import { LIMITS, PRODUCT_CATEGORIES } from '../../lib/constants';
import { parseReadableError } from '../../lib/firebase';
import { formatDateTime, formatPKR } from '../../lib/format';
import { Product, StockTxType } from '../../lib/types';
import { ConfirmDialog } from '../ConfirmDialog';
import { useToast } from '../Toast';

export const ProductsView: React.FC = () => {
  const { products, stockTransactions, saveProduct, deleteProduct, adjustStockAtomic } = useShopData();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [lowStockOnly, setLowStockOnly] = useState(false);

  // Add/Edit Product Modal
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [category, setCategory] = useState<string>(PRODUCT_CATEGORIES[0]);
  const [purchasePrice, setPurchasePrice] = useState('');
  const [wholesalePrice, setWholesalePrice] = useState('');
  const [retailPrice, setRetailPrice] = useState('');
  const [quantity, setQuantity] = useState('');
  const [lowStockAlert, setLowStockAlert] = useState('10');
  const [description, setDescription] = useState('');

  // Stock Adjust Modal
  const [stockTarget, setStockTarget] = useState<Product | null>(null);
  const [stockDelta, setStockDelta] = useState('');
  const [stockType, setStockType] = useState<StockTxType>('in');
  const [stockCost, setStockCost] = useState('');
  const [stockNote, setStockNote] = useState('');

  // Stock History Modal
  const [historyTarget, setHistoryTarget] = useState<Product | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (lowStockOnly && p.quantity > p.lowStockAlert) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, search, categoryFilter, lowStockOnly]);

  const inventoryValue = useMemo(
    () => products.reduce((sum, p) => sum + Math.max(0, p.quantity) * p.purchasePrice, 0),
    [products],
  );

  const openCreate = () => {
    setEditing(null);
    setFormError(null);
    setName('');
    setCode('');
    setCategory(PRODUCT_CATEGORIES[0]);
    setPurchasePrice('');
    setWholesalePrice('');
    setRetailPrice('');
    setQuantity('0');
    setLowStockAlert('10');
    setDescription('');
    setShowForm(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setFormError(null);
    setName(p.name);
    setCode(p.code);
    setCategory(p.category || PRODUCT_CATEGORIES[0]);
    setPurchasePrice(String(p.purchasePrice));
    setWholesalePrice(String(p.wholesalePrice));
    setRetailPrice(String(p.retailPrice));
    setQuantity(String(p.quantity));
    setLowStockAlert(String(p.lowStockAlert));
    setDescription(p.description || '');
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      await saveProduct(
        {
          name,
          code,
          category,
          purchasePrice: Number(purchasePrice) || 0,
          wholesalePrice: Number(wholesalePrice) || 0,
          retailPrice: Number(retailPrice) || 0,
          quantity: Number(quantity) || 0,
          lowStockAlert: Number(lowStockAlert) || 0,
          description,
        },
        editing?.id,
      );
      showToast(editing ? 'Product updated.' : 'Product added to inventory.');
      setShowForm(false);
    } catch (err) {
      const readable = parseReadableError(err);
      setFormError(readable);
      showToast(readable, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleStockUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockTarget) return;
    const qty = Math.abs(Number(stockDelta) || 0);
    if (qty <= 0) {
      showToast('Enter a valid quantity greater than zero.', 'error');
      return;
    }
    const delta = stockType === 'out' ? -qty : stockType === 'adjustment' ? Number(stockDelta) : qty;
    setSaving(true);
    try {
      await adjustStockAtomic(
        stockTarget.id,
        delta,
        stockType,
        Number(stockCost) || stockTarget.purchasePrice,
        stockNote,
      );
      showToast(`Stock updated for ${stockTarget.name}.`);
      setStockTarget(null);
      setStockDelta('');
      setStockNote('');
    } catch (err) {
      showToast(parseReadableError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteProduct(deleteTarget.id);
      showToast(`${deleteTarget.name} removed.`);
      setDeleteTarget(null);
    } catch (err) {
      showToast(parseReadableError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const historyRows = useMemo(
    () =>
      historyTarget
        ? stockTransactions.filter((tx) => tx.productId === historyTarget.id)
        : [],
    [historyTarget, stockTransactions],
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
            Products &amp; Inventory
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
            {products.length} SKUs · Stock cost value:{' '}
            <span className="font-mono font-semibold text-slate-800">{formatPKR(inventoryValue)}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 min-h-[42px] whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          Add Product
        </button>
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col md:flex-row md:items-center gap-3 border-b border-slate-200 p-4">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by product name, code, or category..."
              className="w-full rounded-lg border border-slate-300 pl-9 pr-3.5 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15 min-h-[40px]"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 min-h-[40px]"
          >
            <option value="all">All Categories</option>
            {PRODUCT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setLowStockOnly((v) => !v)}
            className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors min-h-[40px] whitespace-nowrap ${
              lowStockOnly
                ? 'border-amber-600 bg-amber-50 text-amber-800'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Low Stock Only
          </button>
        </div>

        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <Package className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-3 text-sm font-medium text-slate-700">
              {products.length === 0 ? 'No products added yet' : 'No products match your filter'}
            </p>
            {products.length === 0 && (
              <button
                type="button"
                onClick={openCreate}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Add First Product
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                <tr>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Purchase</th>
                  <th className="px-4 py-3 text-right">Wholesale</th>
                  <th className="px-4 py-3 text-right">Retail</th>
                  <th className="px-4 py-3 text-right">Stock</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((p) => {
                  const isLow = p.quantity <= p.lowStockAlert;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{p.name}</div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {p.code || 'No code'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{p.category || '—'}</td>
                      <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                        {formatPKR(p.purchasePrice)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {formatPKR(p.wholesalePrice)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-600 tabular-nums">
                        {formatPKR(p.retailPrice)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        <span className={`font-mono font-bold ${isLow ? 'text-amber-700' : 'text-slate-900'}`}>
                          {p.quantity}
                        </span>
                        {isLow && (
                          <div className="text-[10px] font-medium text-amber-700">Low stock</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setStockTarget(p);
                              setStockType('in');
                              setStockDelta('');
                              setStockCost(String(p.purchasePrice));
                              setStockNote('');
                            }}
                            title="Update stock"
                            className="rounded-md p-2 text-teal-700 hover:bg-teal-50"
                          >
                            <ArrowDownUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setHistoryTarget(p)}
                            title="Stock history"
                            className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <History className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            title="Edit product"
                            className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(p)}
                            title="Delete product"
                            className="rounded-md p-2 text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Product Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm overflow-y-auto">
          <div className="my-8 w-full max-w-xl rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {editing ? 'Edit Product' : 'Add New Product'}
              </h3>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="mt-4 space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800 leading-relaxed"
                >
                  {formError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Product Name *</label>
                  <input
                    required
                    maxLength={LIMITS.PRODUCT_NAME_MAX}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Fast Charger 20W Type-C"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Product Code / SKU</label>
                  <input
                    maxLength={LIMITS.CODE_MAX}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="e.g. CHG-20W"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                  >
                    {PRODUCT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Purchase Price (PKR) *</label>
                  <input
                    required
                    type="number"
                    min="0"
                    step="0.01"
                    value={purchasePrice}
                    onChange={(e) => setPurchasePrice(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Wholesale Sale Price (PKR) *</label>
                  <input
                    required
                    type="number"
                    min="0"
                    step="0.01"
                    value={wholesalePrice}
                    onChange={(e) => setWholesalePrice(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Retail Sale Price (PKR)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={retailPrice}
                    onChange={(e) => setRetailPrice(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {editing ? 'Current Quantity' : 'Opening Quantity *'}
                  </label>
                  <input
                    required
                    type="number"
                    step="1"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Low Stock Alert Level</label>
                  <input
                    type="number"
                    min="0"
                    value={lowStockAlert}
                    onChange={(e) => setLowStockAlert(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-700 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
                  <textarea
                    rows={2}
                    maxLength={LIMITS.DESCRIPTION_MAX}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Brand, quality grade, warranty details..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-teal-700 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editing ? 'Update Product' : 'Save Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock Adjustment Modal */}
      {stockTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">Update Stock</h3>
                <p className="text-xs text-slate-500">
                  {stockTarget.name} · Current stock: <strong className="font-mono">{stockTarget.quantity}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStockTarget(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleStockUpdate} className="mt-4 space-y-4">
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
                {(['in', 'out', 'adjustment'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setStockType(t)}
                    className={`rounded-md py-1.5 text-xs font-semibold capitalize ${
                      stockType === t ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    {t === 'in' ? 'Stock In' : t === 'out' ? 'Stock Out' : 'Adjust'}
                  </button>
                ))}
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {stockType === 'adjustment' ? 'Delta (+/- quantity)' : 'Quantity'}
                </label>
                <input
                  required
                  type="number"
                  value={stockDelta}
                  onChange={(e) => setStockDelta(e.target.value)}
                  placeholder={stockType === 'adjustment' ? 'e.g. -2 or 5' : 'e.g. 50'}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Unit Cost (PKR)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={stockCost}
                  onChange={(e) => setStockCost(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Note</label>
                <input
                  maxLength={LIMITS.NOTE_MAX}
                  value={stockNote}
                  onChange={(e) => setStockNote(e.target.value)}
                  placeholder="Supplier purchase, damaged piece, audit..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setStockTarget(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-teal-700 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  {saving ? 'Updating...' : 'Save Stock Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock History Modal */}
      {historyTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">Stock History</h3>
                <p className="text-xs text-slate-500">{historyTarget.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryTarget(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 max-h-96 overflow-y-auto divide-y divide-slate-100">
              {historyRows.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">No stock movements logged yet.</p>
              ) : (
                historyRows.map((tx) => (
                  <div key={tx.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                    <div>
                      <div className="font-semibold capitalize text-slate-900">
                        {tx.type} · <span className="font-normal text-slate-600">{tx.note}</span>
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                        {formatDateTime(tx.createdAt)} · {tx.previousQuantity} → {tx.newQuantity}
                      </div>
                    </div>
                    <div
                      className={`font-mono font-bold tabular-nums shrink-0 ${
                        tx.quantityChange >= 0 ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {tx.quantityChange >= 0 ? `+${tx.quantityChange}` : tx.quantityChange}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        danger
        loading={saving}
        title="Delete Product?"
        description={`Remove "${deleteTarget?.name}" from your catalog? Historical invoice lines referencing it will stay preserved.`}
        confirmLabel="Delete Product"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
