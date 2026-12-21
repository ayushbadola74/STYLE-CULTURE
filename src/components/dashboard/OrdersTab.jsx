import React, { useState, useEffect, useCallback } from 'react';
import { Package, AlertCircle, X, RotateCcw } from 'lucide-react';
import {
  cancelMyOrderApi,
  fetchMyOrders,
  requestOrderReturnApi,
} from '../../services/commerceApi';

const STATUS_BADGE = {
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  confirmed: 'bg-sky-50 text-sky-800 border-sky-200',
  processing: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  packed: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  shipped: 'bg-purple-50 text-purple-800 border-purple-200',
  out_for_delivery: 'bg-cyan-50 text-cyan-800 border-cyan-200',
  delivered: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  cancelled: 'bg-rose-50 text-rose-800 border-rose-200',
  returned: 'bg-[#EFEDE8] text-[#555555] border-[#D8D6D1]',
};

export default function OrdersTab({ showToast }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [returnReason, setReturnReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchMyOrders();
      setOrders(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Unable to load orders.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCancel = async (orderId) => {
    setActionBusy(true);
    try {
      const updated = await cancelMyOrderApi(orderId, 'Cancelled by customer.');
      setSelectedOrder(updated);
      showToast?.('Order cancelled and stock released.', 'success');
      load();
    } catch (err) {
      showToast?.(err.message || 'Unable to cancel order.', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const handleReturn = async (orderId) => {
    if (returnReason.trim().length < 5) {
      showToast?.('Please enter a short reason (at least 5 characters).', 'error');
      return;
    }
    setActionBusy(true);
    try {
      const updated = await requestOrderReturnApi(orderId, returnReason.trim());
      setSelectedOrder(updated);
      setReturnReason('');
      showToast?.('Return request submitted.', 'success');
      load();
    } catch (err) {
      showToast?.(err.message || 'Unable to submit return request.', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="space-y-6">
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
        <div className="p-16 text-center bg-[#EFEDE8]/30 border border-[#D8D6D1] space-y-3">
          <Package className="w-8 h-8 mx-auto text-[#777777]" />
          <p className="font-serif-editorial text-2xl text-[#777777]">No orders yet</p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <div
              key={order.id}
              className="p-6 border border-[#D8D6D1] bg-[#EFEDE8]/30 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4"
            >
              <div className="space-y-1 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold text-[#000000]">{order.order_number}</span>
                  <span
                    className={`px-2 py-0.5 text-[10px] uppercase tracking-wider font-bold border ${
                      STATUS_BADGE[order.status] || 'bg-[#EFEDE8] border-[#D8D6D1]'
                    }`}
                  >
                    {order.status.replace('_', ' ')}
                  </span>
                  <span className="text-[10px] uppercase tracking-wider text-[#555555]">
                    Payment: <strong>{order.payment_status}</strong>
                  </span>
                </div>
                <p className="text-[#555555]">
                  {order.items?.length || 0} item(s) · Placed{' '}
                  {new Date(order.created_at).toLocaleDateString('en-IN')}
                </p>
              </div>
              <div className="flex items-center gap-4">
                <span className="font-serif-editorial text-2xl font-bold text-[#000000]">
                  ₹{Number(order.total_amount).toLocaleString('en-IN')}
                </span>
                <button
                  onClick={() => setSelectedOrder(order)}
                  className="px-4 py-2 border border-[#000000] text-[10px] uppercase tracking-widest font-bold hover:bg-[#000000] hover:text-[#EFEDE8]"
                >
                  View Details
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-[#000000]/70 backdrop-blur-sm"
          onClick={() => setSelectedOrder(null)}
        >
          <div
            className="bg-[#F7F7F5] max-w-3xl w-full border border-[#D8D6D1] p-8 relative max-h-[90vh] overflow-y-auto space-y-6"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setSelectedOrder(null)}
              className="absolute top-4 right-4 p-2 text-[#777777] hover:text-[#000000]"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
            <div>
              <span className="text-[10px] uppercase tracking-widest text-[#777777]">Order Details</span>
              <h2 className="font-serif-editorial text-3xl font-light text-[#000000]">
                {selectedOrder.order_number}
              </h2>
              <p className="text-xs text-[#555555] mt-1">
                Status: <strong className="uppercase">{selectedOrder.status.replace('_', ' ')}</strong> ·
                Payment: <strong className="uppercase">{selectedOrder.payment_status}</strong>
              </p>
            </div>

            <div className="divide-y divide-[#D8D6D1] border border-[#D8D6D1] bg-[#EFEDE8]/20">
              {(selectedOrder.items || []).map((item) => (
                <div key={item.id} className="p-3 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-14 bg-[#D8D6D1] shrink-0 overflow-hidden">
                      {item.product_image_snapshot && (
                        <img
                          src={item.product_image_snapshot}
                          alt={item.product_name_snapshot}
                          className="w-full h-full object-cover"
                        />
                      )}
                    </div>
                    <div>
                      <p className="font-semibold text-[#000000]">{item.product_name_snapshot}</p>
                      <p className="text-[10px] text-[#777777] font-mono">
                        {item.product_sku_snapshot} ·{' '}
                        {[item.size, item.color].filter(Boolean).join(' / ')} · Qty {item.quantity}
                      </p>
                    </div>
                  </div>
                  <span className="font-bold">₹{Number(item.line_total).toLocaleString('en-IN')}</span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 border border-[#D8D6D1] bg-[#EFEDE8]/30 space-y-1">
                <span className="text-[10px] uppercase tracking-widest font-bold text-[#777777] block">
                  Delivery Address
                </span>
                <p>{selectedOrder.shipping_address}</p>
              </div>
              <div className="p-4 border border-[#D8D6D1] bg-[#EFEDE8]/30 space-y-1">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>₹{Number(selectedOrder.subtotal).toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between">
                  <span>Delivery</span>
                  <span>₹{Number(selectedOrder.shipping_charge).toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between font-bold text-sm pt-1 border-t border-[#D8D6D1]">
                  <span>Total</span>
                  <span>₹{Number(selectedOrder.total_amount).toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>

            {Array.isArray(selectedOrder.status_history) && selectedOrder.status_history.length > 0 && (
              <div className="space-y-2">
                <span className="text-[10px] uppercase tracking-widest font-bold text-[#777777] block">
                  Order Tracking History
                </span>
                <div className="border-l-2 border-[#000000] pl-4 space-y-2 text-xs">
                  {selectedOrder.status_history.map((h) => (
                    <div key={h.id}>
                      <span className="font-bold uppercase">{h.to_status.replace('_', ' ')}</span>{' '}
                      <span className="text-[10px] text-[#777777]">
                        · {new Date(h.created_at).toLocaleString('en-IN')}
                      </span>
                      {h.note && <p className="text-[#555555] text-[11px]">{h.note}</p>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-end justify-between gap-4 pt-3 border-t border-[#D8D6D1]">
              {['pending', 'confirmed', 'processing'].includes(selectedOrder.status) && (
                <button
                  disabled={actionBusy}
                  onClick={() => handleCancel(selectedOrder.id)}
                  className="px-5 py-2.5 bg-rose-700 text-white text-xs uppercase tracking-widest font-bold disabled:opacity-50"
                >
                  Cancel Order
                </button>
              )}

              {selectedOrder.status === 'delivered' && !selectedOrder.return_requested_at && (
                <div className="flex flex-wrap items-center gap-2 flex-1">
                  <input
                    placeholder="Reason for return..."
                    value={returnReason}
                    onChange={(e) => setReturnReason(e.target.value)}
                    className="flex-1 min-w-[200px] px-3 py-2 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
                  />
                  <button
                    disabled={actionBusy}
                    onClick={() => handleReturn(selectedOrder.id)}
                    className="px-4 py-2 border border-[#000000] text-xs uppercase tracking-widest font-bold inline-flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Request Return</span>
                  </button>
                </div>
              )}

              {selectedOrder.return_requested_at && (
                <p className="text-xs text-amber-800 font-semibold">
                  Return requested: {selectedOrder.return_reason}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
