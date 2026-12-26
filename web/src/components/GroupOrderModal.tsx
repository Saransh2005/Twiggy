import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Plus, ShoppingBag, Users, X } from 'lucide-react';
import { DishItem, RestaurantCardData } from '../types';

interface GroupCartItem {
  id: string;
  participant_name: string;
  dish_id: string;
  quantity: number;
  dish_name: string;
  price: number;
  restaurant_id: string;
  restaurant_name: string;
}

interface GroupOrderModalProps {
  groupId: string;
  token: string | null;
  restaurants: RestaurantCardData[];
  onClose: () => void;
  onImportSuccess: () => Promise<void>;
}

export function GroupOrderModal({
  groupId,
  token,
  restaurants,
  onClose,
  onImportSuccess,
}: GroupOrderModalProps) {
  const [items, setItems] = useState<GroupCartItem[]>([]);
  const [restaurantId, setRestaurantId] = useState<string | null>(null);
  const [dishes, setDishes] = useState<DishItem[]>([]);
  const [participantName, setParticipantName] = useState('');
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);

  async function loadGroup() {
    setLoading(true);
    try {
      const res = await fetch(`/api/group-carts/${groupId}`);
      if (res.ok) {
        const data = await res.json();
        setItems(data.items || []);
        const rId = data.group?.restaurant_id || data.items?.[0]?.restaurant_id || restaurants[0]?.id || 'R001';
        setRestaurantId(rId);
        if (token && rId) {
          const mRes = await fetch(`/api/restaurants/${rId}/menu`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (mRes.ok) {
            const mData = await mRes.json();
            setDishes((mData.dishes || []).slice(0, 12));
          }
        }
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadGroup();
  }, [groupId]);

  async function addFriendDish(dishId: string) {
    await fetch(`/api/group-carts/${groupId}/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        participant_name: participantName.trim() || 'Friend',
        dish_id: dishId,
        quantity: 1,
      }),
    });
    await loadGroup();
  }

  async function importToMyCart() {
    if (!token) return;
    setImporting(true);
    try {
      const res = await fetch(`/api/group-carts/${groupId}/import`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        await onImportSuccess();
        onClose();
      }
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-3xl w-full max-w-xl max-h-[85vh] flex flex-col overflow-hidden shadow-2xl"
      >
        <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
          <div className="flex items-center gap-2 font-display font-bold text-base text-[#171717]">
            <Users className="w-5 h-5 text-[#E63946]" />
            Group Order ({groupId})
          </div>
          <button onClick={onClose} className="p-1.5 rounded-xl hover:bg-neutral-100 text-[#777777]">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          <input
            value={participantName}
            onChange={(e) => setParticipantName(e.target.value)}
            placeholder="Your name (e.g. Rohan)"
            className="w-full bg-[#F8F8F8] border border-neutral-200 rounded-xl px-3.5 py-2.5"
          />

          <div className="space-y-2">
            <div className="font-bold text-[#171717]">Group Basket ({items.length} items)</div>
            {items.length === 0 ? (
              <p className="text-[#777777]">No items added yet. Pick dishes below!</p>
            ) : (
              items.map((i) => (
                <div key={i.id} className="flex justify-between p-2.5 rounded-xl bg-[#F8F8F8]">
                  <span>
                    <strong>{i.participant_name}</strong>: {i.quantity}× {i.dish_name}
                  </span>
                  <span className="font-semibold">₹{i.price * i.quantity}</span>
                </div>
              ))
            )}
          </div>

          {!loading && dishes.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-neutral-100">
              <div className="font-bold text-[#171717]">Add Dishes ({restaurantId})</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {dishes.map((d) => (
                  <div
                    key={d.id}
                    className="p-2.5 rounded-xl border border-neutral-200 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{d.name}</div>
                      <div className="text-[#777777]">₹{d.price}</div>
                    </div>
                    <button
                      onClick={() => addFriendDish(d.id)}
                      className="px-2.5 py-1 rounded-lg bg-rose-50 text-[#E63946] font-semibold flex items-center gap-0.5 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Add
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {token && (
          <div className="p-4 border-t border-neutral-200 flex justify-end gap-2">
            <button
              disabled={importing || items.length === 0}
              onClick={importToMyCart}
              className="px-5 py-2.5 rounded-xl bg-[#E63946] disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              {importing ? 'Importing...' : 'Import Group Items to My Cart'}
            </button>
          </div>
        )}
      </motion.div>
    </div>
  );
}
