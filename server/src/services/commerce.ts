import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { getDb } from '../db/index.js';
import { syncCartToMongo, syncOrderToMongo } from '../db/mongo.js';
import { CITY_COORDS, CartItem, DietType, Dish, Order, OrderItem, OrderStatus, Restaurant, User } from '../types.js';

export const orderEvents = new EventEmitter();

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function computeTravelMinutes(user: Pick<User, 'lat' | 'lng'>, restaurant: Pick<Restaurant, 'lat' | 'lng'>): number {
  const km = haversineKm(user.lat, user.lng, restaurant.lat, restaurant.lng);
  // ~25 km/h average city delivery speed, minimum 5 mins
  return Math.max(5, Math.round((km / 25) * 60));
}

export function isDishAllowedForDiet(dish: Pick<Dish, 'veg_type' | 'jain_friendly'>, diet: DietType): boolean {
  switch (diet) {
    case 'jain':
      return dish.veg_type === 'veg' && Boolean(dish.jain_friendly);
    case 'veg':
      return dish.veg_type === 'veg';
    case 'eggetarian':
      return dish.veg_type === 'veg' || dish.veg_type === 'egg';
    case 'nonveg':
      return true;
    default:
      return false;
  }
}

export function findAllergenConflicts(dishAllergens: string[], userAllergens: string[]): string[] {
  const userSet = new Set(userAllergens.map((a) => a.toLowerCase().trim()));
  return dishAllergens.filter((a) => userSet.has(a.toLowerCase().trim()));
}

function rowToRestaurant(row: Record<string, unknown>): Restaurant {
  const city = String(row.city);
  const lat = Number(row.lat);
  const lng = Number(row.lng);
  const rawAddr = row.address ? String(row.address).trim() : '';
  return {
    id: String(row.id),
    name: String(row.name),
    city,
    address: rawAddr || `${city} • ${lat.toFixed(4)}, ${lng.toFixed(4)}`,
    cuisine: String(row.cuisine),
    description: String(row.description),
    lat,
    lng,
    rating: Number(row.rating),
    open_hours: String(row.open_hours),
    is_open: Boolean(row.is_open),
    price_band: Number(row.price_band),
  };
}

function rowToDish(row: Record<string, unknown>): Dish {
  return {
    id: String(row.id),
    restaurant_id: String(row.restaurant_id),
    name: String(row.name),
    veg_type: row.veg_type as Dish['veg_type'],
    jain_friendly: Boolean(row.jain_friendly),
    spice_level: Number(row.spice_level),
    allergens: JSON.parse(String(row.allergens || '[]')),
    price: Number(row.price),
    prep_minutes: Number(row.prep_minutes),
    rating: Number(row.rating),
  };
}

export interface SearchRestaurantsParams {
  query?: string;
  city?: string;
  cuisine?: string;
  veg_only?: boolean;
  max_price?: number;
  min_rating?: number;
  max_eta_minutes?: number;
  min_spice?: number;
  max_spice?: number;
  exclude_allergen?: string;
  include_closed?: boolean;
  limit?: number;
}

export interface RestaurantSearchResult extends Restaurant {
  travel_minutes: number;
  estimated_eta_minutes: number;
  matching_dishes_count: number;
  sample_matching_dishes: Array<Dish & { eta_minutes: number }>;
}

