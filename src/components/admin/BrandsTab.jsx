import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Edit3, Trash2, X, AlertCircle } from 'lucide-react';
import {
  listAdminBrands,
  createAdminBrand,
  updateAdminBrand,
  toggleAdminBrandStatus,
  deleteAdminBrand,
} from '../../services/adminMarketplaceApi';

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
  logo_url: '',
  website_url: '',
  is_active: true,
};

export default function BrandsTab({ showToast, onBrandsChanged }) {
  const [brands, setBrands] = useState([]);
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

  const loadBrands = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await listAdminBrands();
      const list = Array.isArray(data) ? data : [];
      setBrands(list);
      if (onBrandsChanged) onBrandsChanged(list);
    } catch (err) {
      setError(err.message || 'Unable to load brands.');
    } finally {
      setLoading(false);
    }
  }, [onBrandsChanged]);

  useEffect(() => {
    loadBrands();
  }, [loadBrands]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (b) => {
    setEditing(b);
    setForm({
      name: b.name || '',
      slug: b.slug || '',
      description: b.description || '',
      logo_url: b.logo_url || '',
      website_url: b.website_url || '',
      is_active: Boolean(b.is_active),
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
      setFormError('Brand name and slug are required.');
      return;
    }
    const payload = {
      name,
      slug,
      description: form.description.trim() || null,
      logo_url: form.logo_url.trim() || null,
      website_url: form.website_url.trim() || null,
      is_active: Boolean(form.is_active),
    };
    setSaving(true);
    try {
      if (editing) {
        await updateAdminBrand(editing.id, payload);
        showToast?.('Brand updated.', 'success');
      } else {
        await createAdminBrand(payload);
        showToast?.('Brand created.', 'success');
      }
      setModalOpen(false);
      await loadBrands();
    } catch (err) {
      setFormError(err.message || 'Failed to save brand.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (b) => {
    try {
      await toggleAdminBrandStatus(b.id, !b.is_active);
      showToast?.(b.is_active ? 'Brand deactivated.' : 'Brand activated.', 'success');
      loadBrands();
    } catch (err) {
      showToast?.(err.message || 'Failed to update status.', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await deleteAdminBrand(deleteTarget.id);
      showToast?.('Brand deleted.', 'success');
      setDeleteTarget(null);
      loadBrands();
    } catch (err) {
      setDeleteError(err.message || 'Deletion failed.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <p className="text-xs text-[#777777]">
          Manage normalized brands linked to products across the catalog.
        </p>
        <button
          onClick={openCreate}
          className="bg-[#000000] text-[#EFEDE8] px-5 py-2.5 text-xs uppercase tracking-widest font-bold inline-flex items-center gap-2 hover:bg-[#333333]"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Brand</span>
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
          Loading brands...
        </div>
      ) : brands.length === 0 ? (
        <div className="p-16 text-center border border-[#D8D6D1] bg-[#EFEDE8]/30 space-y-3">
          <p className="font-serif-editorial text-2xl text-[#777777]">No brands yet</p>
          <button
            onClick={openCreate}
            className="bg-[#000000] text-[#EFEDE8] px-6 py-3 text-xs uppercase tracking-widest font-bold"
          >
            ADD FIRST BRAND
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto border border-[#D8D6D1] bg-[#F7F7F5]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#EFEDE8] border-b border-[#D8D6D1] text-[10px] uppercase tracking-widest text-[#777777]">
              <tr>
                <th className="p-4">Brand</th>
                <th className="p-4">Slug</th>
                <th className="p-4">Products</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D8D6D1]">
              {brands.map((b) => (
                <tr key={b.id} className="hover:bg-[#EFEDE8]/40">
                  <td className="p-4 font-semibold text-[#000000]">{b.name}</td>
                  <td className="p-4 font-mono text-[11px]">{b.slug}</td>
                  <td className="p-4">{b.product_count ?? 0}</td>
                  <td className="p-4">
                    <button
                      onClick={() => handleToggle(b)}
                      className={`px-2.5 py-1 text-[10px] uppercase tracking-wider font-bold border ${
                        b.is_active
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-[#EFEDE8] text-[#777777] border-[#D8D6D1]'
                      }`}
                    >
                      {b.is_active ? 'Active' : 'Inactive'}
                    </button>
                  </td>
                  <td className="p-4">
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => openEdit(b)}
                        className="p-2 border border-[#D8D6D1] hover:border-[#000000]"
                        aria-label="Edit brand"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          setDeleteError('');
                          setDeleteTarget(b);
                        }}
                        className="p-2 border border-[#D8D6D1] text-rose-700 hover:border-rose-600"
                        aria-label="Delete brand"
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

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-[#000000]/70 backdrop-blur-sm"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bg-[#F7F7F5] max-w-md w-full border border-[#D8D6D1] p-8 relative space-y-5"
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
              {editing ? 'Edit Brand' : 'Add Brand'}
            </h2>
            {formError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {formError}
              </div>
            )}
            <form onSubmit={handleSave} className="space-y-3">
              <input
                type="text"
                placeholder="Brand Name *"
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
              <input
                type="text"
                placeholder="Slug *"
                value={form.slug}
                onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))}
                className="w-full px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs font-mono"
                required
              />
              <input
                type="url"
                placeholder="Logo URL (https://...)"
                value={form.logo_url}
                onChange={(e) => setForm((f) => ({ ...f, logo_url: e.target.value }))}
                className="w-full px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
              />
              <input
                type="url"
                placeholder="Website URL (https://...)"
                value={form.website_url}
                onChange={(e) => setForm((f) => ({ ...f, website_url: e.target.value }))}
                className="w-full px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
              />
              <textarea
                rows={2}
                placeholder="Description"
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                className="w-full px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
              />
              <label className="flex items-center gap-2 text-xs text-[#333333]">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
                />
                <span>Active</span>
              </label>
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
              Delete Brand
            </h2>
            <p className="text-xs text-[#333333]">
              Delete brand <strong>{deleteTarget.name}</strong>? Brands linked to products are
              blocked from deletion.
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
