import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Check,
  Copy,
  Database,
  Flame,
  Heart,
  History,
  MapPin,
  Plus,
  RefreshCw,
  ShieldCheck,
  Terminal,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  DietType,
  MongoStatusUI,
  OrderUI,
  RestaurantCardData,
  SavedAddress,
  UserProfile,
} from '../types';

const ALL_ALLERGENS = ['peanut', 'tree_nut', 'dairy', 'gluten', 'soy', 'egg', 'shellfish'];
const ALL_CUISINES = [
  'South Indian',
  'North Indian',
  'Biryani',
  'Chinese',
  'Street Food',
  'Seafood',
  'Desserts',
  'Healthy',
];

interface ProfileModalProps {
  user: UserProfile;
  token: string;
  mongoStatus: MongoStatusUI | null;
  orders: OrderUI[];
  restaurants: RestaurantCardData[];
  favorites: string[];
  onClose: () => void;
  onUpdateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  onOpenLocationPicker: () => void;
  onReorder: (orderId: string) => Promise<void>;
  onSelectRestaurant: (r: RestaurantCardData) => void;
  onLogout: () => void;
}

export function ProfileModal({
  user,
  token,
  mongoStatus,
  orders,
  restaurants,
  favorites,
  onClose,
  onUpdateProfile,
  onOpenLocationPicker,
  onReorder,
  onSelectRestaurant,
  onLogout,
}: ProfileModalProps) {
  const [tab, setTab] = useState<'profile' | 'addresses' | 'orders' | 'mcp'>('profile');
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone || '');
  const [budget, setBudget] = useState(user.budget || 500);
  const [saving, setSaving] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [newAddrLabel, setNewAddrLabel] = useState('Work');

  const favCuisines = user.favorite_cuisines || [];
  const savedAddresses = user.saved_addresses || [];
  const spicePref = user.spice_preference || 3;

  function copyText(key: string, value: string) {
    navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  }

  async function saveBasicDetails(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await onUpdateProfile({ name, phone, budget: Number(budget) || 500 });
    } finally {
      setSaving(false);
    }
  }

  async function saveCurrentAddress() {
    const entry: SavedAddress = {
      id: `addr_${Date.now()}`,
      label: newAddrLabel.trim() || 'Saved',
      address: user.address,
      city: user.city,
      lat: user.lat ?? 12.9716,
      lng: user.lng ?? 77.5946,
    };
    await onUpdateProfile({ saved_addresses: [...savedAddresses, entry] });
    setNewAddrLabel('');
  }

  const mcpUrl = `${window.location.origin}/mcp`;
  const mcpConfig = JSON.stringify(
    {
      mcpServers: {
        twiggyGenie: {
          url: mcpUrl,
          headers: { Authorization: `Bearer ${token}` },
        },
      },
    },
    null,
    2
  );

  const favRestaurants = restaurants.filter((r) => favorites.includes(r.id));

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="bg-white rounded-3xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-neutral-200"
      >
        {/* Header */}
        <div className="px-6 py-4 bg-[#171717] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#E63946] to-[#FF5A1F] flex items-center justify-center font-display font-extrabold text-lg">
              {user.name.charAt(0).toUpperCase()}
            </div>
            <div>
              <div className="font-display font-bold text-base flex items-center gap-2">
                {user.name}
                <span className="px-2 py-0.5 rounded-md bg-[#0F9F6E] text-[10px] font-bold uppercase">
                  {user.diet}
                </span>
              </div>
              <div className="text-xs text-neutral-400">{user.email}</div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {mongoStatus && (
              <span
                className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                  mongoStatus.connected
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'bg-white/10 text-neutral-300'
                }`}
                title={mongoStatus.error || 'Database backend'}
              >
                <Database className="w-3 h-3" />
                {mongoStatus.connected ? 'MongoDB Atlas Connected' : 'Local SQLite Mode'}
              </span>
            )}
            <button onClick={onClose} className="p-2 rounded-xl hover:bg-white/10 text-neutral-300">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-3 border-b border-neutral-200 flex gap-2 overflow-x-auto no-scrollbar shrink-0 bg-[#FFFDFC]">
          {[
            { id: 'profile', label: 'Taste & Guardrails', icon: UserIcon },
            { id: 'addresses', label: `Addresses (${savedAddresses.length})`, icon: MapPin },
            { id: 'orders', label: `Orders (${orders.length})`, icon: History },
            { id: 'mcp', label: 'Favourites & MCP', icon: Terminal },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id as typeof tab)}
                className={`px-3.5 py-2.5 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-[#E63946] text-[#E63946]'
                    : 'border-transparent text-[#777777] hover:text-[#171717]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs">
          {tab === 'profile' && (
            <>
              <form onSubmit={saveBasicDetails} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[#777777] font-semibold mb-1">Full Name</label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full bg-[#F8F8F8] border border-neutral-200 rounded-xl px-3 py-2 text-[#171717]"
                  />
                </div>
                <div>
                  <label className="block text-[#777777] font-semibold mb-1">Phone Number</label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full bg-[#F8F8F8] border border-neutral-200 rounded-xl px-3 py-2 text-[#171717]"
                  />
                </div>
                <div>
                  <label className="block text-[#777777] font-semibold mb-1">Default Budget (₹)</label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={100}
                      max={10000}
                      value={budget}
                      onChange={(e) => setBudget(Number(e.target.value))}
                      className="w-full bg-[#F8F8F8] border border-neutral-200 rounded-xl px-3 py-2 text-[#171717]"
                    />
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-4 py-2 rounded-xl bg-[#E63946] text-white font-semibold shrink-0 cursor-pointer"
                    >
                      {saving ? '...' : 'Save'}
                    </button>
                  </div>
                </div>
              </form>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2 border-t border-neutral-100">
                <div>
                  <label className="block text-[#777777] font-semibold mb-2">Dietary Preference</label>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'veg', label: 'Pure Veg' },
                        { id: 'jain', label: 'Jain Friendly' },
                        { id: 'eggetarian', label: 'Eggetarian' },
                        { id: 'nonveg', label: 'Non-Veg' },
                      ] as const
                    ).map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => onUpdateProfile({ diet: d.id as DietType })}
                        className={`py-2 px-3 rounded-xl border font-semibold text-left flex items-center justify-between cursor-pointer ${
                          user.diet === d.id
                            ? 'bg-emerald-50 border-[#0F9F6E] text-[#0F9F6E]'
                            : 'bg-[#F8F8F8] border-neutral-200 text-[#171717]'
                        }`}
                      >
                        {d.label}
                        {user.diet === d.id && <Check className="w-3.5 h-3.5" />}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[#777777] font-semibold mb-2">
                    Spice Tolerance ({spicePref}/5)
                  </label>
                  <div className="flex gap-1.5">
                    {[1, 2, 3, 4, 5].map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => onUpdateProfile({ spice_preference: lvl })}
                        className={`flex-1 py-2.5 rounded-xl border font-bold flex items-center justify-center gap-1 cursor-pointer ${
                          spicePref === lvl
                            ? 'bg-[#FF5A1F] text-white border-[#FF5A1F]'
                            : 'bg-[#F8F8F8] text-[#777777] border-neutral-200'
                        }`}
                      >
                        <Flame className="w-3 h-3" /> {lvl}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-[#777777] mt-1.5">
                    Genie personalizes recommendations around your spice comfort level.
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-[#777777] font-semibold mb-2 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#E63946]" />
                  Allergens (Strictly Blocked in Code &amp; MCP)
                </label>
                <div className="flex flex-wrap gap-2">
                  {ALL_ALLERGENS.map((a) => {
                    const active = user.allergens.includes(a);
                    return (
                      <button
                        key={a}
                        onClick={() =>
                          onUpdateProfile({
                            allergens: active ? user.allergens.filter((x) => x !== a) : [...user.allergens, a],
                          })
                        }
                        className={`px-3 py-1.5 rounded-xl border font-semibold capitalize cursor-pointer transition ${
                          active
                            ? 'bg-rose-50 border-[#E63946] text-[#E63946]'
                            : 'bg-[#F8F8F8] border-neutral-200 text-[#777777]'
                        }`}
                      >
                        {a.replace('_', ' ')}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[#777777] font-semibold mb-2">Favorite Cuisines</label>
                <div className="flex flex-wrap gap-2">
                  {ALL_CUISINES.map((c) => {
                    const active = favCuisines.includes(c);
                    return (
                      <button
                        key={c}
                        onClick={() =>
                          onUpdateProfile({
                            favorite_cuisines: active
                              ? favCuisines.filter((x) => x !== c)
                              : [...favCuisines, c],
                          })
                        }
                        className={`px-3 py-1.5 rounded-xl border font-semibold cursor-pointer transition ${
                          active
                            ? 'bg-[#171717] text-white border-[#171717]'
                            : 'bg-white border-neutral-200 text-[#171717]'
                        }`}
                      >
                        {c}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {tab === 'addresses' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#FFF5F2] border border-rose-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-bold uppercase text-[#E63946]">Active Delivery Location</div>
                  <div className="font-semibold text-sm text-[#171717] truncate">{user.city}</div>
                  <div className="text-xs text-[#777777] truncate">{user.address}</div>
                </div>
                <button
                  onClick={() => {
                    onClose();
                    onOpenLocationPicker();
                  }}
                  className="px-4 py-2 rounded-xl bg-[#E63946] text-white font-semibold shrink-0 cursor-pointer"
                >
                  Change on Map
                </button>
              </div>

              <div className="flex gap-2">
                <input
                  value={newAddrLabel}
                  onChange={(e) => setNewAddrLabel(e.target.value)}
                  placeholder="Label (e.g. Home, Work, Hostel)"
                  className="flex-1 bg-[#F8F8F8] border border-neutral-200 rounded-xl px-3 py-2"
                />
                <button
                  onClick={saveCurrentAddress}
                  className="px-4 py-2 rounded-xl bg-[#171717] text-white font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Save Current Pin
                </button>
              </div>

              <div className="space-y-2">
                {savedAddresses.map((addr) => (
                  <div
                    key={addr.id}
                    className="p-3.5 rounded-2xl border border-neutral-200 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[#171717]">
                        {addr.label} • {addr.city}
                      </div>
                      <div className="text-[#777777] truncate">{addr.address}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() =>
                          onUpdateProfile({
                            address: addr.address,
                            city: addr.city,
                            lat: addr.lat,
                            lng: addr.lng,
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-rose-50 text-[#E63946] font-semibold cursor-pointer"
                      >
                        Use
                      </button>
                      <button
                        onClick={() =>
                          onUpdateProfile({
                            saved_addresses: savedAddresses.filter((a) => a.id !== addr.id),
                          })
                        }
                        className="p-1.5 text-neutral-400 hover:text-[#E63946]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'orders' && (
            <div className="space-y-3">
              {orders.length === 0 ? (
                <div className="py-12 text-center text-[#777777] border border-dashed border-neutral-200 rounded-2xl">
                  No past orders yet. Place your first order to unlock 1-click Usual reorders!
                </div>
              ) : (
                orders.map((ord) => (
                  <div
                    key={ord.id}
                    className="p-4 rounded-2xl border border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-[#171717]">{ord.id}</span>
                        <span className="px-2 py-0.5 rounded-full bg-neutral-100 text-[10px] font-bold">
                          {ord.status}
                        </span>
                      </div>
                      <div className="font-semibold text-[#171717]">{ord.restaurant_name}</div>
                      <div className="text-[#777777]">
                        {ord.items.map((i) => `${i.quantity}× ${i.dish_name}`).join(', ')} • ₹{ord.total_amount}
                      </div>
                    </div>
                    <button
                      onClick={async () => {
                        await onReorder(ord.id);
                        onClose();
                      }}
                      className="px-4 py-2 rounded-xl bg-[#E63946] hover:bg-[#d12f3b] text-white font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Reorder
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'mcp' && (
            <div className="space-y-5">
              <div>
                <h3 className="font-bold text-[#171717] mb-2 flex items-center gap-1.5">
                  <Heart className="w-4 h-4 text-[#E63946]" /> Favourite Restaurants ({favRestaurants.length})
                </h3>
                {favRestaurants.length === 0 ? (
                  <p className="text-[#777777]">Tap the heart icon on any restaurant card to save it here.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {favRestaurants.map((r) => (
                      <button
                        key={r.id}
                        onClick={() => {
                          onClose();
                          onSelectRestaurant(r);
                        }}
                        className="p-3 rounded-xl border border-neutral-200 hover:border-[#E63946] text-left flex items-center justify-between cursor-pointer"
                      >
                        <div>
                          <div className="font-bold text-[#171717]">{r.name}</div>
                          <div className="text-[11px] text-[#777777]">{r.cuisine} • {r.city}</div>
                        </div>
                        <span className="text-[#E63946] font-semibold">Menu →</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2 pt-3 border-t border-neutral-100">
                <div className="font-bold text-[#171717]">MCP Bearer Token (`/mcp`)</div>
                <div className="flex gap-2">
                  <input
                    readOnly
                    value={token}
                    className="flex-1 bg-[#F8F8F8] border border-neutral-200 rounded-xl px-3 py-2 font-mono text-[11px]"
                  />
                  <button
                    onClick={() => copyText('token', token)}
                    className="px-3.5 py-2 rounded-xl bg-[#171717] text-white font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedKey === 'token' ? 'Copied' : 'Copy'}
                  </button>
                </div>

                <div className="font-bold text-[#171717] pt-2">Claude Desktop / Cursor MCP Config</div>
                <div className="relative">
                  <pre className="bg-[#171717] text-neutral-100 p-3.5 rounded-2xl overflow-x-auto text-[11px] font-mono">
                    {mcpConfig}
                  </pre>
                  <button
                    onClick={() => copyText('config', mcpConfig)}
                    className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[10px] font-semibold cursor-pointer"
                  >
                    {copiedKey === 'config' ? 'Copied' : 'Copy JSON'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-[#FFFDFC] border-t border-neutral-200 flex items-center justify-between">
          <button
            onClick={onLogout}
            className="text-xs font-semibold text-[#E63946] hover:underline cursor-pointer"
          >
            Log out of account
          </button>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-[#171717] text-white text-xs font-semibold cursor-pointer"
          >
            Done
          </button>
        </div>
      </motion.div>
    </div>
  );
}