export function searchRestaurants(user: User, params: SearchRestaurantsParams = {}): RestaurantSearchResult[] {
  const db = getDb();
  let rows: Record<string, unknown>[];

  if (params.city) {
    rows = db
      .prepare('SELECT * FROM restaurants WHERE LOWER(city) = LOWER(?)')
      .all(params.city) as Record<string, unknown>[];
  } else {
    // Prefer restaurants actually near (user.lat, user.lng) within ~25km, or matching user.city
    const allRows = db.prepare('SELECT * FROM restaurants').all() as Record<string, unknown>[];
    const nearbyRows = allRows.filter(
      (r) => haversineKm(user.lat, user.lng, Number(r.lat), Number(r.lng)) <= 25
    );
    if (nearbyRows.length > 0) {
      rows = nearbyRows;
    } else {
      rows = allRows.filter((r) => String(r.city).toLowerCase() === user.city.toLowerCase());
    }

    // Final fallback to nearest seeded city if still empty
    if (rows.length === 0) {
      let nearestCity = 'Bengaluru';
      let minDist = Infinity;
      for (const [cName, coords] of Object.entries(CITY_COORDS)) {
        const d = haversineKm(user.lat, user.lng, coords.lat, coords.lng);
        if (d < minDist) {
          minDist = d;
          nearestCity = cName;
        }
      }
      rows = allRows.filter((r) => String(r.city).toLowerCase() === nearestCity.toLowerCase());
    }
  }

  const results: RestaurantSearchResult[] = [];
  const seenLiveNames = new Set<string>();

  for (const rRow of rows) {
    const restaurant = rowToRestaurant(rRow);
    if (restaurant.id.startsWith('OSM_') || restaurant.id.startsWith('G_')) {
      const norm = restaurant.name.toLowerCase().replace(/s$/, '');
      if (seenLiveNames.has(norm)) continue;
      seenLiveNames.add(norm);
    }
    if (!params.include_closed && !restaurant.is_open) continue;
    if (params.cuisine && !restaurant.cuisine.toLowerCase().includes(params.cuisine.toLowerCase())) continue;
    if (params.min_rating && restaurant.rating < params.min_rating) continue;

    const travelMinutes = computeTravelMinutes(user, restaurant);
    const dishRows = db
      .prepare('SELECT * FROM dishes WHERE restaurant_id = ?')
      .all(restaurant.id) as Record<string, unknown>[];

    const allDishes = dishRows.map(rowToDish);

    // Filter dishes respecting user's diet & allergens + search filters
    const matchingDishes = allDishes.filter((d) => {
      if (!isDishAllowedForDiet(d, user.diet)) return false;
      if (params.veg_only && d.veg_type !== 'veg') return false;
      if (findAllergenConflicts(d.allergens, user.allergens).length > 0) return false;
      if (params.exclude_allergen && findAllergenConflicts(d.allergens, [params.exclude_allergen]).length > 0) {
        return false;
      }
      if (params.max_price && d.price > params.max_price) return false;
      if (params.min_spice && d.spice_level < params.min_spice) return false;
      if (params.max_spice && d.spice_level > params.max_spice) return false;
      const eta = d.prep_minutes + travelMinutes;
      if (params.max_eta_minutes && eta > params.max_eta_minutes) return false;
      if (params.query) {
        const q = params.query.toLowerCase();
        const nameMatch = restaurant.name.toLowerCase().includes(q);
        const cuisineMatch = restaurant.cuisine.toLowerCase().includes(q);
        const dishMatch = d.name.toLowerCase().includes(q);
        if (!nameMatch && !cuisineMatch && !dishMatch) return false;
      }
      return true;
    });

    if (matchingDishes.length === 0) continue;

    const minEta = Math.min(...matchingDishes.map((d) => d.prep_minutes + travelMinutes));
    results.push({
      ...restaurant,
      travel_minutes: travelMinutes,
      estimated_eta_minutes: minEta,
      matching_dishes_count: matchingDishes.length,
      sample_matching_dishes: matchingDishes
        .sort((a, b) => b.rating - a.rating)
        .slice(0, 5)
        .map((d) => ({ ...d, eta_minutes: d.prep_minutes + travelMinutes })),
    });
  }

  results.sort((a, b) => b.rating - a.rating || a.estimated_eta_minutes - b.estimated_eta_minutes);
  return results.slice(0, params.limit ?? 10);
}

