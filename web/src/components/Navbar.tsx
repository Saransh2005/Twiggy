import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronDown,
  Clock,
  Copy,
  LogOut,
  MapPin,
  Search,
  ShoppingBag,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-react';
import { DietType, RestaurantCardData, UserProfile } from '../types';

const CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Pune'];
const ALL_ALLERGENS = ['peanut', 'tree_nut', 'dairy', 'gluten', 'soy', 'egg', 'shellfish'];

interface NavbarProps {
  user: UserProfile;
  token: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  restaurants: RestaurantCardData[];
  totalCartItems: number;
  onOpenCart: () => void;
  onOpenLocationPicker: () => void;
  onUpdateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  onLogout: () => void;
}

export function Navbar({
  user,
  token,
  searchQuery,
  onSearchChange,
  restaurants,
  totalCartItems,
  onOpenCart,
  onOpenLocationPicker,
  onUpdateProfile,
  onLogout,
}: NavbarProps) {
  const [scrolled, setScrolled] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('twiggy_recent_searches') || '[]');
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  function commitSearch(term: string) {
    onSearchChange(term);
    setSearchFocused(false);
    if (term.trim()) {
      const next = [term.trim(), ...recentSearches.filter((s) => s !== term.trim())].slice(0, 5);
      setRecentSearches(next);
      localStorage.setItem('twiggy_recent_searches', JSON.stringify(next));
    }
  }

  const suggestions = searchQuery.trim()
    ? restaurants
        .filter(
          (r) =>
            r.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
            r.cuisine.toLowerCase().includes(searchQuery.toLowerCase())
        )
        .slice(0, 5)
    : [];

  return (
    <header
      className={`sticky top-0 z-40 transition-all duration-200 ${
        scrolled
          ? 'bg-[#FFFDFC]/95 backdrop-blur-md shadow-sm border-b border-neutral-200/80'
          : 'bg-[#FFFDFC] border-b border-neutral-100'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3 md:gap-6">
        {/* Left: Distinctive Logo + Location Selector */}
        <div className="flex items-center gap-3 sm:gap-5 shrink-0">
          <a href="#top" className="flex items-center gap-2 group">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#E63946] to-[#FF5A1F] flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M12 3C7.5 3 4 6.5 4 11c0 2.9 1.5 5.4 3.8 6.8L12 21l4.2-3.2C18.5 16.4 20 13.9 20 11c0-4.5-3.5-8-8-8Z"
                  fill="white"
                  fillOpacity="0.22"
                />
                <path
                  d="M9 10.5h6M12 7.5v8"
                  stroke="white"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              </svg>
            </div>
            <div className="leading-none">
              <span className="font-display text-xl font-extrabold tracking-tight text-[#171717]">
                twiggy
              </span>
              <span className="block text-[10px] font-semibold tracking-wider uppercase text-[#FF5A1F]">
                genie
              </span>
            </div>
          </a>

          <button
            onClick={onOpenLocationPicker}
            className="hidden sm:flex items-center gap-1.5 pl-3 border-l border-neutral-200 hover:text-[#E63946] transition cursor-pointer max-w-[200px]"
            title={user.address}
          >
            <MapPin className="w-4 h-4 text-[#E63946] shrink-0" />
            <span className="text-sm font-semibold text-[#171717] truncate">{user.city}</span>
            <ChevronDown className="w-3.5 h-3.5 text-[#777777] shrink-0" />
          </button>
        </div>

        {/* Center: Search Bar with Suggestions */}
        <div className="relative flex-1 max-w-xl hidden md:block">
          <div
            className={`flex items-center rounded-2xl px-4 py-2.5 border transition-all ${
              searchFocused
                ? 'bg-white border-[#E63946]/50 ring-4 ring-[#E63946]/10 shadow-sm'
                : 'bg-[#F8F8F8] border-neutral-200/80 hover:border-neutral-300'
            }`}
          >
            <Search className="w-4 h-4 text-[#777777] mr-2.5 shrink-0" />
            <input
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitSearch(searchQuery);
              }}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search for restaurants, dishes or cuisines..."
              className="w-full bg-transparent text-sm text-[#171717] placeholder:text-[#777777] focus:outline-none"
            />
            {searchQuery && (
              <button
                onClick={() => onSearchChange('')}
                className="p-0.5 rounded-full text-[#777777] hover:text-[#171717]"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <AnimatePresence>
            {searchFocused && (suggestions.length > 0 || recentSearches.length > 0) && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                className="absolute left-0 right-0 mt-2 bg-white rounded-2xl border border-neutral-200 shadow-xl p-3 z-50"
              >
                {suggestions.length > 0 && (
                  <div className="mb-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#777777] px-2 mb-1">
                      Matching Restaurants
                    </div>
                    {suggestions.map((r) => (
                      <button
                        key={r.id}
                        onMouseDown={() => commitSearch(r.name)}
                        className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[#F8F8F8] flex items-center justify-between text-xs"
                      >
                        <span className="font-semibold text-[#171717]">{r.name}</span>
                        <span className="text-[#777777]">
                          {r.cuisine} • {r.estimated_eta_minutes}m
                        </span>
                      </button>
                    ))}
                  </div>
                )}
                {recentSearches.length > 0 && (
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#777777] px-2 mb-1">
                      Recent Searches
                    </div>
                    <div className="flex flex-wrap gap-1.5 px-2 py-1">
                      {recentSearches.map((s) => (
                        <button
                          key={s}
                          onMouseDown={() => commitSearch(s)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F8F8F8] hover:bg-neutral-200/70 text-xs text-[#171717]"
                        >
                          <Clock className="w-3 h-3 text-[#777777]" />
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Right: Cart, Profile + Dietary Badge, Logout */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            onClick={onOpenCart}
            className="relative flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#F8F8F8] hover:bg-neutral-200/70 border border-neutral-200/70 text-xs font-semibold text-[#171717] transition"
          >
            <ShoppingBag className="w-4 h-4 text-[#E63946]" />
            <span className="hidden sm:inline">Cart</span>
            <AnimatePresence mode="popLayout">
              {totalCartItems > 0 && (
                <motion.span
                  key={totalCartItems}
                  initial={{ scale: 0.6 }}
                  animate={{ scale: 1 }}
                  className="px-1.5 py-0.5 rounded-full bg-[#E63946] text-white text-[10px] font-bold leading-none"
                >
                  {totalCartItems}
                </motion.span>
              )}
            </AnimatePresence>
          </button>

          <button
            onClick={() => setShowProfile(!showProfile)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-neutral-200 hover:border-neutral-300 bg-white text-xs font-medium text-[#171717] transition"
          >
            <div className="w-6 h-6 rounded-full bg-gradient-to-br from-[#E63946]/15 to-[#FF5A1F]/20 text-[#E63946] flex items-center justify-center">
              <UserIcon className="w-3.5 h-3.5" />
            </div>
            <span className="hidden sm:inline font-semibold">{user.name.split(' ')[0]}</span>
            <span className="px-1.5 py-0.5 rounded-md bg-[#0F9F6E]/10 text-[#0F9F6E] text-[10px] font-bold uppercase">
              {user.diet}
            </span>
          </button>

          <button
            onClick={onLogout}
            className="p-2 rounded-xl text-[#777777] hover:text-[#E63946] hover:bg-rose-50 transition"
            title="Log out"
            aria-label="Log out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Expandable Profile & MCP Token Drawer */}
      <AnimatePresence>
        {showProfile && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-t border-neutral-200 bg-white"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
              <div>
                <label className="block text-[#777777] font-medium mb-1.5">City &amp; Diet Preference</label>
                <div className="flex gap-2">
                  <select
                    value={user.city}
                    onChange={(e) => onUpdateProfile({ city: e.target.value })}
                    className="sm:hidden flex-1 bg-[#F8F8F8] border border-neutral-200 rounded-xl px-2.5 py-2"
                  >
                    {CITIES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                  <select
                    value={user.diet}
                    onChange={(e) => onUpdateProfile({ diet: e.target.value as DietType })}
                    className="flex-1 bg-[#F8F8F8] border border-neutral-200 rounded-xl px-2.5 py-2 font-medium"
                  >
                    <option value="veg">Pure Veg</option>
                    <option value="jain">Jain Friendly</option>
                    <option value="eggetarian">Eggetarian</option>
                    <option value="nonveg">Non-Veg</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[#777777] font-medium mb-1.5">Delivery Address</label>
                <input
                  defaultValue={user.address}
                  onBlur={(e) => onUpdateProfile({ address: e.target.value })}
                  className="w-full bg-[#F8F8F8] border border-neutral-200 rounded-xl px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-[#777777] font-medium mb-1.5">Allergens (Protected in Code)</label>
                <div className="flex flex-wrap gap-1.5">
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
                        className={`px-2 py-1 rounded-lg border transition ${
                          active
                            ? 'bg-rose-50 border-[#E63946] text-[#E63946] font-semibold'
                            : 'bg-[#F8F8F8] border-neutral-200 text-[#777777] hover:border-neutral-300'
                        }`}
                      >
                        {a}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[#777777] font-medium mb-1.5 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-[#FF5A1F]" /> MCP Bearer Token (`/mcp`)
                </label>
                <div className="flex gap-1.5">
                  <input
                    readOnly
                    value={token}
                    className="flex-1 bg-[#F8F8F8] border border-neutral-200 rounded-xl px-2.5 py-1.5 font-mono text-[11px]"
                  />
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(token);
                      setCopiedToken(true);
                      setTimeout(() => setCopiedToken(false), 1500);
                    }}
                    className="px-3 py-1.5 bg-[#171717] hover:bg-black text-white rounded-xl flex items-center gap-1 font-medium"
                  >
                    <Copy className="w-3 h-3" />
                    {copiedToken ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
