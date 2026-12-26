import { getDb } from '../db/index.js';
import { syncLiveCatalogToMongo } from '../db/mongo.js';
import { CITY_COORDS } from '../types.js';

export interface LiveMeal {
  id: string;
  name: string;
  thumbnail: string;
  category?: string;
  area?: string;
}

export interface LiveWeather {
  city: string;
  temperature_c: number;
  windspeed_kmh: number;
  weather_code: number;
  condition: string;
  suggestion: string;
}

export interface GeocodedPlace {
  display_name: string;
  city: string;
  lat: number;
  lng: number;
}

const mealCache = new Map<string, { data: LiveMeal[]; expiresAt: number }>();
const inFlightMealRequests = new Map<string, Promise<LiveMeal[]>>();
const weatherCache = new Map<string, { data: LiveWeather; expiresAt: number }>();

const CUISINE_TO_MEALDB_URL: Record<string, string> = {
  Biryani: 'https://www.themealdb.com/api/json/v1/1/filter.php?a=India',
  'South Indian': 'https://www.themealdb.com/api/json/v1/1/filter.php?a=India',
  'North Indian': 'https://www.themealdb.com/api/json/v1/1/filter.php?a=India',
  'Street Food': 'https://www.themealdb.com/api/json/v1/1/filter.php?a=India',
  Chinese: 'https://www.themealdb.com/api/json/v1/1/filter.php?a=China',
  Seafood: 'https://www.themealdb.com/api/json/v1/1/filter.php?c=Seafood',
  Desserts: 'https://www.themealdb.com/api/json/v1/1/filter.php?c=Dessert',
  Healthy: 'https://www.themealdb.com/api/json/v1/1/filter.php?c=Vegetarian',
};