export function getMenu(
  user: User,
  restaurantId: string,
  options: { safe_only?: boolean; query?: string; max_price?: number; min_spice?: number; max_spice?: number } = {}
): {
  restaurant: Restaurant & { travel_minutes: number };
  dishes: Array<Dish & { eta_minutes: number; diet_compatible: boolean; allergen_conflicts: string[] }>;
} {
  const db = getDb();
  const rRow = db.prepare('SELECT * FROM restaurants WHERE id = ?').get(restaurantId) as
    | Record<string, unknown>
    | undefined;
  if (!rRow) {
    throw new Error(`Restaurant ${restaurantId} not found`);
  }

  const restaurant = rowToRestaurant(rRow);
  const travelMinutes = computeTravelMinutes(user, restaurant);
  const dishRows = db.prepare('SELECT * FROM dishes WHERE restaurant_id = ?').all(restaurantId) as Record<
    string,
    unknown
  >[];

  let dishes = dishRows.map(rowToDish).map((d) => ({
    ...d,
    eta_minutes: d.prep_minutes + travelMinutes,
    diet_compatible: isDishAllowedForDiet(d, user.diet),
    allergen_conflicts: findAllergenConflicts(d.allergens, user.allergens),
  }));

  if (options.safe_only) {
    dishes = dishes.filter((d) => d.diet_compatible && d.allergen_conflicts.length === 0);
  }
  if (options.query) {
    const q = options.query.toLowerCase();
    dishes = dishes.filter((d) => d.name.toLowerCase().includes(q));
  }
  if (options.max_price !== undefined) {
    dishes = dishes.filter((d) => d.price <= options.max_price!);
  }
  if (options.min_spice !== undefined) {
    dishes = dishes.filter((d) => d.spice_level >= options.min_spice!);
  }
  if (options.max_spice !== undefined) {
    dishes = dishes.filter((d) => d.spice_level <= options.max_spice!);
  }

  return {
    restaurant: { ...restaurant, travel_minutes: travelMinutes },
    dishes,
  };
}

export function viewCart(user: User): {
  items: CartItem[];
  restaurant_id: string | null;
  restaurant_name: string | null;
  total_amount: number;
  estimated_eta_minutes: number | null;
} {
  const db = getDb();
  const rows = db
    .prepare(
      `
      SELECT c.id, c.user_id, c.dish_id, c.restaurant_id, c.quantity,
             d.name as dish_name, d.price, d.veg_type, d.jain_friendly, d.spice_level, d.allergens, d.prep_minutes,
             r.name as restaurant_name, r.lat as r_lat, r.lng as r_lng
      FROM cart_items c
      JOIN dishes d ON c.dish_id = d.id
      JOIN restaurants r ON c.restaurant_id = r.id
      WHERE c.user_id = ?
      ORDER BY c.created_at ASC
    `
    )
    .all(user.id) as Record<string, unknown>[];

  if (rows.length === 0) {
    return {
      items: [],
      restaurant_id: null,
      restaurant_name: null,
      total_amount: 0,
      estimated_eta_minutes: null,
    };
  }

  const items: CartItem[] = rows.map((r) => ({
    id: String(r.id),
    user_id: String(r.user_id),
    dish_id: String(r.dish_id),
    restaurant_id: String(r.restaurant_id),
    quantity: Number(r.quantity),
    dish_name: String(r.dish_name),
    restaurant_name: String(r.restaurant_name),
    price: Number(r.price),
    veg_type: r.veg_type as Dish['veg_type'],
    jain_friendly: Boolean(r.jain_friendly),
    spice_level: Number(r.spice_level),
    allergens: JSON.parse(String(r.allergens || '[]')),
    prep_minutes: Number(r.prep_minutes),
  }));

  const totalAmount = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const travelMinutes = computeTravelMinutes(user, {
    lat: Number(rows[0].r_lat),
    lng: Number(rows[0].r_lng),
  });
  const maxPrep = Math.max(...items.map((i) => i.prep_minutes));

  return {
    items,
    restaurant_id: items[0].restaurant_id,
    restaurant_name: items[0].restaurant_name,
    total_amount: totalAmount,
    estimated_eta_minutes: maxPrep + travelMinutes,
  };
}

