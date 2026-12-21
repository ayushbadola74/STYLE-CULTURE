import React, { useState, useCallback } from 'react';
import { Search, Plus, Trash2, AlertCircle } from 'lucide-react';
import { listAdminProducts } from '../../services/adminApi';
import {
  listAdminVariants,
  createAdminVariant,
  updateAdminVariant,
  deleteAdminVariant,
  listAdminInventory,
  upsertAdminInventory,
} from '../../services/adminMarketplaceApi';

const EMPTY_VARIANT = {
  sku: '',
  size: '',
  color: '',
  price: '',
  discount_percentage: '0',
  stock_quantity: '0',
  is_active: true,
};

const EMPTY_INVENTORY = {
  size: '',
  quantity_available: '0',
  reorder_threshold: '5',
  hub_id: '',
  variant_id: '',
};

export default function VariantsTab({ showToast }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [variants, setVariants] = useState([]);
  const [inventoryRows, setInventoryRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [variantForm, setVariantForm] = useState(EMPTY_VARIANT);
  const [invForm, setInvForm] = useState(EMPTY_INVENTORY);
  const [busy, setBusy] = useState(false);

  const handleSearch = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await listAdminProducts({ search: searchQuery.trim() || undefined, limit: 15 });
      setSearchResults(res?.items || []);
    } catch (err) {
      setError(err.message || 'Search failed.');
    } finally {
      setLoading(false);
    }
  };

  const loadVariants = useCallback(async (product) => {
    setSelectedProduct(product);
    setError('');
    setLoading(true);
    try {
      const [varData, invData] = await Promise.all([
        listAdminVariants(product.id),
        listAdminInventory(product.id).catch(() => []),
      ]);
      setVariants(Array.isArray(varData) ? varData : []);
      setInventoryRows(Array.isArray(invData) ? invData : []);
      setVariantForm({
        ...EMPTY_VARIANT,
        price: String(product.price ?? ''),
        discount_percentage: String(product.discount_percentage ?? '0'),
      });
    } catch (err) {
      setError(err.message || 'Unable to load variants.');
    } finally {
      setLoading(false);
    }
  }, []);

  const handleCreateVariant = async (e) => {
    e.preventDefault();
    if (!selectedProduct) return;
    setError('');
    setBusy(true);
    try {
      await createAdminVariant(selectedProduct.id, {
        sku: variantForm.sku.trim(),
        size: variantForm.size.trim() || null,
        color: variantForm.color.trim() || null,
        price: Number(variantForm.price),
        discount_percentage: Number(variantForm.discount_percentage || 0),
        stock_quantity: Math.max(0, parseInt(variantForm.stock_quantity, 10) || 0),
        is_active: Boolean(variantForm.is_active),
      });
      showToast?.('Variant created.', 'success');
      await loadVariants(selectedProduct);
    } catch (err) {
      setError(err.message || 'Failed to create variant.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickStockUpdate = async (variant, nextStock) => {
    setBusy(true);
    setError('');
    try {
      await updateAdminVariant(variant.id, { stock_quantity: Math.max(0, nextStock) });
      showToast?.('Variant stock updated.', 'success');
      await loadVariants(selectedProduct);
    } catch (err) {
      setError(err.message || 'Failed to update variant.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteVariant = async (variantId) => {
    setBusy(true);
    setError('');
    try {
      await deleteAdminVariant(variantId);
      showToast?.('Variant deleted.', 'success');
      await loadVariants(selectedProduct);
    } catch (err) {
      setError(err.message || 'Failed to delete variant.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpsertInventory = async (e) => {
    e.preventDefault();
    if (!selectedProduct) return;
    setBusy(true);
    setError('');
    try {
      await upsertAdminInventory(selectedProduct.id, {
        size: invForm.size.trim(),
        quantity_available: Math.max(0, parseInt(invForm.quantity_available, 10) || 0),
        reorder_threshold: Math.max(0, parseInt(invForm.reorder_threshold, 10) || 0),
        hub_id: invForm.hub_id ? Number(invForm.hub_id) : null,
        variant_id: invForm.variant_id ? Number(invForm.variant_id) : null,
      });
      showToast?.('Inventory record updated.', 'success');
      setInvForm(EMPTY_INVENTORY);
      await loadVariants(selectedProduct);
    } catch (err) {
      setError(err.message || 'Failed to update inventory.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <p className="text-xs text-[#777777]">
        Search and select a product to manage SKU-level variants (size, color, price, discount,
        stock) and size-level inventory records.
      </p>

      <form onSubmit={handleSearch} className="flex gap-2">
        <div className="relative flex-1 max-w-lg">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#777777]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search products by name, brand, or SKU..."
            className="w-full pl-9 pr-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="bg-[#000000] text-[#EFEDE8] px-6 py-2.5 text-xs uppercase tracking-widest font-bold"
        >
          Find Products
        </button>
      </form>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {searchResults.length > 0 && (
        <div className="border border-[#D8D6D1] bg-[#F7F7F5] divide-y divide-[#D8D6D1] max-h-56 overflow-y-auto">
          {searchResults.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => loadVariants(p)}
              className={`w-full text-left px-4 py-2.5 text-xs flex justify-between items-center hover:bg-[#EFEDE8]/60 ${
                selectedProduct?.id === p.id ? 'bg-[#EFEDE8] font-bold' : ''
              }`}
            >
              <span>
                {p.name}{' '}
                <span className="font-mono text-[10px] text-[#777777] ml-2">{p.sku}</span>
              </span>
              <span className="text-[10px] uppercase tracking-wider text-[#777777]">
                Select →
              </span>
            </button>
          ))}
        </div>
      )}

      {selectedProduct && (
        <div className="space-y-8 pt-4 border-t border-[#D8D6D1]">
          <div className="flex flex-wrap justify-between items-end gap-4">
            <div>
              <span className="text-[10px] uppercase tracking-widest text-[#777777]">
                Selected Product
              </span>
              <h3 className="font-serif-editorial text-2xl text-[#000000]">
                {selectedProduct.name}{' '}
                <span className="text-xs font-mono text-[#777777]">({selectedProduct.sku})</span>
              </h3>
            </div>
          </div>

          {/* Existing Variants Table */}
          {variants.length === 0 ? (
            <div className="p-8 border border-[#D8D6D1] bg-[#EFEDE8]/30 text-xs text-[#777777]">
              No SKU variants configured for this product yet.
            </div>
          ) : (
            <div className="overflow-x-auto border border-[#D8D6D1] bg-[#F7F7F5]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#EFEDE8] border-b border-[#D8D6D1] text-[10px] uppercase tracking-widest text-[#777777]">
                  <tr>
                    <th className="p-3">SKU</th>
                    <th className="p-3">Size</th>
                    <th className="p-3">Color</th>
                    <th className="p-3">Price</th>
                    <th className="p-3">Discount</th>
                    <th className="p-3">Stock</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D8D6D1]">
                  {variants.map((v) => (
                    <tr key={v.id}>
                      <td className="p-3 font-mono text-[11px]">{v.sku}</td>
                      <td className="p-3">{v.size || '—'}</td>
                      <td className="p-3">{v.color || '—'}</td>
                      <td className="p-3">₹{Number(v.price).toLocaleString('en-IN')}</td>
                      <td className="p-3">{Number(v.discount_percentage)}%</td>
                      <td className="p-3">
                        <div className="inline-flex items-center gap-2">
                          <button
                            disabled={busy || v.stock_quantity <= 0}
                            onClick={() => handleQuickStockUpdate(v, v.stock_quantity - 1)}
                            className="px-2 py-0.5 border border-[#D8D6D1]"
                          >
                            -
                          </button>
                          <span className="font-mono">{v.stock_quantity}</span>
                          <button
                            disabled={busy}
                            onClick={() => handleQuickStockUpdate(v, v.stock_quantity + 1)}
                            className="px-2 py-0.5 border border-[#D8D6D1]"
                          >
                            +
                          </button>
                        </div>
                      </td>
                      <td className="p-3 text-right">
                        <button
                          disabled={busy}
                          onClick={() => handleDeleteVariant(v.id)}
                          className="p-1.5 border border-[#D8D6D1] text-rose-700 hover:border-rose-600"
                          aria-label="Delete variant"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Add Variant Form */}
          <form
            onSubmit={handleCreateVariant}
            className="p-6 bg-[#EFEDE8]/40 border border-[#D8D6D1] space-y-4"
          >
            <h4 className="text-xs uppercase tracking-widest font-bold text-[#000000] flex items-center gap-2">
              <Plus className="w-3.5 h-3.5" />
              <span>Add Product Variant</span>
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
              <input
                type="text"
                placeholder="Variant SKU *"
                value={variantForm.sku}
                onChange={(e) => setVariantForm((f) => ({ ...f, sku: e.target.value }))}
                className="px-3 py-2 bg-[#F7F7F5] border border-[#D8D6D1] text-xs"
                required
              />
              <input
                type="text"
                placeholder="Size (e.g. M)"
                value={variantForm.size}
                onChange={(e) => setVariantForm((f) => ({ ...f, size: e.target.value }))}
                className="px-3 py-2 bg-[#F7F7F5] border border-[#D8D6D1] text-xs"
              />
              <input
                type="text"
                placeholder="Color"
                value={variantForm.color}
                onChange={(e) => setVariantForm((f) => ({ ...f, color: e.target.value }))}
                className="px-3 py-2 bg-[#F7F7F5] border border-[#D8D6D1] text-xs"
              />
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder="Price *"
                value={variantForm.price}
                onChange={(e) => setVariantForm((f) => ({ ...f, price: e.target.value }))}
                className="px-3 py-2 bg-[#F7F7F5] border border-[#D8D6D1] text-xs"
                required
              />
              <input
                type="number"
                min="0"
                max="100"
                step="0.01"
                placeholder="Discount %"
                value={variantForm.discount_percentage}
                onChange={(e) =>
                  setVariantForm((f) => ({ ...f, discount_percentage: e.target.value }))
                }
                className="px-3 py-2 bg-[#F7F7F5] border border-[#D8D6D1] text-xs"
              />
              <input
                type="number"
                min="0"
                placeholder="Stock"
                value={variantForm.stock_quantity}
                onChange={(e) => setVariantForm((f) => ({ ...f, stock_quantity: e.target.value }))}
                className="px-3 py-2 bg-[#F7F7F5] border border-[#D8D6D1] text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="bg-[#000000] text-[#EFEDE8] px-6 py-2.5 text-xs uppercase tracking-widest font-bold disabled:opacity-50"
            >
              Add Variant
            </button>
          </form>

          {/* Hub Inventory Records Table & Upsert Form */}
          <form
            onSubmit={handleUpsertInventory}
            className="p-6 bg-[#EFEDE8]/40 border border-[#D8D6D1] space-y-4"
          >
            <h4 className="text-xs uppercase tracking-widest font-bold text-[#000000]">
              Hub Inventory Mapping (Optional Variant Link)
            </h4>
            {inventoryRows.length > 0 && (
              <div className="overflow-x-auto border border-[#D8D6D1] bg-[#F7F7F5]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#EFEDE8] border-b border-[#D8D6D1] text-[10px] uppercase tracking-widest text-[#777777]">
                    <tr>
                      <th className="p-2.5">Size</th>
                      <th className="p-2.5">Hub ID</th>
                      <th className="p-2.5">Linked Variant</th>
                      <th className="p-2.5">Available</th>
                      <th className="p-2.5">Reorder</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D8D6D1]">
                    {inventoryRows.map((row) => {
                      const matchedVar = variants.find((v) => v.id === row.variant_id);
                      return (
                        <tr key={row.id}>
                          <td className="p-2.5 font-semibold">{row.size}</td>
                          <td className="p-2.5 font-mono">{row.hub_id ?? '—'}</td>
                          <td className="p-2.5 font-mono text-[11px]">
                            {matchedVar
                              ? `${matchedVar.sku}`
                              : row.variant_id
                              ? `#${row.variant_id}`
                              : 'Unlinked'}
                          </td>
                          <td className="p-2.5 font-mono">{row.quantity_available}</td>
                          <td className="p-2.5 font-mono">{row.reorder_threshold}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <input
                type="text"
                placeholder="Size (e.g. L) *"
                value={invForm.size}
                onChange={(e) => setInvForm((f) => ({ ...f, size: e.target.value }))}
                className="px-3 py-2 bg-[#F7F7F5] border border-[#D8D6D1] text-xs"
                required
              />
              <input
                type="number"
                min="0"
                placeholder="Quantity Available *"
                value={invForm.quantity_available}
                onChange={(e) =>
                  setInvForm((f) => ({ ...f, quantity_available: e.target.value }))
                }
                className="px-3 py-2 bg-[#F7F7F5] border border-[#D8D6D1] text-xs"
                required
              />
              <input
                type="number"
                min="0"
                placeholder="Reorder Threshold"
                value={invForm.reorder_threshold}
                onChange={(e) =>
                  setInvForm((f) => ({ ...f, reorder_threshold: e.target.value }))
                }
                className="px-3 py-2 bg-[#F7F7F5] border border-[#D8D6D1] text-xs"
              />
              <input
                type="number"
                min="1"
                placeholder="Hub ID (optional)"
                value={invForm.hub_id}
                onChange={(e) => setInvForm((f) => ({ ...f, hub_id: e.target.value }))}
                className="px-3 py-2 bg-[#F7F7F5] border border-[#D8D6D1] text-xs"
              />
              <select
                value={invForm.variant_id}
                onChange={(e) => setInvForm((f) => ({ ...f, variant_id: e.target.value }))}
                className="px-3 py-2 bg-[#F7F7F5] border border-[#D8D6D1] text-xs"
                aria-label="Link to variant"
              >
                <option value="">No Variant Link</option>
                {variants.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.sku} ({[v.size, v.color].filter(Boolean).join('/') || 'Default'})
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="bg-[#181818] text-[#EFEDE8] px-6 py-2.5 text-xs uppercase tracking-widest font-bold disabled:opacity-50"
            >
              Save Inventory Record
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
