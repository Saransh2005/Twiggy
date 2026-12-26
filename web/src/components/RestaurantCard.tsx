import React from 'react';
import { motion } from 'framer-motion';
import { Clock, ExternalLink, Heart, MapPin, ShieldCheck, Star } from 'lucide-react';
import { RestaurantCardData, getApproxDistanceKm, getRestaurantOffer } from '../types';

interface RestaurantCardProps {
  restaurant: RestaurantCardData;
  isFavorite: boolean;
  onToggleFavorite: (id: string) => void;
  onSelect: (r: RestaurantCardData) => void;
}

export function RestaurantCard({
  restaurant,
  isFavorite,
  onToggleFavorite,
  onSelect,
}: RestaurantCardProps) {
  const offer = getRestaurantOffer(restaurant.id);
  const minDishPrice = restaurant.sample_matching_dishes.length
    ? Math.min(...restaurant.sample_matching_dishes.map((d) => d.price))
    : 200;
  const distKm = getApproxDistanceKm(restaurant.travel_minutes);

  return (
    <motion.article
      whileHover={{ y: -4 }}
      transition={{ duration: 0.2 }}
      onClick={() => onSelect(restaurant)}
      className="group bg-white rounded-2xl border border-neutral-200/80 overflow-hidden shadow-xs hover:shadow-xl transition-shadow cursor-pointer flex flex-col"
    >
      {/* Image Container */}
      <div className="relative h-48 overflow-hidden bg-gradient-to-br from-rose-100 to-orange-100">
        {restaurant.image_url && (
          <img
            src={restaurant.image_url}
            alt={restaurant.name}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />

        {/* Favourite Heart Button */}
        <motion.button
          whileTap={{ scale: 0.8 }}
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(restaurant.id);
          }}
          aria-label={isFavorite ? 'Remove from favourites' : 'Add to favourites'}
          className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/90 backdrop-blur-xs flex items-center justify-center shadow-sm hover:bg-white transition"
        >
          <Heart
            className={`w-4 h-4 transition ${
              isFavorite ? 'fill-[#E63946] text-[#E63946]' : 'text-[#171717]'
            }`}
          />
        </motion.button>

        {/* Offer Badge */}
        {offer && (
          <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-lg bg-[#E63946] text-white text-[11px] font-bold tracking-wide shadow-sm">
            {offer}
          </div>
        )}

        {/* ETA Pill */}
        <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-lg bg-white/95 text-[#171717] text-[11px] font-semibold flex items-center gap-1 shadow-sm">
          <Clock className="w-3 h-3 text-[#FF5A1F]" />
          {restaurant.estimated_eta_minutes} mins
        </div>
      </div>

      {/* Card Body */}
      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div>
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display font-bold text-base text-[#171717] truncate group-hover:text-[#E63946] transition-colors">
              {restaurant.name}
            </h3>
            <span className="px-2 py-0.5 rounded-lg bg-[#0F9F6E] text-white text-xs font-bold flex items-center gap-0.5 shrink-0">
              {restaurant.rating.toFixed(1)}
              <Star className="w-3 h-3 fill-current" />
            </span>
          </div>

          <div className="flex items-center justify-between text-xs text-[#777777] mt-1">
            <span className="truncate">{restaurant.cuisine}</span>
            <span className="shrink-0 font-medium text-[#171717]">
              From ₹{minDishPrice} • {'₹'.repeat(restaurant.price_band)}
            </span>
          </div>

          <div className="flex items-start justify-between gap-2 text-[11px] text-[#777777] mt-2">
            <span className="inline-flex items-start gap-1 min-w-0">
              <MapPin className="w-3 h-3 text-[#E63946] shrink-0 mt-0.5" />
              <span className="line-clamp-1" title={restaurant.address || restaurant.city}>
                {restaurant.address || restaurant.city}
              </span>
            </span>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${restaurant.lat},${restaurant.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-0.5 text-[#E63946] hover:underline font-medium shrink-0"
              title="View restaurant on Google Maps"
            >
              Map <ExternalLink className="w-2.5 h-2.5" />
            </a>
          </div>
        </div>

        <div className="pt-2.5 border-t border-neutral-100 flex items-center justify-between text-[11px]">
          <span className="inline-flex items-center gap-1 text-[#0F9F6E] font-medium">
            <ShieldCheck className="w-3.5 h-3.5" />
            {restaurant.matching_dishes_count} safe dishes
          </span>
          <span className="inline-flex items-center gap-1 text-[#777777]">
            {distKm} km away
          </span>
        </div>
      </div>
    </motion.article>
  );
}
