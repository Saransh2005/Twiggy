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

export interface User {
  id: string;
  email: string;
  password_hash: string;
  name: string;
  phone?: string;
  address: string;
  city: string;
  lat: number;
  lng: number;
  diet: DietType;
  allergens: string[];
  budget: number;
  spice_preference: number; // 1 (mild) to 5 (extra spicy)
  favorite_cuisines: string[];
  saved_addresses: SavedAddress[];
  favorites: string[];
  created_at: string;
}

export type PublicUser = Omit<User, 'password_hash'>;

export interface Restaurant {
  id: string;
  name: string;
  city: string;
  address?: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

export interface Dish {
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
}

export interface CartItem {
  id: string;
  user_id: string;
  dish_id: string;
  restaurant_id: string;
  quantity: number;
  dish_name: string;
  restaurant_name: string;
  price: number;
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  prep_minutes: number;
}

export interface OrderItem {
  dish_id: string;
  dish_name: string;
  quantity: number;
  price: number;
  veg_type: VegType;
}

export interface Order {
  id: string;
  user_id: string;
  restaurant_id: string;
  restaurant_name: string;
  items: OrderItem[];
  total_amount: number;
  delivery_address: string;
  eta_minutes: number;
  status: OrderStatus;
  confirmation_id: string;
  created_at: string;
  updated_at: string;
}

export const CITY_COORDS: Record<string, { lat: number; lng: number }> = {
  Bengaluru: { lat: 12.9716, lng: 77.5946 },
  Mumbai: { lat: 19.076, lng: 72.8777 },
  Delhi: { lat: 28.6139, lng: 77.209 },
  Hyderabad: { lat: 17.385, lng: 78.4867 },
  Chennai: { lat: 13.0827, lng: 80.2707 },
  Pune: { lat: 18.5204, lng: 73.8567 },
};