async function fetchJsonWithTimeout(url: string, timeoutMs = 8000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function getLiveMealsByCuisine(cuisine: string): Promise<LiveMeal[]> {
  const url = CUISINE_TO_MEALDB_URL[cuisine] || 'https://www.themealdb.com/api/json/v1/1/filter.php?a=India';
  const cached = mealCache.get(url);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const existingFlight = inFlightMealRequests.get(url);
  if (existingFlight) {
    return existingFlight;
  }

  const promise = (async () => {
    try {
      const json = (await fetchJsonWithTimeout(url)) as {
        meals?: Array<{ idMeal: string; strMeal: string; strMealThumb: string }>;
      };
      const meals: LiveMeal[] = (json.meals || [])
        .filter((m) => Boolean(m.strMealThumb))
        .map((m) => ({
          id: m.idMeal,
          name: m.strMeal,
          thumbnail: m.strMealThumb,
        }));
      if (meals.length > 0) {
        mealCache.set(url, { data: meals, expiresAt: Date.now() + 15 * 60 * 1000 });
      }
      return meals;
    } catch {
      return cached?.data || [];
    } finally {
      inFlightMealRequests.delete(url);
    }
  })();

  inFlightMealRequests.set(url, promise);
  return promise;
}

export async function searchLiveMeals(query: string): Promise<LiveMeal[]> {
  const q = query.trim();
  if (!q) return getLiveMealsByCuisine('North Indian');
  const cacheKey = `search:${q.toLowerCase()}`;
  const cached = mealCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  try {
    const json = (await fetchJsonWithTimeout(
      `https://www.themealdb.com/api/json/v1/1/search.php?s=${encodeURIComponent(q)}`
    )) as {
      meals?: Array<{
        idMeal: string;
        strMeal: string;
        strMealThumb: string;
        strCategory?: string;
        strArea?: string;
      }>;
    };
    const meals: LiveMeal[] = (json.meals || []).map((m) => ({
      id: m.idMeal,
      name: m.strMeal,
      thumbnail: m.strMealThumb,
      category: m.strCategory,
      area: m.strArea,
    }));
    mealCache.set(cacheKey, { data: meals, expiresAt: Date.now() + 10 * 60 * 1000 });
    return meals;
  } catch {
    return [];
  }
}

export async function getLiveImageForRestaurant(cuisine: string, restaurantId: string): Promise<string | null> {
  const meals = await getLiveMealsByCuisine(cuisine);
  if (meals.length === 0) return null;
  const num = parseInt(restaurantId.replace(/\D/g, ''), 10) || 0;
  return meals[num % meals.length].thumbnail;
}

function describeWeatherCode(code: number, tempC: number): { condition: string; suggestion: string } {
  if (code >= 51 && code <= 99) {
    return {
      condition: 'Rainy / Showers',
      suggestion: 'Rainy weather — perfect for hot Biryani, Street Food, or spicy North Indian!',
    };
  }
  if (tempC >= 30) {
    return {
      condition: 'Warm & Sunny',
      suggestion: 'Warm outside — try light South Indian, Healthy bowls, or chilled Desserts!',
    };
  }
  if (tempC <= 20) {
    return {
      condition: 'Cool & Pleasant',
      suggestion: 'Cool weather — great time for sizzling Chinese or rich curries!',
    };
  }
  return {
    condition: 'Pleasant',
    suggestion: 'Great weather — explore top-rated dishes near you!',
  };
}

export async function getLiveCityWeather(city: string): Promise<LiveWeather | null> {
  const coords = CITY_COORDS[city] || CITY_COORDS.Bengaluru;
  const cached = weatherCache.get(city);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lng}&current_weather=true`;
    const json = (await fetchJsonWithTimeout(url)) as {
      current_weather?: { temperature: number; windspeed: number; weathercode: number };
    };
    if (!json.current_weather) return null;
    const { temperature, windspeed, weathercode } = json.current_weather;
    const desc = describeWeatherCode(weathercode, temperature);
    const data: LiveWeather = {
      city,
      temperature_c: temperature,
      windspeed_kmh: windspeed,
      weather_code: weathercode,
      condition: desc.condition,
      suggestion: desc.suggestion,
    };
    weatherCache.set(city, { data, expiresAt: Date.now() + 10 * 60 * 1000 });
    return data;
  } catch {
    return cached?.data || null;
  }
}

function extractCityName(addr: Record<string, string> | undefined, fallback: string): string {
  if (!addr) return fallback;
  return addr.city || addr.town || addr.state_district || addr.county || addr.state || fallback;
}

export async function geocodeLocation(query: string): Promise<GeocodedPlace[]> {
  const q = query.trim();
  if (!q) return [];
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=5&addressdetails=1`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'TwiggyGenie/1.0' },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return [];
    const rows = (await res.json()) as Array<{
      display_name: string;
      lat: string;
      lon: string;
      address?: Record<string, string>;
    }>;
    return rows.map((r) => ({
      display_name: r.display_name,
      city: extractCityName(r.address, 'Bengaluru'),
      lat: Number(r.lat),
      lng: Number(r.lon),
    }));
  } catch {
    return [];
  }
}

