import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, CloudSun, Search, ShieldCheck, Sparkles, Utensils } from 'lucide-react';
import { LiveWeatherUI, RestaurantCardData, UserProfile } from '../types';

interface HeroSectionProps {
  user: UserProfile;
  restaurants: RestaurantCardData[];
  weather: LiveWeatherUI | null;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onExploreClick: () => void;
  onOpenGenie: () => void;
  onSelectCategory: (cat: string) => void;
}

export function HeroSection({
  user,
  restaurants,
  weather,
  searchQuery,
  onSearchChange,
  onExploreClick,
  onOpenGenie,
  onSelectCategory,
}: HeroSectionProps) {
  const collageImages = restaurants
    .map((r) => r.image_url)
    .filter((url): url is string => Boolean(url))
    .slice(0, 3);

  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-[#FFF5F2] via-[#FFFDFC] to-[#FFFDFC] border-b border-neutral-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 md:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Copy & CTAs */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="lg:col-span-7 space-y-5"
          >
            <div className="inline-flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-neutral-200/80 shadow-xs text-xs font-medium text-[#171717]">
              <span className="inline-flex items-center gap-1 text-[#E63946] font-semibold">
                <Sparkles className="w-3.5 h-3.5" /> Powered by MCP
              </span>
              {weather && (
                <span className="inline-flex items-center gap-1 text-[#777777] pl-2 border-l border-neutral-200">
                  <CloudSun className="w-3.5 h-3.5 text-[#FF5A1F]" />
                  {weather.temperature_c}°C in {weather.city} • {weather.condition}
                </span>
              )}
            </div>

            <h1 className="font-display text-3xl sm:text-4xl lg:text-[46px] font-extrabold tracking-tight text-[#171717] leading-[1.12]">
              Good food. Great mood.{' '}
              <span className="bg-gradient-to-r from-[#E63946] to-[#FF5A1F] bg-clip-text text-transparent">
                Powered by Genie.
              </span>
            </h1>

            <p className="text-sm sm:text-base text-[#777777] max-w-xl leading-relaxed">
              Discover your next favourite meal with personalised AI-powered food recommendations.
              {weather ? ` ${weather.suggestion}` : ''}
            </p>

            {/* Mobile search */}
            <div className="md:hidden flex items-center bg-white rounded-2xl px-3.5 py-2.5 border border-neutral-200 shadow-xs">
              <Search className="w-4 h-4 text-[#777777] mr-2" />
              <input
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search restaurants, dishes or cuisines..."
                className="w-full text-sm focus:outline-none"
              />
            </div>

            {/* CTAs */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                onClick={onExploreClick}
                className="px-6 py-3 rounded-2xl bg-[#E63946] hover:bg-[#d12f3b] text-white font-semibold text-sm shadow-sm hover:shadow-md transition flex items-center gap-2 cursor-pointer"
              >
                Explore Restaurants
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={onOpenGenie}
                className="px-6 py-3 rounded-2xl bg-[#171717] hover:bg-black text-white font-semibold text-sm shadow-sm hover:shadow-md transition flex items-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-[#FF5A1F]" />
                Order with Genie AI
              </button>
            </div>

            {/* Trust Indicators */}
            <div className="flex flex-wrap items-center gap-4 pt-2 text-xs text-[#777777]">
              <span className="inline-flex items-center gap-1.5">
                <Utensils className="w-3.5 h-3.5 text-[#E63946]" />
                <strong className="text-[#171717]">{restaurants.length}</strong> open restaurants in {user.city}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#0F9F6E]" />
                Filtered for <strong className="text-[#171717] uppercase">{user.diet}</strong>
                {user.allergens.length > 0 && ` • No ${user.allergens.join(', ')}`}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#FF5A1F]" />
                Verified safe checkout
              </span>
            </div>
          </motion.div>

          {/* Right Food Collage & Floating Category Elements */}
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.45, delay: 0.08 }}
            className="lg:col-span-5 hidden sm:block"
          >
            <div className="relative grid grid-cols-2 gap-3 max-w-md mx-auto">
              <div className="col-span-1 space-y-3">
                <div className="h-44 rounded-2xl overflow-hidden bg-gradient-to-br from-rose-100 to-orange-100 shadow-md border border-white">
                  {collageImages[0] && (
                    <img
                      src={collageImages[0]}
                      alt="Featured Dish"
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
                <button
                  onClick={() => onSelectCategory('Biryani')}
                  className="w-full p-3 rounded-2xl bg-white border border-neutral-200/80 shadow-sm hover:shadow-md transition text-left flex items-center justify-between"
                >
                  <div>
                    <div className="text-xs font-bold text-[#171717]">Biryani Specials</div>
                    <div className="text-[11px] text-[#777777]">Fastest delivery</div>
                  </div>
                  <span className="px-2 py-0.5 rounded-lg bg-rose-50 text-[#E63946] text-[10px] font-bold">
                    Popular
                  </span>
                </button>
              </div>

              <div className="col-span-1 space-y-3 pt-5">
                <button
                  onClick={() => onSelectCategory('South Indian')}
                  className="w-full p-3 rounded-2xl bg-white border border-neutral-200/80 shadow-sm hover:shadow-md transition text-left flex items-center justify-between"
                >
                  <div>
                    <div className="text-xs font-bold text-[#171717]">South Indian</div>
                    <div className="text-[11px] text-[#777777]">Fresh &amp; light</div>
                  </div>
                  <span className="px-2 py-0.5 rounded-lg bg-emerald-50 text-[#0F9F6E] text-[10px] font-bold">
                    Veg
                  </span>
                </button>
                <div className="h-44 rounded-2xl overflow-hidden bg-gradient-to-br from-orange-100 to-amber-100 shadow-md border border-white">
                  {collageImages[1] && (
                    <img
                      src={collageImages[1]}
                      alt="Popular Cuisine"
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
