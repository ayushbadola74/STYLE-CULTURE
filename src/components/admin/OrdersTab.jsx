import React, { useState, useEffect, useCallback } from 'react';
import { Search, RefreshCw, AlertCircle, X } from 'lucide-react';
import {
  cancelAdminOrder,
  listAdminOrders,
  updateAdminOrderStatus,
} from '../../services/adminOrdersApi';

const ORDER_STATUSES = [
  'pending',
  'confirmed',
  'processing',
  'packed',
  'shipped',
  'out_for_delivery',
  'delivered',
  'cancelled',
  'returned',
];

export default function OrdersTab({ showToast }) {
  const [orders, setOrders] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');

  const [selected, setSelected] = useState(null);
  const [nextStatus, setNextStatus] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await listAdminOrders({
        search,
        status: statusFilter,
        payment_status: paymentFilter,
        limit: 30,
        offset: 0,
      });
      setOrders(res?.items || []);
      setTotal(Number(res?.total ?? 0));
    } catch (err) {
      setError(err.message || 'Unable to load orders.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, paymentFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const openOrder = (o) => {
    setSelected(o);
    setNextStatus(o.status);
    setNote('');
  };

  const handleUpdateStatus = async () => {
    if (!selected || !nextStatus) return;
    setBusy(true);
    try {
      const updated = await updateAdminOrderStatus(selected.id, { status: nextStatus, note });
      setSelected(updated);
      setNote('');
      showToast?.('Order status updated.', 'success');
      load();
    } catch (err) {
      showToast?.(err.message || 'Update failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCancelOrder = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const updated = await cancelAdminOrder(selected.id, note || 'Cancelled by administrator.');
      setSelected(updated);
      setNote('');
      showToast?.('Order cancelled and inventory restored.', 'success');
      load();
    } catch (err) {
      showToast?.(err.message || 'Cancel failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 bg-[#EFEDE8]/40 p-5 border border-[#D8D6D1]">
        <div className="md:col-span-5 relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#777777]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order #, customer, email, payment ID..."
            className="w-full pl-9 pr-3 py-2.5 bg-[#F7F7F5] border border-[#D8D6D1] text-xs"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="md:col-span-3 px-3 py-2.5 bg-[#F7F7F5] border border-[#D8D6D1] text-xs"
        >
          <option value="all">All Order Statuses</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replace('_', ' ').toUpperCase()}
            </option>
          ))}
        </select>
        <select
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value)}
          className="md:col-span-2 px-3 py-2.5 bg-[#F7F7F5] border border-[#D8D6D1] text-xs"
        >
          <option value="all">All Payments</option>
          {['pending', 'authorized', 'paid', 'failed', 'refunded'].map((s) => (
            <option key={s} value={s}>
              {s.toUpperCase()}
            </option>
          ))}
        </select>
        <button
          onClick={load}
          className="md:col-span-2 border border-[#D8D6D1] bg-[#F7F7F5] px-4 py-2.5 text-xs uppercase tracking-widest font-semibold hover:border-[#000000] inline-flex items-center justify-center gap-2"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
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
          Loading orders...
        </div>
      ) : orders.length === 0 ? (
        <div className="p-16 text-center border border-[#D8D6D1] bg-[#EFEDE8]/30 text-xs text-[#777777]">
          No customer orders match the selected filters ({total} total).
        </div>
      ) : (
        <div className="overflow-x-auto border border-[#D8D6D1] bg-[#F7F7F5]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#EFEDE8] border-b border-[#D8D6D1] text-[10px] uppercase tracking-widest text-[#777777]">
              <tr>
                <th className="p-4">Order #</th>
                <th className="p-4">Customer</th>
                <th className="p-4">Total</th>
                <th className="p-4">Order Status</th>
                <th className="p-4">Payment</th>
                <th className="p-4">Date</th>
                <th className="p-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D8D6D1]">
              {orders.map((o) => (
                <tr key={o.id} className="hover:bg-[#EFEDE8]/40">
                  <td className="p-4 font-mono font-bold">{o.order_number}</td>
                  <td className="p-4">
                    <div className="font-semibold text-[#000000]">{o.customer_name || '—'}</div>
                    <div className="text-[10px] text-[#777777]">{o.customer_email || ''}</div>
                  </td>
                  <td className="p-4 font-bold">₹{Number(o.total_amount).toLocaleString('en-IN')}</td>
                  <td className="p-4 uppercase text-[10px] font-bold">
                    {o.status.replace('_', ' ')}
                    {o.return_requested_at && (
                      <span className="ml-1 text-amber-700">(Return Req)</span>
                    )}
                  </td>
                  <td className="p-4 uppercase text-[10px]">{o.payment_status}</td>
                  <td className="p-4">{new Date(o.created_at).toLocaleDateString('en-IN')}</td>
                  <td className="p-4 text-right">
                    <button
                      onClick={() => openOrder(o)}
                      className="px-3 py-1.5 border border-[#000000] text-[10px] uppercase tracking-wider font-bold hover:bg-[#000000] hover:text-[#EFEDE8]"
                    >
                      Manage
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-[#000000]/70 backdrop-blur-sm"
          onClick={() => setSelected(null)}
        >
          <div
            className="bg-[#F7F7F5] max-w-3xl w-full border border-[#D8D6D1] p-8 relative max-h-[90vh] overflow-y-auto space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setSelected(null)}
              className="absolute top-4 right-4 p-2 text-[#777777] hover:text-[#000000]"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
            <div>
              <span className="text-[10px] uppercase tracking-widest text-[#777777]">
                Admin Order Management
              </span>
              <h2 className="font-serif-editorial text-3xl font-light text-[#000000]">
                {selected.order_number}
              </h2>
              <p className="text-xs text-[#555555]">
                Customer: {selected.customer_name} ({selected.customer_email}) · Payment:{' '}
                <strong className="uppercase">{selected.payment_status}</strong>{' '}
                {selected.razorpay_payment_id && `(${selected.razorpay_payment_id})`}
              </p>
            </div>

            <div className="divide-y divide-[#D8D6D1] border border-[#D8D6D1]">
              {(selected.items || []).map((it) => (
                <div key={it.id} className="p-3 flex justify-between text-xs">
                  <span>
                    <strong>{it.product_name_snapshot}</strong> ({it.product_sku_snapshot}) ·{' '}
                    {[it.size, it.color].filter(Boolean).join('/')} × {it.quantity}
                  </span>
                  <span className="font-bold">₹{Number(it.line_total).toLocaleString('en-IN')}</span>
                </div>
              ))}
            </div>

            <div className="p-4 border border-[#D8D6D1] bg-[#EFEDE8]/40 text-xs space-y-1">
              <strong className="uppercase text-[10px] text-[#777777] block">
                Shipping Address
              </strong>
              <p>{selected.shipping_address}</p>
              {selected.return_requested_at && (
                <p className="text-amber-800 font-semibold pt-2">
                  Return requested: {selected.return_reason}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2 border-t border-[#D8D6D1]">
              <select
                value={nextStatus}
                onChange={(e) => setNextStatus(e.target.value)}
                className="sm:col-span-4 px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
              >
                {ORDER_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s.replace('_', ' ').toUpperCase()}
                  </option>
                ))}
              </select>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Admin note (optional)"
                className="sm:col-span-5 px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
              />
              <button
                disabled={busy}
                onClick={handleUpdateStatus}
                className="sm:col-span-3 bg-[#000000] text-[#EFEDE8] py-2.5 text-xs uppercase tracking-widest font-bold disabled:opacity-50"
              >
                Update
              </button>
            </div>

            {['pending', 'confirmed', 'processing', 'packed'].includes(selected.status) && (
              <div className="flex justify-end">
                <button
                  disabled={busy}
                  onClick={handleCancelOrder}
                  className="px-5 py-2 bg-rose-700 text-white text-xs uppercase tracking-widest font-bold disabled:opacity-50"
                >
                  Cancel & Restore Stock
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