export class GuardrailError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export function addToCart(
  user: User,
  dishId: string,
  quantity = 1,
  options: { replace_cart?: boolean } = {}
): ReturnType<typeof viewCart> {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
    throw new GuardrailError('INVALID_QUANTITY', 'Quantity must be an integer between 1 and 50.');
  }

  const db = getDb();
  const dRow = db.prepare('SELECT * FROM dishes WHERE id = ?').get(dishId) as Record<string, unknown> | undefined;
  if (!dRow) {
    throw new GuardrailError('DISH_NOT_FOUND', `Dish ${dishId} not found.`);
  }
  const dish = rowToDish(dRow);

  const rRow = db.prepare('SELECT * FROM restaurants WHERE id = ?').get(dish.restaurant_id) as
    | Record<string, unknown>
    | undefined;
  if (!rRow) {
    throw new GuardrailError('RESTAURANT_NOT_FOUND', `Restaurant ${dish.restaurant_id} not found.`);
  }
  const restaurant = rowToRestaurant(rRow);

  // Guardrail 1: Closed restaurant cannot take orders
  if (!restaurant.is_open) {
    throw new GuardrailError(
      'RESTAURANT_CLOSED',
      `Restaurant "${restaurant.name}" (${restaurant.id}) is currently closed and cannot take orders.`
    );
  }

  // Guardrail 2: Diet enforcement in code
  if (!isDishAllowedForDiet(dish, user.diet)) {
    throw new GuardrailError(
      'DIET_VIOLATION',
      `Cannot add "${dish.name}" (${dish.id}): it is ${dish.veg_type}${dish.jain_friendly ? ', jain-friendly' : ''}, which violates your "${user.diet}" diet.`
    );
  }

  // Guardrail 3: Allergen enforcement in code
  const conflicts = findAllergenConflicts(dish.allergens, user.allergens);
  if (conflicts.length > 0) {
    throw new GuardrailError(
      'ALLERGEN_CONFLICT',
      `Cannot add "${dish.name}" (${dish.id}): contains your restricted allergen(s): ${conflicts.join(', ')}.`
    );
  }

  // Check existing cart restaurant
  const currentCart = viewCart(user);
  if (currentCart.restaurant_id && currentCart.restaurant_id !== restaurant.id) {
    if (options.replace_cart) {
      db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(user.id);
    } else {
      throw new GuardrailError(
        'DIFFERENT_RESTAURANT',
        `Your cart already has items from "${currentCart.restaurant_name}" (${currentCart.restaurant_id}). Clear cart or pass replace_cart=true to switch restaurants.`
      );
    }
  }

  const existingItem = db
    .prepare('SELECT id, quantity FROM cart_items WHERE user_id = ? AND dish_id = ?')
    .get(user.id, dish.id) as { id: string; quantity: number } | undefined;

  if (existingItem) {
    db.prepare('UPDATE cart_items SET quantity = ? WHERE id = ?').run(
      existingItem.quantity + quantity,
      existingItem.id
    );
  } else {
    db.prepare(
      'INSERT INTO cart_items (id, user_id, dish_id, restaurant_id, quantity, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(`ci_${crypto.randomUUID().slice(0, 10)}`, user.id, dish.id, restaurant.id, quantity, new Date().toISOString());
  }

  const updatedCart = viewCart(user);
  void syncCartToMongo(
    user.id,
    updatedCart.items.map((i) => ({ dish_id: i.dish_id, restaurant_id: i.restaurant_id, quantity: i.quantity }))
  );
  return updatedCart;
}

export function updateCartItemQuantity(user: User, dishId: string, quantity: number): ReturnType<typeof viewCart> {
  const db = getDb();
  if (quantity <= 0) {
    db.prepare('DELETE FROM cart_items WHERE user_id = ? AND dish_id = ?').run(user.id, dishId);
  } else {
    db.prepare('UPDATE cart_items SET quantity = ? WHERE user_id = ? AND dish_id = ?').run(quantity, user.id, dishId);
  }
  const updatedCart = viewCart(user);
  void syncCartToMongo(
    user.id,
    updatedCart.items.map((i) => ({ dish_id: i.dish_id, restaurant_id: i.restaurant_id, quantity: i.quantity }))
  );
  return updatedCart;
}

export function clearCart(user: User): void {
  const db = getDb();
  db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(user.id);
  void syncCartToMongo(user.id, []);
}

function computeCartHash(userId: string, items: CartItem[], totalAmount: number, address: string): string {
  const payload = JSON.stringify({
    userId,
    address,
    totalAmount,
    items: items.map((i) => ({ dish_id: i.dish_id, quantity: i.quantity, price: i.price })),
  });
  return crypto.createHash('sha256').update(payload).digest('hex');
}

