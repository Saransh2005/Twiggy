import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CheckCircle2,
  Clock,
  Minus,
  Plus,
  Share2,
  ShieldAlert,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { CartState, OrderPreviewUI, OrderStatus, OrderUI, RestaurantCardData } from '../types';

const ORDER_STEPS: OrderStatus[] = ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'];

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  cart: CartState;
  orders: OrderUI[];
  restaurants: RestaurantCardData[];
  token: string;
  onUpdateQty: (dishId: string, qty: number) => Promise<void>;
  onClearCart: () => Promise<void>;
  onOrderPlaced: (order: OrderUI) => void;
  onCancelOrder: (orderId: string) => Promise<void>;
}

export function CartDrawer({
  open,
  onClose,
  cart,
  orders,
  restaurants,
  token,
  onUpdateQty,
  onClearCart,
  onOrderPlaced,
  onCancelOrder,
}: CartDrawerProps) {
  const [preview, setPreview] = useState<OrderPreviewUI | null>(null);
  const [highValueAck, setHighValueAck] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [groupLink, setGroupLink] = useState<string | null>(null);

  const deliveryFee = cart.total_amount >= 299 || cart.total_amount === 0 ? 0 : 29;
  const grandTotal = cart.total_amount + deliveryFee;
  const restImg = restaurants.find((r) => r.id === cart.restaurant_id)?.image_url || null;

  async function handlePreviewOrder() {
    setError('');
    setLoading(true);
    setHighValueAck(false);
    try {
      const res = await fetch('/api/orders/preview', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Preview failed');
      setPreview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Preview failed');
    } finally {
      setLoading(false);
    }
  }

  async function handlePlaceOrder() {
    if (!preview) return;
    if (preview.requires_high_value_ack && !highValueAck) {
      setHighValueAck(true);
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          confirmation_id: preview.confirmation_id,
          high_value_confirmed: preview.requires_high_value_ack ? true : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Order failed');
      setPreview(null);
      setHighValueAck(false);
      onOrderPlaced(data.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Order failed');
    } finally {
      setLoading(false);
    }
  }

  async function createGroupLink() {
    const res = await fetch('/api/group-carts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ restaurant_id: cart.restaurant_id }),
    });
    if (res.ok) {
      const data = await res.json();
      setGroupLink(`${window.location.origin}${data.share_path}`);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/45 backdrop-blur-xs"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            className="relative z-10 w-full max-w-md bg-white h-full flex flex-col shadow-2xl"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5 font-display font-bold text-[#171717]">
                <ShoppingBag className="w-5 h-5 text-[#E63946]" />
                Your Cart
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={createGroupLink}
                  className="text-xs px-2.5 py-1.5 rounded-xl bg-[#F8F8F8] hover:bg-neutral-200/70 text-[#171717] font-medium flex items-center gap-1"
                >
                  <Share2 className="w-3.5 h-3.5" /> Group
                </button>
                {cart.items.length > 0 && (
                  <button
                    onClick={() => {
                      setPreview(null);
                      onClearCart();
                    }}
                    className="p-1.5 rounded-xl text-[#E63946] hover:bg-rose-50"
                    title="Clear cart"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  onClick={onClose}
                  aria-label="Close cart"
                  className="p-1.5 rounded-xl text-[#777777] hover:bg-neutral-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {groupLink && (
                <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 break-all">
                  Group Link: <span className="font-mono">{groupLink}</span>
                </div>
              )}

              {error && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-[#E63946]">
                  {error}
                </div>
              )}

              {cart.items.length === 0 ? (
                <div className="py-12 px-4 text-center space-y-3 border border-dashed border-neutral-200 rounded-3xl">
                  <ShoppingBag className="w-8 h-8 text-neutral-300 mx-auto" />
                  <div className="text-sm font-semibold text-[#171717]">Your cart is empty</div>
                  <p className="text-xs text-[#777777]">
                    Explore restaurants or ask Genie AI to build your meal.
                  </p>
                  <button
                    onClick={onClose}
                    className="px-4 py-2 rounded-xl bg-[#171717] text-white text-xs font-semibold"
                  >
                    Continue Shopping
                  </button>
                </div>
              ) : (
                <>
                  <div className="rounded-2xl border border-neutral-200 p-4 space-y-3.5">
                    <div className="text-xs font-bold uppercase tracking-wider text-[#E63946]">
                      {cart.restaurant_name}
                    </div>
                    {cart.items.map((item) => (
                      <motion.div
                        layout
                        key={item.id}
                        className="flex items-center justify-between gap-3 text-sm"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-10 h-10 rounded-xl overflow-hidden bg-rose-50 shrink-0">
                            {restImg && (
                              <img src={restImg} alt={item.dish_name} className="w-full h-full object-cover" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-xs text-[#171717] truncate">{item.dish_name}</div>
                            <div className="text-[11px] text-[#777777]">₹{item.price} each</div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={() => {
                              setPreview(null);
                              onUpdateQty(item.dish_id, item.quantity - 1);
                            }}
                            className="w-7 h-7 rounded-lg bg-[#F8F8F8] hover:bg-neutral-200 flex items-center justify-center text-[#171717]"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-5 text-center font-bold text-xs">{item.quantity}</span>
                          <button
                            onClick={() => {
                              setPreview(null);
                              onUpdateQty(item.dish_id, item.quantity + 1);
                            }}
                            className="w-7 h-7 rounded-lg bg-[#F8F8F8] hover:bg-neutral-200 flex items-center justify-center text-[#171717]"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </motion.div>
                    ))}
                  </div>

                  {/* Price Breakdown */}
                  <div className="rounded-2xl bg-[#F8F8F8] border border-neutral-200/80 p-4 space-y-2 text-xs">
                    <div className="font-bold text-[#171717] mb-1">Bill Details</div>
                    <div className="flex justify-between text-[#777777]">
                      <span>Item Total</span>
                      <span className="font-medium text-[#171717]">₹{cart.total_amount}</span>
                    </div>
                    <div className="flex justify-between text-[#777777]">
                      <span>Delivery Fee {cart.total_amount >= 299 ? '(Free above ₹299)' : ''}</span>
                      <span className={deliveryFee === 0 ? 'text-[#0F9F6E] font-bold' : 'text-[#171717]'}>
                        {deliveryFee === 0 ? 'FREE' : `₹${deliveryFee}`}
                      </span>
                    </div>
                    <div className="flex justify-between text-[#777777]">
                      <span>Estimated ETA</span>
                      <span className="font-medium text-[#171717]">{cart.estimated_eta_minutes} mins</span>
                    </div>
                    <div className="border-t border-neutral-200 pt-2.5 flex justify-between font-bold text-sm text-[#171717]">
                      <span>To Pay</span>
                      <span>₹{grandTotal}</span>
                    </div>
                  </div>

                  {/* Preview & Confirmation */}
                  {!preview ? (
                    <div className="flex gap-2">
                      <button
                        onClick={onClose}
                        className="px-4 py-3 rounded-2xl border border-neutral-200 text-xs font-semibold text-[#171717] hover:bg-neutral-50"
                      >
                        Continue
                      </button>
                      <button
                        disabled={loading}
                        onClick={handlePreviewOrder}
                        className="flex-1 py-3 rounded-2xl bg-[#E63946] hover:bg-[#d12f3b] text-white font-semibold text-sm transition cursor-pointer"
                      >
                        {loading ? 'Generating Preview...' : 'Proceed to Preview'}
                      </button>
                    </div>
                  ) : (
                    <div className="rounded-2xl border-2 border-[#0F9F6E] bg-emerald-50/50 p-4 space-y-3">
                      <div className="flex items-center gap-2 text-[#0F9F6E] font-bold text-xs">
                        <CheckCircle2 className="w-4 h-4" />
                        Order Preview Ready
                      </div>
                      <div className="text-xs text-neutral-700 space-y-1">
                        <div>
                          <strong>Deliver to:</strong> {preview.delivery_address}
                        </div>
                        <div>
                          <strong>Confirmation ID:</strong>{' '}
                          <code className="bg-white px-1.5 py-0.5 rounded border border-emerald-200">
                            {preview.confirmation_id}
                          </code>
                        </div>
                      </div>

                      {preview.requires_high_value_ack && (
                        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs flex items-start gap-2">
                          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                          <div>
                            Total ₹{preview.total_amount} exceeds ₹2,000.{' '}
                            {highValueAck
                              ? 'Click again below to confirm this high-value order.'
                              : 'Extra confirmation is required.'}
                          </div>
                        </div>
                      )}

                      <button
                        disabled={loading}
                        onClick={handlePlaceOrder}
                        className="w-full py-3 rounded-xl bg-[#0F9F6E] hover:bg-emerald-700 text-white font-semibold text-sm transition cursor-pointer"
                      >
                        {loading
                          ? 'Placing Order...'
                          : preview.requires_high_value_ack && !highValueAck
                          ? 'Acknowledge > ₹2,000 & Continue'
                          : `Confirm Order (₹${preview.total_amount})`}
                      </button>
                    </div>
                  )}
                </>
              )}

              {/* Live Order Tracking */}
              {orders.length > 0 && (
                <div className="space-y-3 pt-3 border-t border-neutral-200">
                  <div className="font-bold text-xs uppercase tracking-wider text-[#777777] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#E63946]" />
                    Live Order Tracking
                  </div>
                  {orders.slice(0, 3).map((order) => {
                    const currentIdx = ORDER_STEPS.indexOf(order.status);
                    return (
                      <div key={order.id} className="rounded-2xl border border-neutral-200 p-3.5 space-y-2.5 text-xs">
                        <div className="flex justify-between items-center">
                          <span className="font-mono font-bold text-[#171717]">{order.id}</span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              order.status === 'DELIVERED'
                                ? 'bg-emerald-100 text-[#0F9F6E]'
                                : order.status === 'CANCELLED'
                                ? 'bg-rose-100 text-[#E63946]'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {order.status.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <div className="text-[#777777]">
                          {order.restaurant_name} • ₹{order.total_amount} • ETA {order.eta_minutes}m
                        </div>
                        {order.status !== 'CANCELLED' && (
                          <div className="space-y-1">
                            <div className="flex gap-1">
                              {ORDER_STEPS.map((st, idx) => (
                                <motion.div
                                  key={st}
                                  initial={false}
                                  animate={{
                                    backgroundColor: idx <= currentIdx ? '#0F9F6E' : '#E5E7EB',
                                  }}
                                  className="h-1.5 flex-1 rounded-full"
                                  title={st}
                                />
                              ))}
                            </div>
                            <div className="flex justify-between text-[9px] text-[#777777]">
                              <span>Placed</span>
                              <span>Preparing</span>
                              <span>Delivered</span>
                            </div>
                          </div>
                        )}
                        {['PLACED', 'ACCEPTED', 'PREPARING'].includes(order.status) && (
                          <button
                            onClick={() => onCancelOrder(order.id)}
                            className="text-[11px] text-[#E63946] font-semibold hover:underline"
                          >
                            Cancel Order
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
