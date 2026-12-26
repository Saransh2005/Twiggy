import React from 'react';
import { Sparkles, Utensils } from 'lucide-react';
import { RestaurantCardData, UserProfile } from '../types';
import { RestaurantCard } from './RestaurantCard';

interface RestaurantSectionsProps {
  user: UserProfile;
  restaurants: RestaurantCardData[];
  loading: boolean;
  favorites: string[];
  onToggleFavorite: (id: string) => void;
  onSelectRestaurant: (r: RestaurantCardData) => void;
  onOpenGenie: () => void;
}

export function RestaurantSections({
  user,
  restaurants,
  loading,
  favorites,
  onToggleFavorite,
  onSelectRestaurant,
  onOpenGenie,
}: RestaurantSectionsProps) {
  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="bg-white rounded-2xl border border-neutral-200/70 overflow-hidden">
            <div className="h-48 bg-neutral-200 animate-pulse" />
            <div className="p-4 space-y-2.5">
              <div className="h-4 w-2/3 bg-neutral-200 rounded animate-pulse" />
              <div className="h-3 w-1/2 bg-neutral-100 rounded animate-pulse" />
              <div className="h-3 w-full bg-neutral-100 rounded animate-pulse mt-3" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (restaurants.length === 0) {
    return (
      <div className="bg-white border border-neutral-200 rounded-3xl p-12 text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 text-[#E63946] flex items-center justify-center mx-auto">
          <Utensils className="w-6 h-6" />
        </div>
        <h3 className="font-display text-lg font-bold text-[#171717]">No matching restaurants found</h3>
        <p className="text-sm text-[#777777] max-w-md mx-auto">
          Try relaxing your price, rating, or ETA filters—or ask Genie AI to find the closest safe match.
        </p>
        <button
          onClick={onOpenGenie}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#E63946] text-white text-xs font-semibold hover:bg-[#d12f3b] transition"
        >
          <Sparkles className="w-4 h-4" /> Ask Genie AI
        </button>
      </div>
    );
  }

  const favCuisines = user.favorite_cuisines || [];
  const recommended = favCuisines.length
    ? restaurants
        .filter((r) => favCuisines.some((c) => r.cuisine.toLowerCase().includes(c.toLowerCase())))
        .slice(0, 4)
    : [];
  const trending = [...restaurants].sort((a, b) => b.rating - a.rating).slice(0, 4);
  const fastest = [...restaurants]
    .sort((a, b) => a.estimated_eta_minutes - b.estimated_eta_minutes)
    .slice(0, 4);

  return (
    <div id="restaurants-section" className="space-y-10">
      {/* Personalized Recommended For You */}
      {recommended.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#171717]">
                Recommended for {user.name.split(' ')[0]}
              </h2>
              <p className="text-xs text-[#777777]">
                Tailored to your favourites ({favCuisines.join(', ')}) &amp; {user.diet} profile
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {recommended.map((r) => (
              <RestaurantCard
                key={`rec-${r.id}`}
                restaurant={r}
                isFavorite={favorites.includes(r.id)}
                onToggleFavorite={onToggleFavorite}
                onSelect={onSelectRestaurant}
              />
            ))}
          </div>
        </section>
      )}

      {/* Popular Restaurants */}
      {restaurants.length >= 4 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#171717]">
                Popular Restaurants Near You
              </h2>
              <p className="text-xs text-[#777777]">Top-rated kitchens in {user.city} matching your profile</p>
            </div>
            <span className="text-xs font-semibold text-[#777777]">{restaurants.length} places</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {trending.map((r) => (
              <RestaurantCard
                key={`top-${r.id}`}
                restaurant={r}
                isFavorite={favorites.includes(r.id)}
                onToggleFavorite={onToggleFavorite}
                onSelect={onSelectRestaurant}
              />
            ))}
          </div>
        </section>
      )}

      {/* Fastest Delivery */}
      {restaurants.length >= 6 && (
        <section className="space-y-4">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#171717]">
              Fastest Delivery
            </h2>
            <p className="text-xs text-[#777777]">Lowest prep + travel time to your address</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {fastest.map((r) => (
              <RestaurantCard
                key={`fast-${r.id}`}
                restaurant={r}
                isFavorite={favorites.includes(r.id)}
                onToggleFavorite={onToggleFavorite}
                onSelect={onSelectRestaurant}
              />
            ))}
          </div>
        </section>
      )}

      {/* Explore All Restaurants */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#171717]">
            Explore All Restaurants
          </h2>
          <span className="text-xs text-[#777777]">{restaurants.length} open</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {restaurants.map((r) => (
            <RestaurantCard
              key={r.id}
              restaurant={r}
              isFavorite={favorites.includes(r.id)}
              onToggleFavorite={onToggleFavorite}
              onSelect={onSelectRestaurant}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
