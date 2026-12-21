import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { DietType, FilterState, UserProfile } from '../types';

const CUISINES = [
  '',
  'South Indian',
  'North Indian',
  'Biryani',
  'Chinese',
  'Street Food',
  'Seafood',
  'Desserts',
  'Healthy',
];

interface FilterBarProps {
  filters: FilterState;
  user: UserProfile;
  onChangeFilters: (patch: Partial<FilterState>) => void;
  onUpdateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  onReset: () => void;
}

export function FilterBar({ filters, user, onChangeFilters, onUpdateProfile, onReset }: FilterBarProps) {
  const [modalOpen, setModalOpen] = useState(false);

  const activeCount = [
    filters.vegOnly,
    filters.maxPrice !== null,
    filters.minRating !== null,
    filters.maxEta !== null,
    filters.peanutFree,
    filters.spicyOnly,
    Boolean(filters.cuisine),
    Boolean(filters.category),
    Boolean(filters.query.trim()),
  ].filter(Boolean).length;

  const chipClass = (active: boolean) =>
    `px-3.5 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer whitespace-nowrap ${
      active
        ? 'bg-[#171717] text-white border-[#171717] shadow-xs'
        : 'bg-white text-[#171717] border-neutral-200 hover:border-neutral-300'
    }`;

  return (
    <section className="space-y-3">
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {/* Dedicated Filters Modal Trigger */}
        <button
          onClick={() => setModalOpen(true)}
          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
            activeCount > 0
              ? 'bg-[#E63946] text-white border-[#E63946] shadow-xs'
              : 'bg-white text-[#171717] border-neutral-200 hover:border-neutral-300'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Filters
          {activeCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-white text-[#E63946] text-[10px] font-bold leading-none">
              {activeCount}
            </span>
          )}
        </button>

        {/* Clear All Filters Button */}
        <button
          onClick={onReset}
          disabled={activeCount === 0}
          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border flex items-center gap-1.5 transition whitespace-nowrap ${
            activeCount > 0
              ? 'bg-rose-50 text-[#E63946] border-rose-200 hover:bg-rose-100 cursor-pointer'
              : 'bg-neutral-50 text-neutral-400 border-neutral-200 cursor-not-allowed'
          }`}
        >
          <RotateCcw className="w-3 h-3" />
          Clear All
        </button>

        <div className="h-5 w-px bg-neutral-200 shrink-0 mx-0.5" />

        <button
          onClick={() => onChangeFilters({ vegOnly: !filters.vegOnly })}
          className={chipClass(filters.vegOnly)}
        >
          Pure Veg
        </button>

        <button
          onClick={() => onUpdateProfile({ diet: user.diet === 'jain' ? 'veg' : 'jain' })}
          className={chipClass(user.diet === 'jain')}
        >
          Jain Friendly
        </button>

        <button
          onClick={() => onUpdateProfile({ diet: user.diet === 'eggetarian' ? 'veg' : 'eggetarian' })}
          className={chipClass(user.diet === 'eggetarian')}
        >
          Eggetarian
        </button>

        <button
          onClick={() => onChangeFilters({ maxPrice: filters.maxPrice === 200 ? null : 200 })}
          className={chipClass(filters.maxPrice === 200)}
        >
          Under ₹200
        </button>

        <button
          onClick={() => onChangeFilters({ maxPrice: filters.maxPrice === 300 ? null : 300 })}
          className={chipClass(filters.maxPrice === 300)}
        >
          Under ₹300
        </button>

        <button
          onClick={() => onChangeFilters({ minRating: filters.minRating === 4.2 ? null : 4.2 })}
          className={chipClass(filters.minRating === 4.2)}
        >
          Rating 4.2+
        </button>

        <button
          onClick={() => onChangeFilters({ maxEta: filters.maxEta === 30 ? null : 30 })}
          className={chipClass(filters.maxEta === 30)}
        >
          Fast Delivery (&lt;30 min)
        </button>

        <button
          onClick={() => onChangeFilters({ peanutFree: !filters.peanutFree })}
          className={chipClass(filters.peanutFree)}
        >
          Peanut Free
        </button>

        <button
          onClick={() => onChangeFilters({ spicyOnly: !filters.spicyOnly })}
          className={chipClass(filters.spicyOnly)}
        >
          Spicy Food
        </button>
      </div>

      {/* Dedicated Separate Filters Modal */}
      <AnimatePresence>
        {modalOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              className="bg-white rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl border border-neutral-200"
            >
              <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
                <div className="flex items-center gap-2 font-display font-bold text-base text-[#171717]">
                  <SlidersHorizontal className="w-4 h-4 text-[#E63946]" />
                  All Filters
                </div>
                <button
                  onClick={() => setModalOpen(false)}
                  className="p-1.5 rounded-xl hover:bg-neutral-100 text-[#777777]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs max-h-[68vh] overflow-y-auto">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[#777777] font-semibold mb-1.5">Cuisine</label>
                    <select
                      value={filters.cuisine}
                      onChange={(e) => onChangeFilters({ cuisine: e.target.value })}
                      className="w-full bg-[#F8F8F8] border border-neutral-200 rounded-xl px-3 py-2.5"
                    >
                      {CUISINES.map((c) => (
                        <option key={c || 'all'} value={c}>
                          {c || 'All Cuisines'}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[#777777] font-semibold mb-1.5">Dietary Profile</label>
                    <select
                      value={user.diet}
                      onChange={(e) => onUpdateProfile({ diet: e.target.value as DietType })}
                      className="w-full bg-[#F8F8F8] border border-neutral-200 rounded-xl px-3 py-2.5"
                    >
                      <option value="veg">Pure Veg</option>
                      <option value="jain">Jain Friendly</option>
                      <option value="eggetarian">Eggetarian</option>
                      <option value="nonveg">Non-Veg</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[#777777] font-semibold mb-1.5">Max Dish Price</label>
                    <select
                      value={filters.maxPrice ?? ''}
                      onChange={(e) =>
                        onChangeFilters({ maxPrice: e.target.value ? Number(e.target.value) : null })
                      }
                      className="w-full bg-[#F8F8F8] border border-neutral-200 rounded-xl px-3 py-2.5"
                    >
                      <option value="">Any price</option>
                      <option value="200">Under ₹200</option>
                      <option value="300">Under ₹300</option>
                      <option value="400">Under ₹400</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[#777777] font-semibold mb-1.5">Minimum Rating</label>
                    <select
                      value={filters.minRating ?? ''}
                      onChange={(e) =>
                        onChangeFilters({ minRating: e.target.value ? Number(e.target.value) : null })
                      }
                      className="w-full bg-[#F8F8F8] border border-neutral-200 rounded-xl px-3 py-2.5"
                    >
                      <option value="">Any rating</option>
                      <option value="3.5">3.5+ ★</option>
                      <option value="4.0">4.0+ ★</option>
                      <option value="4.2">4.2+ ★</option>
                      <option value="4.5">4.5+ ★</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[#777777] font-semibold mb-1.5">Delivery ETA</label>
                    <select
                      value={filters.maxEta ?? ''}
                      onChange={(e) =>
                        onChangeFilters({ maxEta: e.target.value ? Number(e.target.value) : null })
                      }
                      className="w-full bg-[#F8F8F8] border border-neutral-200 rounded-xl px-3 py-2.5"
                    >
                      <option value="">Any time</option>
                      <option value="25">Under 25 mins</option>
                      <option value="30">Under 30 mins</option>
                      <option value="45">Under 45 mins</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[#777777] font-semibold mb-1.5">Preferences</label>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onChangeFilters({ vegOnly: !filters.vegOnly })}
                        className={chipClass(filters.vegOnly)}
                      >
                        Pure Veg
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeFilters({ peanutFree: !filters.peanutFree })}
                        className={chipClass(filters.peanutFree)}
                      >
                        Peanut Free
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeFilters({ spicyOnly: !filters.spicyOnly })}
                        className={chipClass(filters.spicyOnly)}
                      >
                        Spicy Food
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="px-5 py-4 bg-[#FFFDFC] border-t border-neutral-200 flex items-center justify-between gap-3">
                <button
                  onClick={onReset}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold text-[#E63946] hover:bg-rose-50 transition cursor-pointer"
                >
                  Clear All Filters
                </button>
                <button
                  onClick={() => setModalOpen(false)}
                  className="px-6 py-2.5 rounded-xl bg-[#E63946] hover:bg-[#d12f3b] text-white text-xs font-bold shadow-sm transition cursor-pointer"
                >
                  Apply Filters
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </section>
  );
}
