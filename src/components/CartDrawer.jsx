import React from 'react';
import { X, Plus, Minus, Trash2, ShoppingBag, AlertCircle, ArrowRight } from 'lucide-react';
import { useCart } from '../context/CartContext';

export default function CartDrawer({ onCheckout, showToast }) {
  const {
    cart,
    cartLoading,
    cartError,
    cartOpen,
    setCartOpen,
    updateItemQuantity,
    removeItem,
    clearCart,
  } = useCart();

  if (!cartOpen) return null;

  const items = cart?.items || [];
  const hasUnavailable = items.some((it) => it.is_available === false);

  const handleQty = async (item, delta) => {
    const next = item.quantity + delta;
    if (next < 1) return;
    try {
      await updateItemQuantity(item.id, next);
    } catch (err) {
      showToast?.(err.message || 'Could not update quantity.', 'error');
    }
  };

  const handleRemove = async (itemId) => {
    try {
      await removeItem(itemId);
      showToast?.('Item removed from bag.', 'success');
    } catch (err) {
      showToast?.(err.message || 'Could not remove item.', 'error');
    }
  };

  const handleClear = async () => {
    try {
      await clearCart();
      showToast?.('Shopping bag cleared.', 'success');
    } catch (err) {
      showToast?.(err.message || 'Could not clear bag.', 'error');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#000000]/60 backdrop-blur-sm animate-fade-in"
      onClick={() => setCartOpen(false)}
    >
      <aside
        className="w-full max-w-md bg-[#F7F7F5] h-full border-l border-[#D8D6D1] flex flex-col"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Shopping Bag"
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#D8D6D1] flex items-center justify-between bg-[#EFEDE8]/50">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-4 h-4 text-[#000000]" />
            <h2 className="font-serif-editorial text-2xl font-light text-[#000000]">
              Shopping Bag ({cart?.item_count || 0})
            </h2>
          </div>
          <button
            onClick={() => setCartOpen(false)}
            className="p-2 text-[#777777] hover:text-[#000000]"
            aria-label="Close shopping bag"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Error banner */}
        {cartError && (
          <div className="mx-6 mt-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{cartError}</span>
          </div>
        )}

        {/* Items List */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center space-y-3 py-16">
              <ShoppingBag className="w-10 h-10 text-[#A3A3A3]" />
              <p className="font-serif-editorial text-2xl text-[#777777]">Your bag is empty</p>
              <p className="text-xs text-[#777777] max-w-xs">
                Explore the catalog and add products with your preferred size and color.
              </p>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                className={`p-4 border flex gap-4 bg-[#F7F7F5] ${
                  item.is_available === false ? 'border-rose-300 bg-rose-50/40' : 'border-[#D8D6D1]'
                }`}
              >
                <div className="w-20 h-24 bg-[#EFEDE8] shrink-0 overflow-hidden flex items-center justify-center">
                  {item.image ? (
                    <img
                      src={item.image}
                      alt={item.name}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  ) : (
                    <span className="text-[9px] uppercase text-[#777777]">No Image</span>
                  )}
                </div>

                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <div className="flex justify-between items-start gap-2">
                      <span className="text-[9px] uppercase tracking-widest text-[#777777] truncate">
                        {item.brand}
                      </span>
                      <button
                        disabled={cartLoading}
                        onClick={() => handleRemove(item.id)}
                        className="text-[#777777] hover:text-rose-700"
                        aria-label={`Remove ${item.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <h3 className="text-xs font-semibold text-[#000000] line-clamp-1 mt-0.5">
                      {item.name}
                    </h3>
                    {(item.size || item.color) && (
                      <p className="text-[10px] uppercase tracking-wider text-[#555555] mt-0.5">
                        {[item.size && `Size: ${item.size}`, item.color && `Color: ${item.color}`]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                    {item.availability_message && (
                      <p className="text-[10px] text-rose-700 font-semibold mt-1">
                        {item.availability_message}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between mt-3">
                    <div className="inline-flex items-center border border-[#D8D6D1] bg-[#EFEDE8]/40">
                      <button
                        disabled={cartLoading || item.quantity <= 1}
                        onClick={() => handleQty(item, -1)}
                        className="px-2 py-1 disabled:opacity-40"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="px-2.5 text-xs font-mono font-semibold">
                        {item.quantity}
                      </span>
                      <button
                        disabled={
                          cartLoading ||
                          item.quantity >= 20 ||
                          (item.available_stock !== null &&
                            item.available_stock !== undefined &&
                            item.quantity >= item.available_stock)
                        }
                        onClick={() => handleQty(item, 1)}
                        className="px-2 py-1 disabled:opacity-40"
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                    <span className="text-xs font-bold text-[#000000]">
                      ₹{Number(item.line_total || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer Totals & Checkout */}
        {items.length > 0 && (
          <div className="p-6 border-t border-[#D8D6D1] bg-[#EFEDE8]/50 space-y-4">
            <div className="space-y-1.5 text-xs text-[#333333]">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>₹{Number(cart.subtotal || 0).toLocaleString('en-IN')}</span>
              </div>
              {Number(cart.discount_amount || 0) > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Estimated Savings</span>
                  <span>-₹{Number(cart.discount_amount).toLocaleString('en-IN')}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Delivery</span>
                <span>
                  {Number(cart.shipping_charge || 0) === 0
                    ? 'FREE'
                    : `₹${Number(cart.shipping_charge).toLocaleString('en-IN')}`}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#D8D6D1] text-sm font-bold text-[#000000]">
                <span>Estimated Total</span>
                <span>₹{Number(cart.total_amount || 0).toLocaleString('en-IN')}</span>
              </div>
            </div>

            {Number(cart.shipping_charge || 0) > 0 && (
              <p className="text-[10px] text-[#777777]">
                Free delivery on orders above ₹{Number(cart.free_shipping_threshold || 1499).toLocaleString('en-IN')}.
              </p>
            )}

            <button
              disabled={cartLoading || hasUnavailable}
              onClick={() => {
                setCartOpen(false);
                onCheckout?.();
              }}
              className="w-full bg-[#000000] text-[#EFEDE8] py-4 text-xs uppercase tracking-[0.2em] font-bold hover:bg-[#333333] inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <span>{hasUnavailable ? 'Resolve Unavailable Items' : 'Proceed to Checkout'}</span>
              {!hasUnavailable && <ArrowRight className="w-4 h-4" />}
            </button>

            <button
              disabled={cartLoading}
              onClick={handleClear}
              className="w-full text-[10px] uppercase tracking-widest text-[#777777] hover:text-rose-700"
            >
              Clear Shopping Bag
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
