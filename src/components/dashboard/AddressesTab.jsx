import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Edit3, Trash2, MapPin, AlertCircle, X } from 'lucide-react';
import {
  createAddressApi,
  deleteAddressApi,
  fetchAddresses,
  setDefaultAddressApi,
  updateAddressApi,
} from '../../services/commerceApi';

const EMPTY_FORM = {
  full_name: '',
  phone: '',
  address_line: '',
  landmark: '',
  city: '',
  state: '',
  pincode: '',
  address_type: 'home',
  is_default: false,
};

export default function AddressesTab({ showToast }) {
  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchAddresses();
      setAddresses(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Unable to load addresses.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (addr) => {
    setEditing(addr);
    setForm({
      full_name: addr.full_name || '',
      phone: addr.phone || '',
      address_line: addr.address_line || '',
      landmark: addr.landmark || '',
      city: addr.city || '',
      state: addr.state || '',
      pincode: addr.pincode || '',
      address_type: addr.address_type || 'home',
      is_default: Boolean(addr.is_default),
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    const payload = { ...form, landmark: form.landmark.trim() || null };
    try {
      if (editing) {
        await updateAddressApi(editing.id, payload);
        showToast?.('Address updated.', 'success');
      } else {
        await createAddressApi(payload);
        showToast?.('Address added.', 'success');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setFormError(err.message || 'Unable to save address.');
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (id) => {
    try {
      await setDefaultAddressApi(id);
      showToast?.('Default address updated.', 'success');
      load();
    } catch (err) {
      showToast?.(err.message || 'Failed to update default address.', 'error');
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteAddressApi(id);
      showToast?.('Address deleted.', 'success');
      load();
    } catch (err) {
      showToast?.(err.message || 'Failed to delete address.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <p className="text-xs text-[#777777]">Manage saved delivery addresses for faster checkout.</p>
        <button
          onClick={openCreate}
          className="bg-[#000000] text-[#EFEDE8] px-5 py-2.5 text-xs uppercase tracking-widest font-bold inline-flex items-center gap-2"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Address</span>
        </button>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="p-12 text-center border border-[#D8D6D1] text-xs uppercase tracking-widest text-[#777777]">
          Loading addresses...
        </div>
      ) : addresses.length === 0 ? (
        <div className="p-16 text-center bg-[#EFEDE8]/30 border border-[#D8D6D1] space-y-3">
          <MapPin className="w-8 h-8 mx-auto text-[#777777]" />
          <p className="font-serif-editorial text-2xl text-[#777777]">No saved addresses yet</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {addresses.map((addr) => (
            <div
              key={addr.id}
              className={`p-5 border bg-[#EFEDE8]/30 flex flex-col justify-between space-y-4 ${
                addr.is_default ? 'border-[#000000]' : 'border-[#D8D6D1]'
              }`}
            >
              <div className="text-xs space-y-1">
                <div className="flex items-center gap-2">
                  <strong className="text-[#000000]">{addr.full_name}</strong>
                  <span className="px-1.5 py-0.5 text-[9px] uppercase border border-[#D8D6D1] bg-[#F7F7F5]">
                    {addr.address_type}
                  </span>
                  {addr.is_default && (
                    <span className="text-[9px] uppercase font-bold text-emerald-700">Default</span>
                  )}
                </div>
                <p className="text-[#333333]">
                  {addr.address_line}
                  {addr.landmark ? `, Near ${addr.landmark}` : ''}
                </p>
                <p className="text-[#555555]">
                  {addr.city}, {addr.state} — {addr.pincode}
                </p>
                <p className="text-[#555555]">Phone: {addr.phone}</p>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-[#D8D6D1] text-[10px] uppercase tracking-wider font-bold">
                {!addr.is_default ? (
                  <button
                    onClick={() => handleSetDefault(addr.id)}
                    className="text-[#000000] hover:underline"
                  >
                    Set as Default
                  </button>
                ) : (
                  <span className="text-emerald-700">Primary Delivery</span>
                )}
                <div className="flex gap-2">
                  <button
                    onClick={() => openEdit(addr)}
                    className="p-1.5 border border-[#D8D6D1] hover:border-[#000000]"
                    aria-label="Edit address"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDelete(addr.id)}
                    className="p-1.5 border border-[#D8D6D1] text-rose-700 hover:border-rose-600"
                    aria-label="Delete address"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-[#000000]/70 backdrop-blur-sm"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bg-[#F7F7F5] max-w-lg w-full border border-[#D8D6D1] p-8 relative space-y-4"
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
              {editing ? 'Edit Address' : 'Add Delivery Address'}
            </h2>
            {formError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {formError}
              </div>
            )}
            <form onSubmit={handleSave} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  required
                  placeholder="Full Name *"
                  value={form.full_name}
                  onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
                  className="px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                />
                <input
                  required
                  placeholder="10-digit Mobile *"
                  value={form.phone}
                  onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                  className="px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                />
                <input
                  required
                  placeholder="Address Line *"
                  value={form.address_line}
                  onChange={(e) => setForm((f) => ({ ...f, address_line: e.target.value }))}
                  className="px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs sm:col-span-2"
                />
                <input
                  placeholder="Landmark (optional)"
                  value={form.landmark}
                  onChange={(e) => setForm((f) => ({ ...f, landmark: e.target.value }))}
                  className="px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                />
                <input
                  required
                  maxLength={6}
                  placeholder="PIN Code (6 digits) *"
                  value={form.pincode}
                  onChange={(e) => setForm((f) => ({ ...f, pincode: e.target.value }))}
                  className="px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                />
                <input
                  required
                  placeholder="City *"
                  value={form.city}
                  onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                  className="px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                />
                <input
                  required
                  placeholder="State *"
                  value={form.state}
                  onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))}
                  className="px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                />
                <select
                  value={form.address_type}
                  onChange={(e) => setForm((f) => ({ ...f, address_type: e.target.value }))}
                  className="px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                >
                  <option value="home">Home</option>
                  <option value="work">Work</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs text-[#333333]">
                <input
                  type="checkbox"
                  checked={form.is_default}
                  onChange={(e) => setForm((f) => ({ ...f, is_default: e.target.checked }))}
                />
                <span>Set as default delivery address</span>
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
                  {saving ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
