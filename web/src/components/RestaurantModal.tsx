import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, Clock, ExternalLink, Flame, MapPin, Minus, Plus, Search, ShieldCheck, Star, X } from 'lucide-react';
import { CartState, DishItem, RestaurantCardData } from '../types';

interface RestaurantModalProps {
  restaurant: RestaurantCardData;
  token: string;
  cart: CartState;
  onClose: () => void;
  onAddToCart: (dishId: string) => Promise<void>;
  onUpdateQty: (dishId: string, qty: number) => Promise<void>;
}

export function RestaurantModal({
  restaurant,
  token,
  cart,
  onClose,
  onAddToCart,
  onUpdateQty,
}: RestaurantModalProps) {
  const [dishes, setDishes] = useState<DishItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [menuQuery, setMenuQuery] = useState('');
  const [addingId, setAddingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setLoading(true);
    fetch(`/api/restaurants/${restaurant.id}/menu`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((data) => setDishes(data.dishes || []))
      .finally(() => setLoading(false));
  }, [restaurant.id, token]);

  async function handleAdd(dishId: string) {
    setErrorMsg('');
    setAddingId(dishId);
    try {
      await onAddToCart(dishId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not add dish');
    } finally {
      setAddingId(null);
    }
  }

  const filteredDishes = menuQuery.trim()
    ? dishes.filter((d) => d.name.toLowerCase().includes(menuQuery.toLowerCase()))
    : dishes;

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        className="bg-white rounded-3xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl"
      >
        {/* Cover Header */}
        <div className="relative h-48 shrink-0 bg-gradient-to-br from-[#E63946] to-[#FF5A1F]">
          {restaurant.image_url && (
            <img
              src={restaurant.image_url}
              alt={restaurant.name}
              className="w-full h-full object-cover"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />
          <button
            onClick={onClose}
            aria-label="Close menu"
            className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/90 text-[#171717] flex items-center justify-center hover:bg-white shadow"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="absolute bottom-4 left-5 right-5 text-white">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-2xl font-extrabold">{restaurant.name}</h2>
              <span className="px-2.5 py-1 rounded-lg bg-[#0F9F6E] text-white text-xs font-bold flex items-center gap-1">
                {restaurant.rating.toFixed(1)} <Star className="w-3.5 h-3.5 fill-current" />
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-neutral-200 mt-1">
              <span>{restaurant.cuisine}</span>
              <span>•</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" /> {restaurant.estimated_eta_minutes} mins
              </span>
              <span>•</span>
              <span className={restaurant.is_open ? 'text-emerald-300 font-semibold' : 'text-rose-300'}>
                {restaurant.is_open ? `Open (${restaurant.open_hours})` : 'Closed'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] text-white mt-2 bg-black/40 backdrop-blur-xs px-2.5 py-1.5 rounded-xl border border-white/10">
              <span className="inline-flex items-center gap-1.5 truncate">
                <MapPin className="w-3.5 h-3.5 text-[#FF5A1F] shrink-0" />
                <span className="truncate">{restaurant.address || restaurant.city}</span>
              </span>
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${restaurant.lat},${restaurant.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-white hover:underline font-semibold shrink-0"
              >
                Open in Maps <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>

        {/* Search within menu */}
        <div className="px-5 py-3 border-b border-neutral-100 bg-[#FFFDFC] flex items-center gap-3">
          <div className="flex-1 flex items-center bg-[#F8F8F8] border border-neutral-200 rounded-xl px-3 py-2">
            <Search className="w-4 h-4 text-[#777777] mr-2" />
            <input
              value={menuQuery}
              onChange={(e) => setMenuQuery(e.target.value)}
              placeholder="Search dishes in this menu..."
              className="w-full bg-transparent text-xs text-[#171717] focus:outline-none"
            />
          </div>
          <span className="text-xs text-[#777777] shrink-0">{filteredDishes.length} dishes</span>
        </div>

        {errorMsg && (
          <div className="mx-5 mt-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-[#E63946] text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {errorMsg}
          </div>
        )}

        {/* Menu List */}
        <div className="flex-1 overflow-y-auto p-5 divide-y divide-neutral-100">
          {loading ? (
            <div className="py-12 text-center text-sm text-[#777777]">Loading menu...</div>
          ) : (
            filteredDishes.map((dish) => {
              const blocked = dish.diet_compatible === false || (dish.allergen_conflicts?.length ?? 0) > 0;
              const inCart = cart.items.find((i) => i.dish_id === dish.id);

              return (
                <div key={dish.id} className="py-4 flex items-center justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`w-4 h-4 rounded-xs border flex items-center justify-center shrink-0 ${
                          dish.veg_type === 'veg'
                            ? 'border-[#0F9F6E]'
                            : dish.veg_type === 'egg'
                            ? 'border-amber-600'
                            : 'border-[#E63946]'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            dish.veg_type === 'veg'
                              ? 'bg-[#0F9F6E]'
                              : dish.veg_type === 'egg'
                              ? 'bg-amber-600'
                              : 'bg-[#E63946]'
                          }`}
                        />
                      </span>
                      <span className="font-semibold text-sm text-[#171717]">{dish.name}</span>
                      {dish.jain_friendly && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-[#0F9F6E] font-semibold">
                          Jain
                        </span>
                      )}
                      {dish.spice_level >= 3 && (
                        <span className="text-[10px] text-[#FF5A1F] font-semibold inline-flex items-center gap-0.5">
                          <Flame className="w-3 h-3" /> Spice {dish.spice_level}/5
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-[#777777] flex flex-wrap items-center gap-3">
                      <span className="font-bold text-sm text-[#171717]">₹{dish.price}</span>
                      <span>★ {dish.rating}</span>
                      <span>Prep {dish.prep_minutes}m • ETA {dish.eta_minutes}m</span>
                      {dish.allergens.length > 0 && (
                        <span className="text-amber-700 font-medium">
                          Allergens: {dish.allergens.join(', ')}
                        </span>
                      )}
                    </div>

                    {blocked ? (
                      <div className="text-[11px] text-[#E63946] font-medium">
                        {dish.allergen_conflicts?.length
                          ? `Blocked by your allergen profile (${dish.allergen_conflicts.join(', ')})`
                          : 'Not compatible with your diet preference'}
                      </div>
                    ) : (
                      <div className="text-[11px] text-[#0F9F6E] inline-flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3" /> Safe for your profile
                      </div>
                    )}
                  </div>

                  {inCart ? (
                    <div className="flex items-center gap-2 bg-[#E63946] text-white rounded-xl px-2 py-1.5 shadow-xs">
                      <button
                        onClick={() => onUpdateQty(dish.id, inCart.quantity - 1)}
                        className="p-0.5 hover:bg-white/20 rounded"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-xs font-bold w-4 text-center">{inCart.quantity}</span>
                      <button
                        onClick={() => onUpdateQty(dish.id, inCart.quantity + 1)}
                        className="p-0.5 hover:bg-white/20 rounded"
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      disabled={!restaurant.is_open || blocked || addingId === dish.id}
                      onClick={() => handleAdd(dish.id)}
                      className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1 border transition ${
                        !restaurant.is_open || blocked
                          ? 'bg-neutral-100 text-neutral-400 border-neutral-200 cursor-not-allowed'
                          : 'bg-rose-50 text-[#E63946] border-rose-200 hover:bg-[#E63946] hover:text-white cursor-pointer'
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {addingId === dish.id ? 'Adding...' : 'Add'}
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </motion.div>
    </div>
  );
}
