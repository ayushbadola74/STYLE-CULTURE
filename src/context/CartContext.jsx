import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import {
  addCartItemApi,
  clearCartApi,
  fetchCart,
  mergeGuestCartApi,
  removeCartItemApi,
  updateCartItemApi,
} from '../services/commerceApi';

const GUEST_CART_KEY = 'styleculture_guest_cart_v1';
const FREE_SHIPPING_THRESHOLD = 1499;
const STANDARD_SHIPPING_FEE = 99;

const CartContext = createContext(null);

function readGuestCart() {
  try {
    const raw = localStorage.getItem(GUEST_CART_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeGuestCart(items) {
  try {
    localStorage.setItem(GUEST_CART_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

function buildGuestSummary(items) {
  let subtotal = 0;
  let mrpTotal = 0;
  let itemCount = 0;
  const formatted = items.map((it) => {
    const unit = Number(it.unit_price || 0);
    const disc = Number(it.discount_percentage || 0);
    const orig = disc > 0 && disc < 100 ? Math.round((unit / (1 - disc / 100)) * 100) / 100 : unit;
    const line = Math.round(unit * it.quantity * 100) / 100;
    subtotal += line;
    mrpTotal += orig * it.quantity;
    itemCount += it.quantity;
    return {
      ...it,
      unit_price: unit,
      original_unit_price: orig,
      line_total: line,
      is_available: true,
      availability_message: null,
    };
  });
  const shipping = subtotal === 0 || subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING_FEE;
  return {
    items: formatted,
    item_count: itemCount,
    subtotal: Math.round(subtotal * 100) / 100,
    discount_amount: Math.max(0, Math.round((mrpTotal - subtotal) * 100) / 100),
    shipping_charge: shipping,
    total_amount: Math.round((subtotal + shipping) * 100) / 100,
    free_shipping_threshold: FREE_SHIPPING_THRESHOLD,
    currency: 'INR',
  };
}

export function CartProvider({ children }) {
  const { isAuthenticated, profile } = useAuth();
  const [guestItems, setGuestItems] = useState(readGuestCart);
  const [serverCart, setServerCart] = useState(null);
  const [cartLoading, setCartLoading] = useState(false);
  const [cartError, setCartError] = useState('');
  const [cartOpen, setCartOpen] = useState(false);

  const syncWithServer = useCallback(async () => {
    if (!isAuthenticated || !profile) return;
    setCartLoading(true);
    setCartError('');
    try {
      const pendingGuest = readGuestCart();
      if (pendingGuest.length > 0) {
        const mergePayload = pendingGuest.map((g) => ({
          product_id: Number(g.product_id),
          variant_id: g.variant_id ? Number(g.variant_id) : null,
          size: g.size || null,
          color: g.color || null,
          quantity: Number(g.quantity || 1),
        }));
        const merged = await mergeGuestCartApi(mergePayload);
        setServerCart(merged);
        setGuestItems([]);
        writeGuestCart([]);
      } else {
        const data = await fetchCart();
        setServerCart(data);
      }
    } catch (err) {
      setCartError(err.message || 'Unable to sync cart.');
    } finally {
      setCartLoading(false);
    }
  }, [isAuthenticated, profile]);

  useEffect(() => {
    if (isAuthenticated && profile) {
      syncWithServer();
    } else if (!isAuthenticated) {
      setServerCart(null);
      setCartError('');
    }
  }, [isAuthenticated, profile, syncWithServer]);

  const cart = isAuthenticated && serverCart ? serverCart : buildGuestSummary(guestItems);

  const addItem = useCallback(
    async ({ product, variant = null, size = null, color = null, quantity = 1 }) => {
      setCartError('');
      const chosenSize = size || variant?.size || null;
      const chosenColor = color || variant?.color || product?.color || null;

      if (isAuthenticated && profile) {
        setCartLoading(true);
        try {
          const updated = await addCartItemApi({
            product_id: Number(product.id),
            variant_id: variant?.id ? Number(variant.id) : null,
            size: chosenSize,
            color: chosenColor,
            quantity,
          });
          setServerCart(updated);
          return updated;
        } catch (err) {
          setCartError(err.message || 'Unable to add item to bag.');
          throw err;
        } finally {
          setCartLoading(false);
        }
      }

      // Guest localStorage cart (revalidated strictly on server after login/checkout)
      const key = `${product.id}|${variant?.id || 0}|${(chosenSize || '').toLowerCase()}|${(chosenColor || '').toLowerCase()}`;
      const stock =
        variant?.stock_quantity !== undefined
          ? Number(variant.stock_quantity)
          : product?.stock !== null && product?.stock !== undefined
          ? Number(product.stock)
          : null;

      setGuestItems((prev) => {
        const existing = prev.find((it) => it.id === key);
        const nextQty = (existing?.quantity || 0) + quantity;
        if (stock !== null && stock <= 0) {
          throw new Error(`${product.name} is currently out of stock.`);
        }
        if (stock !== null && nextQty > stock) {
          throw new Error(`Only ${stock} unit(s) available for ${product.name}.`);
        }
        const next = existing
          ? prev.map((it) => (it.id === key ? { ...it, quantity: Math.min(20, nextQty) } : it))
          : [
              ...prev,
              {
                id: key,
                product_id: Number(product.id),
                variant_id: variant?.id ? Number(variant.id) : null,
                sku: variant?.sku || product.sku,
                name: product.name,
                brand: product.brand,
                image: product.image || null,
                size: chosenSize,
                color: chosenColor,
                unit_price: Number(variant?.price ?? product.price ?? 0),
                discount_percentage: Number(
                  variant?.discount_percentage ?? product.discountPercentage ?? 0
                ),
                available_stock: stock,
                quantity: Math.min(20, quantity),
              },
            ];
        writeGuestCart(next);
        return next;
      });
      return null;
    },
    [isAuthenticated, profile]
  );

  const updateItemQuantity = useCallback(
    async (itemId, nextQty) => {
      setCartError('');
      if (isAuthenticated && profile) {
        setCartLoading(true);
        try {
          const updated = await updateCartItemApi(itemId, nextQty);
          setServerCart(updated);
          return updated;
        } catch (err) {
          setCartError(err.message || 'Unable to update quantity.');
          throw err;
        } finally {
          setCartLoading(false);
        }
      }

      setGuestItems((prev) => {
        const target = prev.find((it) => it.id === itemId);
        if (!target) return prev;
        if (target.available_stock !== null && target.available_stock !== undefined && nextQty > target.available_stock) {
          throw new Error(`Only ${target.available_stock} unit(s) available.`);
        }
        const next = prev.map((it) => (it.id === itemId ? { ...it, quantity: Math.max(1, Math.min(20, nextQty)) } : it));
        writeGuestCart(next);
        return next;
      });
      return null;
    },
    [isAuthenticated, profile]
  );

  const removeItem = useCallback(
    async (itemId) => {
      setCartError('');
      if (isAuthenticated && profile) {
        setCartLoading(true);
        try {
          const updated = await removeCartItemApi(itemId);
          setServerCart(updated);
          return updated;
        } catch (err) {
          setCartError(err.message || 'Unable to remove item.');
          throw err;
        } finally {
          setCartLoading(false);
        }
      }

      setGuestItems((prev) => {
        const next = prev.filter((it) => it.id !== itemId);
        writeGuestCart(next);
        return next;
      });
      return null;
    },
    [isAuthenticated, profile]
  );

  const clearCart = useCallback(async () => {
    setCartError('');
    if (isAuthenticated && profile) {
      setCartLoading(true);
      try {
        const updated = await clearCartApi();
        setServerCart(updated);
        return updated;
      } catch (err) {
        setCartError(err.message || 'Unable to clear cart.');
        throw err;
      } finally {
        setCartLoading(false);
      }
    }

    setGuestItems([]);
    writeGuestCart([]);
    return null;
  }, [isAuthenticated, profile]);

  const value = {
    cart,
    cartLoading,
    cartError,
    cartOpen,
    setCartOpen,
    addItem,
    updateItemQuantity,
    removeItem,
    clearCart,
    refreshCart: syncWithServer,
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside a CartProvider.');
  return ctx;
}