export async function reverseGeocodeLocation(lat: number, lng: number): Promise<GeocodedPlace> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const url = `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&addressdetails=1`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'TwiggyGenie/1.0' },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error('Reverse geocode failed');
    const data = (await res.json()) as {
      display_name?: string;
      address?: Record<string, string>;
    };
    return {
      display_name: data.display_name || `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
      city: extractCityName(data.address, 'Bengaluru'),
      lat,
      lng,
    };
  } catch {
    return {
      display_name: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
      city: 'Bengaluru',
      lat,
      lng,
    };
  }
}

const nearbySyncCache = new Map<string, number>();

const CUISINE_KEYWORDS: Array<{ match: RegExp; cuisine: string }> = [
  { match: /biryani|mughlai|kebab|nawabi/i, cuisine: 'Biryani' },
  { match: /dosa|idli|udupi|south|sagar/i, cuisine: 'South Indian' },
  { match: /chinese|wok|noodle|momo|dimsum|asian/i, cuisine: 'Chinese' },
  { match: /chaat|dhaba|street|bikaner|haldiram|snack/i, cuisine: 'Street Food' },
  { match: /cake|bakery|sweet|dessert|ice cream|gelato/i, cuisine: 'Desserts' },
  { match: /sea|fish|coastal|prawn/i, cuisine: 'Seafood' },
  { match: /salad|healthy|bowl|subway|fit/i, cuisine: 'Healthy' },
];

function inferCuisine(name: string): string {
  for (const rule of CUISINE_KEYWORDS) {
    if (rule.match.test(name)) return rule.cuisine;
  }
  return 'North Indian';
}

const LIVE_MENU_TEMPLATES = [
  { suffix: 'Paneer Tikka Masala', veg_type: 'veg', jain: false, spice: 3, allergens: ['dairy'], price: 260, prep: 15, rating: 4.5 },
  { suffix: 'Jain Dal Tadka & Jeera Rice', veg_type: 'veg', jain: true, spice: 2, allergens: [], price: 210, prep: 12, rating: 4.4 },
  { suffix: 'Crispy Veg Hakka Noodles', veg_type: 'veg', jain: false, spice: 3, allergens: ['gluten', 'soy'], price: 195, prep: 14, rating: 4.3 },
  { suffix: 'Special Dum Biryani', veg_type: 'nonveg', jain: false, spice: 4, allergens: ['dairy'], price: 290, prep: 18, rating: 4.6 },
  { suffix: 'Masala Dosa & Chutney', veg_type: 'veg', jain: true, spice: 2, allergens: [], price: 155, prep: 10, rating: 4.5 },
  { suffix: 'Butter Chicken Bowl', veg_type: 'nonveg', jain: false, spice: 3, allergens: ['dairy', 'tree_nut'], price: 320, prep: 18, rating: 4.7 },
  { suffix: 'Egg Fried Rice', veg_type: 'egg', jain: false, spice: 2, allergens: ['egg', 'soy'], price: 185, prep: 12, rating: 4.2 },
  { suffix: 'Gulab Jamun (2 pcs)', veg_type: 'veg', jain: true, spice: 1, allergens: ['dairy', 'gluten'], price: 110, prep: 8, rating: 4.6 },
] as const;

export async function syncLiveNearbyRestaurants(lat: number, lng: number, city: string): Promise<number> {
  const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  const lastSync = nearbySyncCache.get(key);
  if (lastSync && Date.now() - lastSync < 15 * 60 * 1000) {
    return 0;
  }

  const db = getDb();
  // Remove previously cached unverified lowercase junk nodes like 'germanus'
  try {
    db.exec(`DELETE FROM dishes WHERE restaurant_id IN (SELECT id FROM restaurants WHERE id LIKE 'OSM_%' AND LOWER(name) = 'germanus')`);
    db.exec(`DELETE FROM restaurants WHERE id LIKE 'OSM_%' AND LOWER(name) = 'germanus'`);
  } catch {
    // ignore cleanup error if referenced by existing order
  }

  const googleKey = process.env.GOOGLE_PLACES_API_KEY;
  type NearbyPlaceInput = {
    id: string;
    name: string;
    address: string;
    lat: number;
    lng: number;
    rating: number;
    cuisineHint?: string;
    openHours?: string;
  };
  const places: NearbyPlaceInput[] = [];

  if (googleKey) {
    try {
      const gUrl = `https://maps.googleapis.com/maps/api/place/nearbysearch/json?location=${lat},${lng}&radius=5000&type=restaurant&key=${encodeURIComponent(googleKey)}`;
      const json = (await fetchJsonWithTimeout(gUrl, 6500)) as {
        results?: Array<{
          place_id: string;
          name: string;
          vicinity?: string;
          rating?: number;
          geometry?: { location: { lat: number; lng: number } };
        }>;
      };
      for (const p of json.results || []) {
        if (!p.geometry?.location) continue;
        places.push({
          id: `G_${p.place_id}`,
          name: p.name,
          address: p.vicinity || city,
          lat: p.geometry.location.lat,
          lng: p.geometry.location.lng,
          rating: p.rating ?? 4.2,
        });
      }
    } catch {
      // Fall back to OpenStreetMap Nominatim below
    }
  }

  if (places.length === 0) {
    const delta = 0.08; // ~8-9 km bounding box around user pin
    const viewbox = `${lng - delta},${lat + delta},${lng + delta},${lat - delta}`;
    const urls = [
      `https://nominatim.openstreetmap.org/search?q=restaurant&format=json&limit=16&viewbox=${viewbox}&bounded=1&addressdetails=1&extratags=1`,
      `https://nominatim.openstreetmap.org/search?q=cafe&format=json&limit=8&viewbox=${viewbox}&bounded=1&addressdetails=1&extratags=1`,
    ];

    for (const url of urls) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 6500);
        const res = await fetch(url, {
          headers: { 'User-Agent': 'TwiggyGenie/1.0' },
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (!res.ok) continue;

        const rows = (await res.json()) as Array<{
          place_id: number;
          name?: string;
          display_name: string;
          lat: string;
          lon: string;
          extratags?: Record<string, string> | null;
        }>;

        for (const r of rows) {
          const rawName = (r.name || r.display_name.split(',')[0] || '').trim();
          if (!rawName || rawName.toLowerCase() === 'restaurant') continue;
          // Skip unverified single-word/all-lowercase OSM spam nodes without metadata
          const hasMetadata = Boolean(
            r.extratags && (r.extratags.cuisine || r.extratags.phone || r.extratags.opening_hours || r.extratags.food)
          );
          if (!hasMetadata && rawName === rawName.toLowerCase()) continue;
          if (/\d/.test(rawName) && !hasMetadata) continue;

          places.push({
            id: `OSM_${r.place_id}`,
            name: rawName.charAt(0).toUpperCase() + rawName.slice(1),
            address: r.display_name,
            lat: Number(r.lat),
            lng: Number(r.lon),
            rating: Number((4.0 + ((r.place_id % 9) * 0.1)).toFixed(1)),
            cuisineHint: r.extratags?.cuisine,
            openHours: r.extratags?.opening_hours,
          });
        }
      } catch {
        // continue
      }
    }
  }

  if (places.length === 0) return 0;

  try {
    const insertRest = db.prepare(`
      INSERT OR IGNORE INTO restaurants (id, name, city, address, cuisine, description, lat, lng, rating, open_hours, is_open, price_band)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);
    const updateAddress = db.prepare(`
      UPDATE restaurants SET address = ? WHERE id = ? AND (address IS NULL OR address = '')
    `);
    const insertDish = db.prepare(`
      INSERT OR IGNORE INTO dishes (id, restaurant_id, name, veg_type, jain_friendly, spice_level, allergens, price, prep_minutes, rating)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    let added = 0;
    const seenNames = new Set<string>();
    const syncedRests: Array<Record<string, unknown>> = [];
    const syncedDishes: Array<Record<string, unknown>> = [];
    const tx = db.transaction(() => {
      for (let i = 0; i < places.length; i++) {
        const p = places[i];
        const normKey = p.name.toLowerCase().replace(/s$/, '');
        if (seenNames.has(normKey)) continue;
        seenNames.add(normKey);

        const cuisine = inferCuisine(`${p.name} ${p.cuisineHint || ''}`);
        const priceBand = (i % 3) + 1;
        const openHours = p.openHours || '10:00-23:00';
        const desc = `${cuisine} kitchen near ${city}`;

        const info = insertRest.run(
          p.id,
          p.name,
          city,
          p.address,
          cuisine,
          desc,
          p.lat,
          p.lng,
          p.rating,
          openHours,
          priceBand
        );

        if (info.changes === 0) {
          updateAddress.run(p.address, p.id);
        }

        if (info.changes > 0) {
          added++;
          syncedRests.push({
            id: p.id,
            name: p.name,
            city,
            address: p.address,
            cuisine,
            description: desc,
            lat: p.lat,
            lng: p.lng,
            rating: p.rating,
            open_hours: openHours,
            is_open: 1,
            price_band: priceBand,
          });
          LIVE_MENU_TEMPLATES.forEach((tpl, idx) => {
            const dishId = `${p.id}_D${idx + 1}`;
            const price = tpl.price + (i % 4) * 10;
            const allergensJson = JSON.stringify(tpl.allergens);
            insertDish.run(
              dishId,
              p.id,
              tpl.suffix,
              tpl.veg_type,
              tpl.jain ? 1 : 0,
              tpl.spice,
              allergensJson,
              price,
              tpl.prep,
              tpl.rating
            );
            syncedDishes.push({
              id: dishId,
              restaurant_id: p.id,
              name: tpl.suffix,
              veg_type: tpl.veg_type,
              jain_friendly: tpl.jain ? 1 : 0,
              spice_level: tpl.spice,
              allergens: allergensJson,
              price,
              prep_minutes: tpl.prep,
              rating: tpl.rating,
            });
          });
        }
      }
    });

    tx();
    void syncLiveCatalogToMongo(syncedRests, syncedDishes);
    nearbySyncCache.set(key, Date.now());
    return added;
  } catch {
    return 0;
  }
}
