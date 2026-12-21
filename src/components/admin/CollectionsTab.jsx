import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Edit3, Trash2, X, AlertCircle, Link2, Search } from 'lucide-react';
import {
  listAdminCollections,
  createAdminCollection,
  updateAdminCollection,
  toggleAdminCollectionStatus,
  deleteAdminCollection,
  assignProductsToCollection,
  removeProductFromCollection,
} from '../../services/adminMarketplaceApi';
import { listAdminProducts } from '../../services/adminApi';
import { getCollectionBySlug } from '../../services/api';

const slugify = (s) =>
  s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const EMPTY_FORM = {
  name: '',
  slug: '',
  description: '',
  banner_url: '',
  display_order: '0',
  is_featured: false,
  is_active: true,
};

export default function CollectionsTab({ showToast, onCollectionsChanged }) {
  const [collections, setCollections] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // Product assignment modal state
  const [assignColl, setAssignColl] = useState(null);
  const [assignedItems, setAssignedItems] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [assignBusy, setAssignBusy] = useState(false);
  const [assignError, setAssignError] = useState('');

  const loadCollections = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await listAdminCollections();
      const list = Array.isArray(data) ? data : [];
      setCollections(list);
      if (onCollectionsChanged) onCollectionsChanged(list);
    } catch (err) {
      setError(err.message || 'Unable to load collections.');
    } finally {
      setLoading(false);
    }
  }, [onCollectionsChanged]);

  useEffect(() => {
    loadCollections();
  }, [loadCollections]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (c) => {
    setEditing(c);
    setForm({
      name: c.name || '',
      slug: c.slug || '',
      description: c.description || '',
      banner_url: c.banner_url || '',
      display_order: String(c.display_order ?? 0),
      is_featured: Boolean(c.is_featured),
      is_active: Boolean(c.is_active),
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    const name = form.name.trim();
    const slug = (form.slug.trim() || slugify(name)).toLowerCase();
    if (!name || !slug) {
      setFormError('Collection name and slug are required.');
      return;
    }
    const payload = {
      name,
      slug,
      description: form.description.trim() || null,
      banner_url: form.banner_url.trim() || null,
      display_order: Math.max(0, Number(form.display_order) || 0),
      is_featured: Boolean(form.is_featured),
      is_active: Boolean(form.is_active),
    };
    setSaving(true);
    try {
      if (editing) {
        await updateAdminCollection(editing.id, payload);
        showToast?.('Collection updated.', 'success');
      } else {
        await createAdminCollection(payload);
        showToast?.('Collection created.', 'success');
      }
      setModalOpen(false);
      await loadCollections();
    } catch (err) {
      setFormError(err.message || 'Failed to save collection.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (c) => {
    try {
      await toggleAdminCollectionStatus(c.id, !c.is_active);
      showToast?.(c.is_active ? 'Collection deactivated.' : 'Collection activated.', 'success');
      loadCollections();
    } catch (err) {
      showToast?.(err.message || 'Failed to update status.', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await deleteAdminCollection(deleteTarget.id);
      showToast?.('Collection deleted.', 'success');
      setDeleteTarget(null);
      loadCollections();
    } catch (err) {
      setDeleteError(err.message || 'Deletion failed.');
    } finally {
      setDeleting(false);
    }
  };

  const openAssignModal = async (coll) => {
    setAssignColl(coll);
    setAssignError('');
    setSearchQuery('');
    setSearchResults([]);
    setAssignedItems([]);
    try {
      const [detail, prods] = await Promise.all([
        coll.is_active ? getCollectionBySlug(coll.slug, { limit: 100 }).catch(() => null) : null,
        listAdminProducts({ limit: 20 }),
      ]);
      setAssignedItems(detail?.items || []);
      setSearchResults(prods?.items || []);
    } catch (err) {
      setAssignError(err.message || 'Unable to load products.');
    }
  };

  const handleSearchProducts = async (e) => {
    e.preventDefault();
    setAssignBusy(true);
    setAssignError('');
    try {
      const res = await listAdminProducts({ search: searchQuery.trim() || undefined, limit: 20 });
      setSearchResults(res?.items || []);
    } catch (err) {
      setAssignError(err.message || 'Search failed.');
    } finally {
      setAssignBusy(false);
    }
  };

  const handleAssignProduct = async (product) => {
    if (!assignColl) return;
    setAssignBusy(true);
    setAssignError('');
    try {
      await assignProductsToCollection(assignColl.id, [product.id], 0);
      showToast?.(`Added ${product.name} to ${assignColl.name}.`, 'success');
      if (assignColl.is_active) {
        const detail = await getCollectionBySlug(assignColl.slug, { limit: 100 });
        setAssignedItems(detail?.items || []);
      }
      loadCollections();
    } catch (err) {
      setAssignError(err.message || 'Failed to assign product.');
    } finally {
      setAssignBusy(false);
    }
  };

  const handleRemoveProduct = async (productId) => {
    if (!assignColl) return;
    setAssignBusy(true);
    setAssignError('');
    try {
      await removeProductFromCollection(assignColl.id, productId);
      setAssignedItems((prev) => prev.filter((p) => p.id !== productId));
      showToast?.('Product removed from collection.', 'success');
      loadCollections();
    } catch (err) {
      setAssignError(err.message || 'Failed to remove product.');
    } finally {
      setAssignBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <p className="text-xs text-[#777777]">
          Create unlimited collections (New Arrivals, Summer, Streetwear, Party Wear, etc.) and
          assign products.
        </p>
        <button
          onClick={openCreate}
          className="bg-[#000000] text-[#EFEDE8] px-5 py-2.5 text-xs uppercase tracking-widest font-bold inline-flex items-center gap-2 hover:bg-[#333333]"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Collection</span>
        </button>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="p-12 text-center border border-[#D8D6D1] bg-[#EFEDE8]/30 text-xs uppercase tracking-widest text-[#777777]">
          Loading collections...
        </div>
      ) : collections.length === 0 ? (
        <div className="p-16 text-center border border-[#D8D6D1] bg-[#EFEDE8]/30 space-y-3">
          <p className="font-serif-editorial text-2xl text-[#777777]">No collections yet</p>
          <button
            onClick={openCreate}
            className="bg-[#000000] text-[#EFEDE8] px-6 py-3 text-xs uppercase tracking-widest font-bold"
          >
            CREATE FIRST COLLECTION
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto border border-[#D8D6D1] bg-[#F7F7F5]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#EFEDE8] border-b border-[#D8D6D1] text-[10px] uppercase tracking-widest text-[#777777]">
              <tr>
                <th className="p-4">Collection</th>
                <th className="p-4">Slug</th>
                <th className="p-4">Order</th>
                <th className="p-4">Products</th>
                <th className="p-4">Featured</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D8D6D1]">
              {collections.map((c) => (
                <tr key={c.id} className="hover:bg-[#EFEDE8]/40">
                  <td className="p-4 font-semibold text-[#000000]">{c.name}</td>
                  <td className="p-4 font-mono text-[11px]">{c.slug}</td>
                  <td className="p-4">{c.display_order}</td>
                  <td className="p-4">{c.product_count ?? 0}</td>
                  <td className="p-4">{c.is_featured ? 'Yes' : 'No'}</td>
                  <td className="p-4">
                    <button
                      onClick={() => handleToggle(c)}
                      className={`px-2.5 py-1 text-[10px] uppercase tracking-wider font-bold border ${
                        c.is_active
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-[#EFEDE8] text-[#777777] border-[#D8D6D1]'
                      }`}
                    >
                      {c.is_active ? 'Active' : 'Inactive'}
                    </button>
                  </td>
                  <td className="p-4">
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => openAssignModal(c)}
                        className="px-2.5 py-1.5 border border-[#D8D6D1] hover:border-[#000000] text-[10px] uppercase tracking-wider font-semibold inline-flex items-center gap-1"
                      >
                        <Link2 className="w-3 h-3" />
                        <span>Products</span>
                      </button>
                      <button
                        onClick={() => openEdit(c)}
                        className="p-2 border border-[#D8D6D1] hover:border-[#000000]"
                        aria-label="Edit collection"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          setDeleteError('');
                          setDeleteTarget(c);
                        }}
                        className="p-2 border border-[#D8D6D1] text-rose-700 hover:border-rose-600"
                        aria-label="Delete collection"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create/Edit Collection Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-[#000000]/70 backdrop-blur-sm"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bg-[#F7F7F5] max-w-lg w-full border border-[#D8D6D1] p-8 relative space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setModalOpen(false)}
              className="absolute top-4 right-4 p-2 text-[#777777] hover:text-[#000000]"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="font-serif-editorial text-3xl font-light text-[#000000]">
              {editing ? 'Edit Collection' : 'Add Collection'}
            </h2>
            {formError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {formError}
              </div>
            )}
            <form onSubmit={handleSave} className="space-y-3">
              <input
                type="text"
                placeholder="Collection Name *"
                value={form.name}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    name: e.target.value,
                    slug: editing ? f.slug : slugify(e.target.value),
                  }))
                }
                className="w-full px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                required
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Slug *"
                  value={form.slug}
                  onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))}
                  className="w-full px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs font-mono"
                  required
                />
                <input
                  type="number"
                  min="0"
                  placeholder="Display Order"
                  value={form.display_order}
                  onChange={(e) => setForm((f) => ({ ...f, display_order: e.target.value }))}
                  className="w-full px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                />
              </div>
              <input
                type="url"
                placeholder="Banner Image URL (https://...)"
                value={form.banner_url}
                onChange={(e) => setForm((f) => ({ ...f, banner_url: e.target.value }))}
                className="w-full px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
              />
              <textarea
                rows={2}
                placeholder="Description"
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                className="w-full px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
              />
              <div className="flex items-center gap-6 text-xs text-[#333333]">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.is_featured}
                    onChange={(e) => setForm((f) => ({ ...f, is_featured: e.target.checked }))}
                  />
                  <span>Featured on Homepage</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
                  />
                  <span>Active</span>
                </label>
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-5 py-2.5 border border-[#D8D6D1] text-xs uppercase tracking-widest"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-7 py-2.5 bg-[#000000] text-[#EFEDE8] text-xs uppercase tracking-widest font-bold disabled:opacity-50"
                >
                  {saving ? 'SAVING...' : editing ? 'SAVE' : 'CREATE'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Products Modal */}
      {assignColl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-[#000000]/70 backdrop-blur-sm"
          onClick={() => setAssignColl(null)}
        >
          <div
            className="bg-[#F7F7F5] max-w-3xl w-full border border-[#D8D6D1] p-8 relative max-h-[85vh] overflow-y-auto space-y-6"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setAssignColl(null)}
              className="absolute top-4 right-4 p-2 text-[#777777] hover:text-[#000000]"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
            <div>
              <h2 className="font-serif-editorial text-3xl font-light text-[#000000]">
                Manage Products: {assignColl.name}
              </h2>
              <p className="text-xs text-[#777777]">
                Assign catalog products to this collection or remove existing links.
              </p>
            </div>

            {assignError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {assignError}
              </div>
            )}

            {/* Currently assigned */}
            <div className="space-y-2">
              <span className="text-[10px] uppercase tracking-widest font-bold text-[#777777] block">
                Currently Assigned ({assignedItems.length})
              </span>
              {assignedItems.length === 0 ? (
                <p className="text-xs text-[#777777] italic">
                  {assignColl.is_active
                    ? 'No products assigned yet.'
                    : 'Activate collection to preview assigned items.'}
                </p>
              ) : (
                <div className="max-h-48 overflow-y-auto border border-[#D8D6D1] divide-y divide-[#D8D6D1]">
                  {assignedItems.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between px-3 py-2 text-xs bg-[#EFEDE8]/40"
                    >
                      <span>
                        <strong>{p.name}</strong>{' '}
                        <span className="text-[#777777] font-mono text-[10px]">({p.sku})</span>
                      </span>
                      <button
                        disabled={assignBusy}
                        onClick={() => handleRemoveProduct(p.id)}
                        className="text-rose-700 hover:underline text-[10px] uppercase tracking-wider font-bold"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Search & Add */}
            <form onSubmit={handleSearchProducts} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#777777]" />
                <input
                  type="text"
                  placeholder="Search products by name, brand, or SKU..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={assignBusy}
                className="bg-[#000000] text-[#EFEDE8] px-5 py-2 text-xs uppercase tracking-widest font-bold"
              >
                Search
              </button>
            </form>

            <div className="max-h-60 overflow-y-auto border border-[#D8D6D1] divide-y divide-[#D8D6D1]">
              {searchResults.map((p) => {
                const alreadyIn = assignedItems.some((item) => item.id === p.id);
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between px-3 py-2 text-xs hover:bg-[#EFEDE8]/40"
                  >
                    <div>
                      <span className="font-semibold text-[#000000]">{p.name}</span>
                      <span className="text-[#777777] text-[10px] ml-2 font-mono">{p.sku}</span>
                      <span className="text-[#777777] text-[10px] ml-2">
                        ₹{Number(p.price).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <button
                      disabled={assignBusy || alreadyIn}
                      onClick={() => handleAssignProduct(p)}
                      className={`px-3 py-1 text-[10px] uppercase tracking-wider font-bold border ${
                        alreadyIn
                          ? 'bg-[#EFEDE8] text-[#777777] border-[#D8D6D1]'
                          : 'bg-[#000000] text-[#EFEDE8] border-[#000000]'
                      }`}
                    >
                      {alreadyIn ? 'Added' : 'Add'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-[#000000]/70 backdrop-blur-sm"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            className="bg-[#F7F7F5] max-w-md w-full border border-[#D8D6D1] p-8 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-serif-editorial text-2xl font-light text-[#000000]">
              Delete Collection
            </h2>
            <p className="text-xs text-[#333333]">
              Delete collection <strong>{deleteTarget.name}</strong>? Product records themselves are
              never deleted.
            </p>
            {deleteError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {deleteError}
              </div>
            )}
            <div className="flex justify-end gap-3">
              <button
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-5 py-2.5 border border-[#D8D6D1] text-xs uppercase tracking-widest"
              >
                Cancel
              </button>
              <button
                disabled={deleting}
                onClick={handleDelete}
                className="px-6 py-2.5 bg-rose-700 text-white text-xs uppercase tracking-widest font-bold disabled:opacity-50"
              >
                {deleting ? 'DELETING...' : 'DELETE'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
