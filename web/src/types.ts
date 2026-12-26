export type DietType = 'veg' | 'jain' | 'eggetarian' | 'nonveg';
export type VegType = 'veg' | 'egg' | 'nonveg';
export type OrderStatus =
  | 'PLACED'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export interface SavedAddress {
  id: string;
  label: string;
  address: string;
  city: string;
  lat: number;
  lng: number;
}

export interface MongoStatusUI {
  enabled: boolean;
  connected: boolean;
  dbName: string | null;
  error: string | null;
}

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  phone?: string;
  address: string;
  city: string;
  lat?: number;
  lng?: number;
  diet: DietType;
  allergens: string[];
  budget: number;
  spice_preference?: number;
  favorite_cuisines?: string[];
  saved_addresses?: SavedAddress[];
  favorites?: string[];
}

export interface DishItem {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
  eta_minutes: number;
  diet_compatible?: boolean;
  allergen_conflicts?: string[];
}

export interface RestaurantCardData {
  id: string;
  name: string;
  city: string;
  address?: string;
  lat: number;
  lng: number;
  cuisine: string;
  description: string;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
  travel_minutes: number;
  estimated_eta_minutes: number;
  matching_dishes_count: number;
  sample_matching_dishes: DishItem[];
  image_url?: string | null;
}

export interface LiveWeatherUI {
  city: string;
  temperature_c: number;
  windspeed_kmh: number;
  condition: string;
  suggestion: string;
}

export interface ToolTrace {
  id: string;
  name: string;
  args: Record<string, unknown>;
  result: unknown;
  isError: boolean;
  durationMs: number;
}

export interface ChatMessageUI {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  toolTraces?: ToolTrace[];
  pendingTools?: Array<{ name: string; args: Record<string, unknown> }>;
}

export interface CartItemUI {
  id: string;
  dish_id: string;
  dish_name: string;
  restaurant_id: string;
  restaurant_name: string;
  quantity: number;
  price: number;
  veg_type: VegType;
  spice_level: number;
}

export interface CartState {
  items: CartItemUI[];
  restaurant_id: string | null;
  restaurant_name: string | null;
  total_amount: number;
  estimated_eta_minutes: number | null;
}

export interface OrderPreviewUI {
  confirmation_id: string;
  expires_at: string;
  restaurant_id: string;
  restaurant_name: string;
  items: CartItemUI[];
  total_amount: number;
  delivery_address: string;
  estimated_eta_minutes: number;
  requires_high_value_ack: boolean;
  warnings: string[];
}

export interface OrderUI {
  id: string;
  restaurant_name: string;
  items: Array<{ dish_id: string; dish_name: string; quantity: number; price: number }>;
  total_amount: number;
  delivery_address: string;
  eta_minutes: number;
  status: OrderStatus;
  created_at: string;
}

export interface FilterState {
  query: string;
  category: string;
  vegOnly: boolean;
  dietOverride: DietType | null;
  maxPrice: number | null;
  minRating: number | null;
  maxEta: number | null;
  peanutFree: boolean;
  spicyOnly: boolean;
  cuisine: string;
}

export function getRestaurantOffer(id: string): string | null {
  const num = parseInt(id.replace(/\D/g, ''), 10) || 0;
  if (num % 3 === 0) return '20% OFF up to ₹100';
  if (num % 5 === 0) return 'FREE DELIVERY';
  if (num % 4 === 0) return '₹75 OFF above ₹299';
  return null;
}

export function getApproxDistanceKm(travelMinutes: number): string {
  return ((travelMinutes / 60) * 25).toFixed(1);
}

export function getRestaurantMapsUrl(restaurant: Pick<RestaurantCardData, 'name' | 'city'>): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${restaurant.name}, ${restaurant.city}`)}`;
}
