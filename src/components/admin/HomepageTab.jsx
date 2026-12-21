import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Edit3, Trash2, X, AlertCircle } from 'lucide-react';
import {
  listAdminHomepageSections,
  createAdminHomepageSection,
  updateAdminHomepageSection,
  toggleAdminHomepageSection,
  deleteAdminHomepageSection,
  listAdminCollections,
} from '../../services/adminMarketplaceApi';

const SECTION_TYPES = [
  { value: 'banner', label: 'Promotional Banner' },
  { value: 'featured_collections', label: 'Featured Collections' },
  { value: 'new_arrivals', label: 'New Arrivals' },
  { value: 'trending', label: 'Trending Products' },
  { value: 'best_sellers', label: 'Best Sellers' },
  { value: 'recommended', label: 'Recommended Products' },
  { value: 'collection', label: 'Specific Collection Row' },
];

const EMPTY_FORM = {
  key: '',
  title: '',
  subtitle: '',
  section_type: 'new_arrivals',
  collection_id: '',
  banner_image_url: '',
  cta_label: '',
  cta_target: 'catalog',
  display_order: '0',
  item_limit: '8',
  is_active: true,
};

export default function HomepageTab({ showToast }) {
  const [sections, setSections] = useState([]);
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

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [secs, colls] = await Promise.all([
        listAdminHomepageSections(),
        listAdminCollections(),
      ]);
      setSections(Array.isArray(secs) ? secs : []);
      setCollections(Array.isArray(colls) ? colls : []);
    } catch (err) {
      setError(err.message || 'Unable to load homepage sections.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (sec) => {
    setEditing(sec);
    setForm({
      key: sec.key || '',
      title: sec.title || '',
      subtitle: sec.subtitle || '',
      section_type: sec.section_type || 'new_arrivals',
      collection_id: sec.collection_id ? String(sec.collection_id) : '',
      banner_image_url: sec.banner_image_url || '',
      cta_label: sec.cta_label || '',
      cta_target: sec.cta_target || '',
      display_order: String(sec.display_order ?? 0),
      item_limit: String(sec.item_limit ?? 8),
      is_active: Boolean(sec.is_active),
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!form.title.trim() || (!editing && !form.key.trim())) {
      setFormError('Section key and title are required.');
      return;
    }
    const basePayload = {
      title: form.title.trim(),
      subtitle: form.subtitle.trim() || null,
      section_type: form.section_type,
      collection_id:
        form.section_type === 'collection' && form.collection_id
          ? Number(form.collection_id)
          : null,
      banner_image_url: form.banner_image_url.trim() || null,
      cta_label: form.cta_label.trim() || null,
      cta_target: form.cta_target.trim() || null,
      display_order: Math.max(0, Number(form.display_order) || 0),
      item_limit: Math.min(24, Math.max(1, Number(form.item_limit) || 8)),
      is_active: Boolean(form.is_active),
    };
    setSaving(true);
    try {
      if (editing) {
        await updateAdminHomepageSection(editing.id, basePayload);
        showToast?.('Homepage section updated.', 'success');
      } else {
        await createAdminHomepageSection({
          ...basePayload,
          key: form.key.trim().toLowerCase(),
        });
        showToast?.('Homepage section created.', 'success');
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      setFormError(err.message || 'Failed to save section.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (sec) => {
    try {
      await toggleAdminHomepageSection(sec.id, !sec.is_active);
      showToast?.(sec.is_active ? 'Section hidden.' : 'Section activated.', 'success');
      loadData();
    } catch (err) {
      showToast?.(err.message || 'Failed to update section.', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await deleteAdminHomepageSection(deleteTarget.id);
      showToast?.('Homepage section deleted.', 'success');
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      setDeleteError(err.message || 'Deletion failed.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-4">
        <p className="text-xs text-[#777777]">
          Configure promotional banners, featured collections, new arrivals, trending, and best
          seller sections. When empty, the storefront automatically derives live sections from
          PostgreSQL.
        </p>
        <button
          onClick={openCreate}
          className="bg-[#000000] text-[#EFEDE8] px-5 py-2.5 text-xs uppercase tracking-widest font-bold inline-flex items-center gap-2 hover:bg-[#333333]"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Section</span>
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
          Loading homepage sections...
        </div>
      ) : sections.length === 0 ? (
        <div className="p-16 text-center border border-[#D8D6D1] bg-[#EFEDE8]/30 space-y-3">
          <p className="font-serif-editorial text-2xl text-[#777777]">
            Using automatic storefront sections
          </p>
          <p className="text-xs text-[#777777]">
            Add custom sections to override titles, banners, ordering, and collection rows.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto border border-[#D8D6D1] bg-[#F7F7F5]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#EFEDE8] border-b border-[#D8D6D1] text-[10px] uppercase tracking-widest text-[#777777]">
              <tr>
                <th className="p-4">Order</th>
                <th className="p-4">Key</th>
                <th className="p-4">Title</th>
                <th className="p-4">Type</th>
                <th className="p-4">Limit</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D8D6D1]">
              {sections.map((s) => (
                <tr key={s.id} className="hover:bg-[#EFEDE8]/40">
                  <td className="p-4 font-mono">{s.display_order}</td>
                  <td className="p-4 font-mono text-[11px]">{s.key}</td>
                  <td className="p-4 font-semibold text-[#000000]">{s.title}</td>
                  <td className="p-4 uppercase text-[10px]">{s.section_type}</td>
                  <td className="p-4">{s.item_limit}</td>
                  <td className="p-4">
                    <button
                      onClick={() => handleToggle(s)}
                      className={`px-2.5 py-1 text-[10px] uppercase tracking-wider font-bold border ${
                        s.is_active
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-[#EFEDE8] text-[#777777] border-[#D8D6D1]'
                      }`}
                    >
                      {s.is_active ? 'Active' : 'Hidden'}
                    </button>
                  </td>
                  <td className="p-4">
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => openEdit(s)}
                        className="p-2 border border-[#D8D6D1] hover:border-[#000000]"
                        aria-label="Edit section"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          setDeleteError('');
                          setDeleteTarget(s);
                        }}
                        className="p-2 border border-[#D8D6D1] text-rose-700 hover:border-rose-600"
                        aria-label="Delete section"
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
            className="bg-[#F7F7F5] max-w-lg w-full border border-[#D8D6D1] p-8 relative space-y-5 max-h-[90vh] overflow-y-auto"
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
              {editing ? 'Edit Homepage Section' : 'Add Homepage Section'}
            </h2>
            {formError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {formError}
              </div>
            )}
            <form onSubmit={handleSave} className="space-y-3">
              {!editing && (
                <input
                  type="text"
                  placeholder="Unique Key (e.g. summer-banner) *"
                  value={form.key}
                  onChange={(e) => setForm((f) => ({ ...f, key: e.target.value }))}
                  className="w-full px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs font-mono"
                  required
                />
              )}
              <input
                type="text"
                placeholder="Section Title *"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                className="w-full px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                required
              />
              <input
                type="text"
                placeholder="Subtitle / Kicker"
                value={form.subtitle}
                onChange={(e) => setForm((f) => ({ ...f, subtitle: e.target.value }))}
                className="w-full px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
              />
              <select
                value={form.section_type}
                onChange={(e) => setForm((f) => ({ ...f, section_type: e.target.value }))}
                className="w-full px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
              >
                {SECTION_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
              {form.section_type === 'collection' && (
                <select
                  value={form.collection_id}
                  onChange={(e) => setForm((f) => ({ ...f, collection_id: e.target.value }))}
                  className="w-full px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                >
                  <option value="">Select Collection...</option>
                  {collections.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
              <input
                type="url"
                placeholder="Banner Image URL (https://...)"
                value={form.banner_image_url}
                onChange={(e) => setForm((f) => ({ ...f, banner_image_url: e.target.value }))}
                className="w-full px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="CTA Label"
                  value={form.cta_label}
                  onChange={(e) => setForm((f) => ({ ...f, cta_label: e.target.value }))}
                  className="w-full px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                />
                <input
                  type="text"
                  placeholder="CTA Target (catalog / explore / collection:slug)"
                  value={form.cta_target}
                  onChange={(e) => setForm((f) => ({ ...f, cta_target: e.target.value }))}
                  className="w-full px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  min="0"
                  placeholder="Display Order"
                  value={form.display_order}
                  onChange={(e) => setForm((f) => ({ ...f, display_order: e.target.value }))}
                  className="w-full px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                />
                <input
                  type="number"
                  min="1"
                  max="24"
                  placeholder="Item Limit (1–24)"
                  value={form.item_limit}
                  onChange={(e) => setForm((f) => ({ ...f, item_limit: e.target.value }))}
                  className="w-full px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-[#333333]">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
                />
                <span>Active (visible on homepage)</span>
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
              Delete Homepage Section
            </h2>
            <p className="text-xs text-[#333333]">
              Delete section <strong>{deleteTarget.title}</strong>?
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
