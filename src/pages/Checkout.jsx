import React, { useState, useEffect, useCallback } from 'react';
import {
  MapPin,
  Plus,
  CheckCircle2,
  AlertCircle,
  Lock,
  ShieldCheck,
  ArrowLeft,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import {
  createAddressApi,
  createCheckoutOrderApi,
  fetchAddresses,
  fetchPaymentConfig,
  reportPaymentFailureApi,
  verifyRazorpayPaymentApi,
} from '../services/commerceApi';

const EMPTY_ADDRESS = {
  full_name: '',
  phone: '',
  address_line: '',
  landmark: '',
  city: '',
  state: '',
  pincode: '',
  address_type: 'home',
  is_default: true,
};

function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function Checkout({ setActivePage, onOpenAuth, showToast }) {
  const { isAuthenticated, profile } = useAuth();
  const { cart, refreshCart } = useCart();

  const [step, setStep] = useState('address'); // address | summary | confirmed
  const [addresses, setAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState(null);
  const [showNewAddress, setShowNewAddress] = useState(false);
  const [addrForm, setAddrForm] = useState(EMPTY_ADDRESS);
  const [addrError, setAddrError] = useState('');
  const [savingAddr, setSavingAddr] = useState(false);

  const [paymentConfig, setPaymentConfig] = useState(null);
  const [notes, setNotes] = useState('');
  const [placingOrder, setPlacingOrder] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState(null);
  const [gatewayMessage, setGatewayMessage] = useState('');
  const [loadingInit, setLoadingInit] = useState(false);

  const loadCheckoutData = useCallback(async () => {
    if (!isAuthenticated || !profile) return;
    setLoadingInit(true);
    try {
      const [addrs, payCfg] = await Promise.all([
        fetchAddresses(),
        fetchPaymentConfig().catch(() => ({ configured: false, mode: 'test' })),
      ]);
      const list = Array.isArray(addrs) ? addrs : [];
      setAddresses(list);
      const def = list.find((a) => a.is_default) || list[0];
      if (def) setSelectedAddressId(def.id);
      else setShowNewAddress(true);
      setPaymentConfig(payCfg);
    } catch (err) {
      setCheckoutError(err.message || 'Unable to load checkout details.');
    } finally {
      setLoadingInit(false);
    }
  }, [isAuthenticated, profile]);

  useEffect(() => {
    loadCheckoutData();
  }, [loadCheckoutData]);

  const handleSaveAddress = async (e) => {
    e.preventDefault();
    setAddrError('');
    setSavingAddr(true);
    try {
      const created = await createAddressApi({
        ...addrForm,
        landmark: addrForm.landmark.trim() || null,
      });
      setAddresses((prev) => [created, ...prev]);
      setSelectedAddressId(created.id);
      setShowNewAddress(false);
      setAddrForm(EMPTY_ADDRESS);
      showToast?.('Delivery address saved.', 'success');
    } catch (err) {
      setAddrError(err.message || 'Please check address details.');
    } finally {
      setSavingAddr(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (!selectedAddressId) {
      setCheckoutError('Please select a delivery address.');
      return;
    }
    setCheckoutError('');
    setGatewayMessage('');
    setPlacingOrder(true);
    const idempotencyKey = `chk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

    try {
      const res = await createCheckoutOrderApi({
        address_id: selectedAddressId,
        notes: notes.trim() || null,
        idempotency_key: idempotencyKey,
      });

      const order = res.order;
      const rp = res.razorpay;
      await refreshCart();

      if (rp?.configured && rp?.razorpay_order_id && rp?.key_id) {
        const loaded = await loadRazorpayScript();
        if (!loaded) {
          setConfirmedOrder(order);
          setGatewayMessage('Unable to load Razorpay Checkout script. Complete payment from My Orders.');
          setStep('confirmed');
          return;
        }

        const rzp = new window.Razorpay({
          key: rp.key_id,
          amount: rp.amount_paise,
          currency: rp.currency || 'INR',
          name: 'STYLE CULTURE',
          description: `Order ${order.order_number} (${rp.mode.toUpperCase()} MODE)`,
          order_id: rp.razorpay_order_id,
          prefill: {
            name: profile?.name || '',
            email: profile?.email || '',
            contact: profile?.phone || '',
          },
          theme: { color: '#181818' },
          handler: async (response) => {
            try {
              const verified = await verifyRazorpayPaymentApi({
                order_id: order.id,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              });
              setConfirmedOrder(verified);
              setStep('confirmed');
              showToast?.('Payment verified and order confirmed!', 'success');
            } catch (err) {
              setConfirmedOrder(order);
              setGatewayMessage(err.message || 'Payment verification failed.');
              setStep('confirmed');
              showToast?.(err.message || 'Payment verification failed.', 'error');
            }
          },
          modal: {
            ondismiss: async () => {
              await reportPaymentFailureApi({
                order_id: order.id,
                razorpay_order_id: rp.razorpay_order_id,
                reason: 'Customer closed payment checkout.',
              }).catch(() => {});
              setCheckoutError('Payment was cancelled. Reserved stock has been released.');
            },
          },
        });
        rzp.open();
      } else {
        // Honest unconfigured state (never fakes payment success!)
        setConfirmedOrder(order);
        setGatewayMessage(
          rp?.message ||
            'Razorpay TEST credentials are not configured on the server yet. Order is recorded as pending payment.'
        );
        setStep('confirmed');
      }
    } catch (err) {
      setCheckoutError(err.message || 'Could not place order.');
    } finally {
      setPlacingOrder(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#F7F7F5] pt-40 pb-16 px-6">
        <div className="max-w-lg mx-auto bg-[#EFEDE8]/50 border border-[#D8D6D1] p-12 text-center space-y-5">
          <Lock className="w-8 h-8 mx-auto text-[#000000]" />
          <h1 className="font-serif-editorial text-4xl font-light text-[#000000]">
            Sign In to Checkout
          </h1>
          <p className="text-xs text-[#777777]">
            Your guest bag items will automatically merge into your account when you sign in.
          </p>
          <button
            onClick={() => onOpenAuth?.('login')}
            className="bg-[#000000] text-[#EFEDE8] px-8 py-4 text-xs uppercase tracking-[0.2em] font-bold hover:bg-[#333333]"
          >
            SIGN IN
          </button>
        </div>
      </div>
    );
  }

  if (step === 'confirmed' && confirmedOrder) {
    return (
      <div className="min-h-screen bg-[#F7F7F5] pt-36 pb-16 px-6">
        <div className="max-w-2xl mx-auto bg-[#EFEDE8]/40 border border-[#D8D6D1] p-10 space-y-6">
          <div className="text-center space-y-3">
            <CheckCircle2 className="w-12 h-12 mx-auto text-emerald-700" />
            <span className="text-[10px] uppercase tracking-[0.3em] text-[#777777] font-semibold block">
              {confirmedOrder.payment_status === 'paid' ? 'ORDER CONFIRMED' : 'ORDER RECORDED'}
            </span>
            <h1 className="font-serif-editorial text-4xl font-light text-[#000000]">
              {confirmedOrder.order_number}
            </h1>
            <p className="text-xs text-[#555555]">
              Status: <strong className="uppercase">{confirmedOrder.status}</strong> · Payment:{' '}
              <strong className="uppercase">{confirmedOrder.payment_status}</strong>
            </p>
          </div>

          {gatewayMessage && (
            <div className="p-4 bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{gatewayMessage}</span>
            </div>
          )}

          <div className="border-t border-b border-[#D8D6D1] py-4 space-y-2 text-xs">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>₹{Number(confirmedOrder.subtotal).toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between">
              <span>Delivery</span>
              <span>
                {Number(confirmedOrder.shipping_charge) === 0
                  ? 'FREE'
                  : `₹${Number(confirmedOrder.shipping_charge).toLocaleString('en-IN')}`}
              </span>
            </div>
            <div className="flex justify-between font-bold text-sm text-[#000000] pt-2 border-t border-[#D8D6D1]">
              <span>Total Amount</span>
              <span>₹{Number(confirmedOrder.total_amount).toLocaleString('en-IN')}</span>
            </div>
          </div>

          <div className="text-xs text-[#333333] space-y-1">
            <span className="text-[10px] uppercase tracking-widest font-bold text-[#777777] block">
              Delivery Address
            </span>
            <p>{confirmedOrder.shipping_address}</p>
          </div>

          <div className="flex flex-wrap gap-3 justify-center pt-2">
            <button
              onClick={() => setActivePage('dashboard', { tab: 'orders' })}
              className="bg-[#000000] text-[#EFEDE8] px-8 py-3.5 text-xs uppercase tracking-widest font-bold"
            >
              View My Orders
            </button>
            <button
              onClick={() => setActivePage('catalog')}
              className="border border-[#000000] text-[#000000] px-8 py-3.5 text-xs uppercase tracking-widest font-bold"
            >
              Continue Shopping
            </button>
          </div>
        </div>
      </div>
    );
  }

  const items = cart?.items || [];
  const selectedAddress = addresses.find((a) => a.id === selectedAddressId) || null;

  return (
    <div className="min-h-screen bg-[#F7F7F5] pt-36 pb-16 px-6">
      <div className="max-w-6xl mx-auto space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#D8D6D1] pb-6">
          <div>
            <span className="text-[10px] uppercase tracking-[0.3em] text-[#777777] font-semibold">
              SECURE CHECKOUT
            </span>
            <h1 className="font-serif-editorial text-4xl md:text-5xl font-light text-[#000000]">
              Checkout
            </h1>
          </div>
          <button
            onClick={() => setActivePage('catalog')}
            className="text-xs uppercase tracking-widest text-[#777777] hover:text-[#000000] inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Catalog</span>
          </button>
        </div>

        {/* Step Indicator */}
        <div className="flex gap-6 text-[10px] uppercase tracking-widest font-bold">
          <span className={step === 'address' ? 'text-[#000000] underline underline-offset-4' : 'text-[#777777]'}>
            1. Delivery Address
          </span>
          <span className={step === 'summary' ? 'text-[#000000] underline underline-offset-4' : 'text-[#777777]'}>
            2. Summary & Payment
          </span>
          <span className="text-[#777777]">3. Confirmation</span>
        </div>

        {checkoutError && (
          <div className="p-4 bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{checkoutError}</span>
          </div>
        )}

        {items.length === 0 ? (
          <div className="p-16 text-center bg-[#EFEDE8]/30 border border-[#D8D6D1] space-y-4">
            <p className="font-serif-editorial text-3xl text-[#777777]">Your bag is empty</p>
            <button
              onClick={() => setActivePage('catalog')}
              className="bg-[#000000] text-[#EFEDE8] px-8 py-3.5 text-xs uppercase tracking-widest font-bold"
            >
              Browse Products
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Left column */}
            <div className="lg:col-span-7 space-y-6">
              {loadingInit ? (
                <div className="p-12 text-center border border-[#D8D6D1] text-xs uppercase tracking-widest text-[#777777]">
                  <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2" />
                  Loading checkout...
                </div>
              ) : step === 'address' ? (
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <h2 className="text-xs uppercase tracking-widest font-bold text-[#000000] flex items-center gap-2">
                      <MapPin className="w-4 h-4" />
                      <span>Select Delivery Address</span>
                    </h2>
                    <button
                      onClick={() => setShowNewAddress((prev) => !prev)}
                      className="text-xs uppercase tracking-wider font-bold text-[#000000] inline-flex items-center gap-1 hover:underline"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{showNewAddress ? 'Cancel' : 'Add New'}</span>
                    </button>
                  </div>

                  {addresses.map((addr) => (
                    <label
                      key={addr.id}
                      className={`block p-5 border cursor-pointer transition-colors ${
                        selectedAddressId === addr.id
                          ? 'border-2 border-[#000000] bg-[#EFEDE8]/60'
                          : 'border-[#D8D6D1] bg-[#F7F7F5] hover:border-[#000000]'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="radio"
                          name="delivery_address"
                          checked={selectedAddressId === addr.id}
                          onChange={() => setSelectedAddressId(addr.id)}
                          className="mt-1 accent-[#000000]"
                        />
                        <div className="text-xs space-y-1">
                          <div className="flex items-center gap-2">
                            <strong className="text-[#000000]">{addr.full_name}</strong>
                            <span className="px-1.5 py-0.5 text-[9px] uppercase border border-[#D8D6D1] bg-[#F7F7F5]">
                              {addr.address_type}
                            </span>
                            {addr.is_default && (
                              <span className="text-[9px] uppercase font-bold text-emerald-700">
                                Default
                              </span>
                            )}
                          </div>
                          <p className="text-[#333333]">
                            {addr.address_line}
                            {addr.landmark ? `, Near ${addr.landmark}` : ''}
                          </p>
                          <p className="text-[#555555]">
                            {addr.city}, {addr.state} — {addr.pincode} · {addr.phone}
                          </p>
                        </div>
                      </div>
                    </label>
                  ))}

                  {showNewAddress && (
                    <form
                      onSubmit={handleSaveAddress}
                      className="p-6 bg-[#EFEDE8]/50 border border-[#D8D6D1] space-y-3"
                    >
                      <h3 className="text-xs uppercase tracking-widest font-bold">New Address</h3>
                      {addrError && (
                        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                          {addrError}
                        </div>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          required
                          placeholder="Full Name *"
                          value={addrForm.full_name}
                          onChange={(e) => setAddrForm((f) => ({ ...f, full_name: e.target.value }))}
                          className="px-3 py-2.5 bg-[#F7F7F5] border border-[#D8D6D1] text-xs"
                        />
                        <input
                          required
                          placeholder="10-digit Phone *"
                          value={addrForm.phone}
                          onChange={(e) => setAddrForm((f) => ({ ...f, phone: e.target.value }))}
                          className="px-3 py-2.5 bg-[#F7F7F5] border border-[#D8D6D1] text-xs"
                        />
                        <input
                          required
                          placeholder="House / Street / Locality *"
                          value={addrForm.address_line}
                          onChange={(e) =>
                            setAddrForm((f) => ({ ...f, address_line: e.target.value }))
                          }
                          className="px-3 py-2.5 bg-[#F7F7F5] border border-[#D8D6D1] text-xs sm:col-span-2"
                        />
                        <input
                          placeholder="Landmark (optional)"
                          value={addrForm.landmark}
                          onChange={(e) => setAddrForm((f) => ({ ...f, landmark: e.target.value }))}
                          className="px-3 py-2.5 bg-[#F7F7F5] border border-[#D8D6D1] text-xs"
                        />
                        <input
                          required
                          placeholder="PIN Code (6 digits) *"
                          maxLength={6}
                          value={addrForm.pincode}
                          onChange={(e) => setAddrForm((f) => ({ ...f, pincode: e.target.value }))}
                          className="px-3 py-2.5 bg-[#F7F7F5] border border-[#D8D6D1] text-xs"
                        />
                        <input
                          required
                          placeholder="City *"
                          value={addrForm.city}
                          onChange={(e) => setAddrForm((f) => ({ ...f, city: e.target.value }))}
                          className="px-3 py-2.5 bg-[#F7F7F5] border border-[#D8D6D1] text-xs"
                        />
                        <input
                          required
                          placeholder="State *"
                          value={addrForm.state}
                          onChange={(e) => setAddrForm((f) => ({ ...f, state: e.target.value }))}
                          className="px-3 py-2.5 bg-[#F7F7F5] border border-[#D8D6D1] text-xs"
                        />
                        <select
                          value={addrForm.address_type}
                          onChange={(e) =>
                            setAddrForm((f) => ({ ...f, address_type: e.target.value }))
                          }
                          className="px-3 py-2.5 bg-[#F7F7F5] border border-[#D8D6D1] text-xs"
                        >
                          <option value="home">Home</option>
                          <option value="work">Work</option>
                          <option value="other">Other</option>
                        </select>
                      </div>
                      <button
                        type="submit"
                        disabled={savingAddr}
                        className="bg-[#000000] text-[#EFEDE8] px-6 py-2.5 text-xs uppercase tracking-widest font-bold disabled:opacity-50"
                      >
                        {savingAddr ? 'Saving...' : 'Save Address'}
                      </button>
                    </form>
                  )}

                  <button
                    disabled={!selectedAddressId}
                    onClick={() => setStep('summary')}
                    className="w-full bg-[#000000] text-[#EFEDE8] py-4 text-xs uppercase tracking-[0.2em] font-bold inline-flex items-center justify-center gap-2 disabled:opacity-40"
                  >
                    <span>Continue to Order Summary</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="p-5 border border-[#D8D6D1] bg-[#EFEDE8]/40 space-y-2 text-xs">
                    <div className="flex justify-between items-center">
                      <span className="text-[10px] uppercase tracking-widest font-bold text-[#777777]">
                        Delivering To
                      </span>
                      <button
                        onClick={() => setStep('address')}
                        className="underline text-[10px] uppercase font-bold"
                      >
                        Change
                      </button>
                    </div>
                    {selectedAddress && (
                      <>
                        <p className="font-bold text-[#000000]">{selectedAddress.full_name}</p>
                        <p>
                          {selectedAddress.address_line}
                          {selectedAddress.landmark ? `, Near ${selectedAddress.landmark}` : ''}
                        </p>
                        <p>
                          {selectedAddress.city}, {selectedAddress.state} —{' '}
                          {selectedAddress.pincode} · {selectedAddress.phone}
                        </p>
                      </>
                    )}
                  </div>

                  <div className="space-y-2">
                    <label className="text-[10px] uppercase tracking-widest font-bold text-[#777777] block">
                      Order Notes (Optional)
                    </label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Delivery instructions..."
                      className="w-full px-3 py-2.5 bg-[#EFEDE8]/40 border border-[#D8D6D1] text-xs"
                    />
                  </div>

                  <div className="p-5 border border-[#D8D6D1] bg-[#181818] text-[#EFEDE8] space-y-2 text-xs">
                    <div className="flex items-center gap-2 font-bold uppercase tracking-widest text-[10px] text-amber-400">
                      <ShieldCheck className="w-4 h-4" />
                      <span>
                        Razorpay Payment ({(paymentConfig?.mode || 'test').toUpperCase()} Mode)
                      </span>
                    </div>
                    <p className="text-[#D8D6D1] leading-relaxed">
                      {paymentConfig?.configured
                        ? 'Prices and signatures are verified strictly on the server before confirming your order.'
                        : 'Razorpay TEST credentials are not yet configured on the server. Placing an order saves it safely as pending payment without processing any charge.'}
                    </p>
                  </div>

                  <button
                    disabled={placingOrder}
                    onClick={handlePlaceOrder}
                    className="w-full bg-[#000000] text-[#EFEDE8] py-4 text-xs uppercase tracking-[0.2em] font-bold hover:bg-[#333333] disabled:opacity-50"
                  >
                    {placingOrder
                      ? 'PROCESSING ORDER...'
                      : paymentConfig?.configured
                      ? `Pay ₹${Number(cart.total_amount).toLocaleString('en-IN')} with Razorpay`
                      : `Place Order (Pending Payment) · ₹${Number(cart.total_amount).toLocaleString('en-IN')}`}
                  </button>
                </div>
              )}
            </div>

            {/* Right column: Order Summary */}
            <aside className="lg:col-span-5 h-fit border border-[#D8D6D1] bg-[#EFEDE8]/40 p-6 space-y-5">
              <h2 className="font-serif-editorial text-2xl font-light text-[#000000]">
                Order Summary ({cart.item_count})
              </h2>
              <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                {items.map((it) => (
                  <div key={it.id} className="flex gap-3 text-xs">
                    <div className="w-12 h-14 bg-[#D8D6D1] shrink-0 overflow-hidden">
                      {it.image && (
                        <img src={it.image} alt={it.name} className="w-full h-full object-cover" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-[#000000] line-clamp-1">{it.name}</p>
                      <p className="text-[10px] text-[#777777]">
                        {[it.size, it.color, `Qty ${it.quantity}`].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <span className="font-bold whitespace-nowrap">
                      ₹{Number(it.line_total).toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>
              <div className="border-t border-[#D8D6D1] pt-4 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>₹{Number(cart.subtotal).toLocaleString('en-IN')}</span>
                </div>
                {Number(cart.discount_amount) > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Savings</span>
                    <span>-₹{Number(cart.discount_amount).toLocaleString('en-IN')}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Delivery</span>
                  <span>
                    {Number(cart.shipping_charge) === 0
                      ? 'FREE'
                      : `₹${Number(cart.shipping_charge).toLocaleString('en-IN')}`}
                  </span>
                </div>
                <div className="flex justify-between font-bold text-sm text-[#000000] pt-2 border-t border-[#D8D6D1]">
                  <span>Total Payable</span>
                  <span>₹{Number(cart.total_amount).toLocaleString('en-IN')}</span>
                </div>
              </div>
              <p className="text-[10px] text-[#777777]">
                All prices, discounts, and totals are recalculated and validated server-side.
              </p>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