export function previewOrder(user: User): {
  confirmation_id: string;
  expires_at: string;
  restaurant_id: string;
  restaurant_name: string;
  items: CartItem[];
  total_amount: number;
  delivery_address: string;
  estimated_eta_minutes: number;
  requires_high_value_ack: boolean;
  warnings: string[];
} {
  const cart = viewCart(user);
  if (cart.items.length === 0 || !cart.restaurant_id) {
    throw new GuardrailError('EMPTY_CART', 'Your cart is empty. Add dishes before previewing an order.');
  }

  const db = getDb();
  const rRow = db.prepare('SELECT is_open FROM restaurants WHERE id = ?').get(cart.restaurant_id) as
    | { is_open: number }
    | undefined;
  if (!rRow || !rRow.is_open) {
    throw new GuardrailError('RESTAURANT_CLOSED', 'The restaurant in your cart is currently closed.');
  }

  // Re-verify diet & allergens on every item in cart before issuing confirmation
  for (const item of cart.items) {
    if (!isDishAllowedForDiet(item, user.diet)) {
      throw new GuardrailError('DIET_VIOLATION', `Cart item "${item.dish_name}" violates your "${user.diet}" diet.`);
    }
    const conflicts = findAllergenConflicts(item.allergens, user.allergens);
    if (conflicts.length > 0) {
      throw new GuardrailError(
        'ALLERGEN_CONFLICT',
        `Cart item "${item.dish_name}" contains restricted allergen(s): ${conflicts.join(', ')}.`
      );
    }
  }

  const confirmationId = `conf_${crypto.randomUUID().slice(0, 12)}`;
  const expiresAtMs = Date.now() + 5 * 60 * 1000; // 5 minutes
  const requiresHighValueAck = cart.total_amount > 2000;
  const cartHash = computeCartHash(user.id, cart.items, cart.total_amount, user.address);

  db.prepare(`
    INSERT INTO order_confirmations (id, user_id, cart_hash, total_amount, items_json, requires_high_value_ack, expires_at, used, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(
    confirmationId,
    user.id,
    cartHash,
    cart.total_amount,
    JSON.stringify(cart.items),
    requiresHighValueAck ? 1 : 0,
    expiresAtMs,
    new Date().toISOString()
  );

  const warnings: string[] = [];
  if (requiresHighValueAck) {
    warnings.push(
      `Order total ₹${cart.total_amount} exceeds ₹2,000. Explicit re-confirmation from the user is required before placing.`
    );
  }
  if (cart.total_amount > user.budget) {
    warnings.push(`Order total ₹${cart.total_amount} exceeds your default budget of ₹${user.budget}.`);
  }

  return {
    confirmation_id: confirmationId,
    expires_at: new Date(expiresAtMs).toISOString(),
    restaurant_id: cart.restaurant_id,
    restaurant_name: cart.restaurant_name!,
    items: cart.items,
    total_amount: cart.total_amount,
    delivery_address: user.address,
    estimated_eta_minutes: cart.estimated_eta_minutes!,
    requires_high_value_ack: requiresHighValueAck,
    warnings,
  };
}

export function placeOrder(
  user: User,
  confirmationId: string,
  options: { high_value_confirmed?: boolean } = {}
): Order {
  if (!confirmationId) {
    throw new GuardrailError(
      'CONFIRMATION_REQUIRED',
      'place_order requires a valid, unexpired confirmation_id from preview_order.'
    );
  }

  const db = getDb();
  const conf = db
    .prepare('SELECT * FROM order_confirmations WHERE id = ? AND user_id = ?')
    .get(confirmationId, user.id) as Record<string, unknown> | undefined;

  if (!conf) {
    throw new GuardrailError('INVALID_CONFIRMATION', `Confirmation id "${confirmationId}" is invalid.`);
  }
  if (Number(conf.used) === 1) {
    throw new GuardrailError('CONFIRMATION_USED', `Confirmation id "${confirmationId}" has already been used.`);
  }
  if (Date.now() > Number(conf.expires_at)) {
    throw new GuardrailError('CONFIRMATION_EXPIRED', `Confirmation id "${confirmationId}" has expired. Run preview_order again.`);
  }

  const cart = viewCart(user);
  if (cart.items.length === 0 || !cart.restaurant_id) {
    throw new GuardrailError('EMPTY_CART', 'Cart is empty.');
  }

  const currentHash = computeCartHash(user.id, cart.items, cart.total_amount, user.address);
  if (currentHash !== String(conf.cart_hash)) {
    throw new GuardrailError(
      'CART_MODIFIED',
      'Your cart or address changed after preview_order. Please run preview_order again.'
    );
  }

  if (Number(conf.requires_high_value_ack) === 1 && !options.high_value_confirmed) {
    throw new GuardrailError(
      'HIGH_VALUE_CONFIRMATION_REQUIRED',
      `Order total ₹${cart.total_amount} is above ₹2,000. You must ask the user to explicitly confirm this high-value order and pass high_value_confirmed=true.`
    );
  }

  const orderId = `ORD-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const now = new Date().toISOString();
  const orderItems: OrderItem[] = cart.items.map((i) => ({
    dish_id: i.dish_id,
    dish_name: i.dish_name,
    quantity: i.quantity,
    price: i.price,
    veg_type: i.veg_type,
  }));

  const placeTx = db.transaction(() => {
    db.prepare('UPDATE order_confirmations SET used = 1 WHERE id = ?').run(confirmationId);
    db.prepare(`
      INSERT INTO orders (id, user_id, restaurant_id, restaurant_name, items_json, total_amount, delivery_address, eta_minutes, status, confirmation_id, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PLACED', ?, ?, ?)
    `).run(
      orderId,
      user.id,
      cart.restaurant_id,
      cart.restaurant_name,
      JSON.stringify(orderItems),
      cart.total_amount,
      user.address,
      cart.estimated_eta_minutes,
      confirmationId,
      now,
      now
    );
    db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(user.id);
  });

  placeTx();

  const order = trackOrder(user, orderId);
  void syncOrderToMongo(order);
  void syncCartToMongo(user.id, []);
  orderEvents.emit(`order:${order.id}`, order);
  orderEvents.emit(`user:${user.id}:orders`, order);
  return order;
}

function rowToOrder(row: Record<string, unknown>): Order {
  let status = row.status as OrderStatus;
  if (process.env.VERCEL && status !== 'CANCELLED' && status !== 'DELIVERED') {
    const ageSec = (Date.now() - new Date(String(row.created_at)).getTime()) / 1000;
    if (ageSec >= 50) status = 'DELIVERED';
    else if (ageSec >= 35) status = 'OUT_FOR_DELIVERY';
    else if (ageSec >= 20) status = 'PREPARING';
    else if (ageSec >= 8) status = 'ACCEPTED';
  }
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    restaurant_id: String(row.restaurant_id),
    restaurant_name: String(row.restaurant_name),
    items: JSON.parse(String(row.items_json || '[]')),
    total_amount: Number(row.total_amount),
    delivery_address: String(row.delivery_address),
    eta_minutes: Number(row.eta_minutes),
    status,
    confirmation_id: String(row.confirmation_id),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export function trackOrder(user: User, orderId: string): Order {
  const db = getDb();
  const row = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(orderId, user.id) as
    | Record<string, unknown>
    | undefined;
  if (!row) {
    throw new GuardrailError('ORDER_NOT_FOUND', `Order "${orderId}" not found.`);
  }
  return rowToOrder(row);
}

export function listUserOrders(user: User, limit = 10): Order[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT ?')
    .all(user.id, limit) as Record<string, unknown>[];
  return rows.map(rowToOrder);
}

export function cancelOrder(user: User, orderId: string): Order {
  const order = trackOrder(user, orderId);
  if (order.status === 'DELIVERED' || order.status === 'CANCELLED') {
    throw new GuardrailError('CANNOT_CANCEL', `Order "${orderId}" is already ${order.status} and cannot be cancelled.`);
  }
  if (order.status === 'OUT_FOR_DELIVERY') {
    throw new GuardrailError('CANNOT_CANCEL', `Order "${orderId}" is already OUT_FOR_DELIVERY and cannot be cancelled.`);
  }

  const db = getDb();
  const now = new Date().toISOString();
  db.prepare("UPDATE orders SET status = 'CANCELLED', updated_at = ? WHERE id = ? AND user_id = ?").run(
    now,
    orderId,
    user.id
  );
  const updated = trackOrder(user, orderId);
  void syncOrderToMongo(updated);
  orderEvents.emit(`order:${updated.id}`, updated);
  orderEvents.emit(`user:${user.id}:orders`, updated);
  return updated;
}
