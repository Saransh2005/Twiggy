import React from 'react';
import { motion } from 'framer-motion';
import { UtensilsCrossed } from 'lucide-react';
import { RestaurantCardData } from '../types';

const CATEGORIES = [
  { label: 'All', query: '' },
  { label: 'Pizza', query: 'Pizza' },
  { label: 'Biryani', query: 'Biryani' },
  { label: 'Burger', query: 'Burger' },
  { label: 'South Indian', query: 'South Indian' },
  { label: 'Chinese', query: 'Chinese' },
  { label: 'North Indian', query: 'North Indian' },
  { label: 'Street Food', query: 'Street Food' },
  { label: 'Desserts', query: 'Desserts' },
  { label: 'Beverages', query: 'Healthy' },
];

interface CategoryStripProps {
  selectedCategory: string;
  onSelectCategory: (q: string) => void;
  restaurants: RestaurantCardData[];
}

export function CategoryStrip({ selectedCategory, onSelectCategory, restaurants }: CategoryStripProps) {
  function getCategoryThumb(query: string): string | null {
    if (!query) return restaurants[0]?.image_url || null;
    const match = restaurants.find(
      (r) =>
        r.cuisine.toLowerCase().includes(query.toLowerCase()) ||
        r.name.toLowerCase().includes(query.toLowerCase())
    );
    return match?.image_url || restaurants[0]?.image_url || null;
  }

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-xl sm:text-2xl font-bold text-[#171717]">
          What&apos;s on your mind?
        </h2>
        {selectedCategory && (
          <button
            onClick={() => onSelectCategory('')}
            className="text-xs font-semibold text-[#E63946] hover:underline"
          >
            Reset category
          </button>
        )}
      </div>

      <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-2">
        {CATEGORIES.map((cat) => {
          const active = selectedCategory === cat.query;
          const thumb = getCategoryThumb(cat.query);
          return (
            <motion.button
              key={cat.label}
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => onSelectCategory(cat.query)}
              className={`group flex flex-col items-center gap-2 min-w-[92px] p-2.5 rounded-2xl border transition cursor-pointer ${
                active
                  ? 'bg-rose-50/70 border-[#E63946] shadow-xs'
                  : 'bg-white border-neutral-200/80 hover:border-neutral-300'
              }`}
            >
              <div
                className={`w-14 h-14 rounded-full overflow-hidden flex items-center justify-center border-2 transition ${
                  active ? 'border-[#E63946]' : 'border-neutral-100 group-hover:border-neutral-200'
                } bg-[#F8F8F8]`}
              >
                {thumb ? (
                  <img
                    src={thumb}
                    alt={cat.label}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                  />
                ) : (
                  <UtensilsCrossed className="w-5 h-5 text-[#E63946]" />
                )}
              </div>
              <span
                className={`text-xs font-semibold whitespace-nowrap ${
                  active ? 'text-[#E63946]' : 'text-[#171717]'
                }`}
              >
                {cat.label}
              </span>
            </motion.button>
          );
        })}
      </div>
    </section>
  );
}
