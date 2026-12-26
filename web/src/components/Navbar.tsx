import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronDown,
  Clock,
  LogOut,
  MapPin,
  Search,
  ShoppingBag,
  User as UserIcon,
  X,
} from 'lucide-react';
import { RestaurantCardData, UserProfile } from '../types';

interface NavbarProps {
  user: UserProfile;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  restaurants: RestaurantCardData[];
  totalCartItems: number;
  onOpenCart: () => void;
  onOpenLocationPicker: () => void;
  onOpenProfile: () => void;
  onLogout: () => void;
}

export function Navbar({
  user,
  searchQuery,
  onSearchChange,
  restaurants,
  totalCartItems,
  onOpenCart,
  onOpenLocationPicker,
  onOpenProfile,
  onLogout,
}: NavbarProps) {
  const [scrolled, setScrolled] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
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
            onClick={onOpenProfile}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-neutral-200 hover:border-neutral-300 bg-white text-xs font-medium text-[#171717] transition cursor-pointer"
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
    </header>
  );
}
