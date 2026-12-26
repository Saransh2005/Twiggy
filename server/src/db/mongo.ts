import fs from 'node:fs';
import path from 'node:path';
import { Db, MongoClient } from 'mongodb';
import { getDb } from './index.js';
import { Order, User } from '../types.js';

let client: MongoClient | null = null;
let mongoDb: Db | null = null;
let initPromise: Promise<boolean> | null = null;
let lastMongoError: string | null = null;

export function getMongoStatus(): { enabled: boolean; connected: boolean; dbName: string | null; error: string | null } {
  const uri = process.env.MONGODB_URI;
  const dbName = process.env.MONGODB_DB_NAME || 'twiggy_genie';
  return {
    enabled: Boolean(uri && !uri.includes('<db_password>')),
    connected: Boolean(mongoDb),
    dbName: mongoDb ? dbName : null,
    error: lastMongoError,
  };
}

export async function ensureMongoReady(): Promise<boolean> {
  if (mongoDb) return true;
  if (initPromise) return initPromise;

  const uri = process.env.MONGODB_URI;
  if (!uri || uri.includes('<db_password>')) {
    return false;
  }

  initPromise = (async () => {
    try {
      const dbName = process.env.MONGODB_DB_NAME || 'twiggy_genie';
      client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
      await client.connect();
      mongoDb = client.db(dbName);
      lastMongoError = null;

      await Promise.all([
        mongoDb.collection('users').createIndex({ id: 1 }, { unique: true }),
        mongoDb.collection('users').createIndex({ email: 1 }, { unique: true }),
        mongoDb.collection('orders').createIndex({ id: 1 }, { unique: true }),
        mongoDb.collection('orders').createIndex({ user_id: 1 }),
        mongoDb.collection('carts').createIndex({ user_id: 1 }, { unique: true }),
        mongoDb.collection('restaurants').createIndex({ id: 1 }, { unique: true }),
        mongoDb.collection('dishes').createIndex({ id: 1 }, { unique: true }),
        mongoDb.collection('intents').createIndex({ id: 1 }, { unique: true }),
      ]);

      await seedAndHydrateFromMongo(mongoDb);
      console.log(`Connected to MongoDB Atlas database "${dbName}"`);
      return true;
    } catch (err) {
      lastMongoError = err instanceof Error ? err.message : String(err);
      console.warn('MongoDB Atlas connection unavailable, falling back to SQLite:', lastMongoError);
      mongoDb = null;
      return false;
    }
  })();

  return initPromise;
}

async function seedAndHydrateFromMongo(mdb: Db): Promise<void> {
  const sqlite = getDb();

  // Ensure all official dataset restaurants (R001-R120), dishes (D0001-D3000), and intents (1-40) are in MongoDB
  const restCount = await mdb.collection('restaurants').countDocuments({ id: { $regex: '^R' } });
  if (restCount < 120) {
    const rests = sqlite.prepare("SELECT * FROM restaurants WHERE id LIKE 'R%'").all() as Record<string, unknown>[];
    if (rests.length > 0) {
      await mdb
        .collection('restaurants')
        .bulkWrite(
          rests.map((r) => ({
            updateOne: { filter: { id: String(r.id) }, update: { $set: { ...r, source: 'official_v1' } }, upsert: true },
          })),
          { ordered: false }
        )
        .catch(() => {});
    }
  }

  const dishCount = await mdb.collection('dishes').countDocuments({ id: { $regex: '^D' } });
  if (dishCount < 3000) {
    const dishes = sqlite.prepare("SELECT * FROM dishes WHERE id LIKE 'D%'").all() as Record<string, unknown>[];
    if (dishes.length > 0) {
      await mdb
        .collection('dishes')
        .bulkWrite(
          dishes.map((d) => ({
            updateOne: { filter: { id: String(d.id) }, update: { $set: { ...d, source: 'official_v1' } }, upsert: true },
          })),
          { ordered: false }
        )
        .catch(() => {});
    }
  }

  const intentCount = await mdb.collection('intents').estimatedDocumentCount();
  if (intentCount === 0) {
    const intentsPath = path.resolve(process.cwd(), 'dataset', 'twiggy_genie_v1', 'intents.json');
    if (fs.existsSync(intentsPath)) {
      const intents = JSON.parse(fs.readFileSync(intentsPath, 'utf-8')) as Array<Record<string, unknown>>;
      if (intents.length > 0) {
        await mdb.collection('intents').insertMany(intents, { ordered: false }).catch(() => {});
      }
    }
  }

  // Hydrate any live OSM / Google restaurants & dishes stored in MongoDB back into local SQLite
  const liveMongoRests = await mdb.collection('restaurants').find({ id: { $regex: '^(OSM_|G_)' } }).toArray();
  const upsertRest = sqlite.prepare(`
    INSERT OR IGNORE INTO restaurants (id, name, city, address, cuisine, description, lat, lng, rating, open_hours, is_open, price_band)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const r of liveMongoRests) {
    upsertRest.run(
      String(r.id),
      String(r.name),
      String(r.city),
      String(r.address || ''),
      String(r.cuisine),
      String(r.description || ''),
      Number(r.lat),
      Number(r.lng),
      Number(r.rating),
      String(r.open_hours || '10:00-23:00'),
      Number(r.is_open ?? 1),
      Number(r.price_band ?? 2)
    );
  }
  const liveMongoDishes = await mdb.collection('dishes').find({ id: { $regex: '^(OSM_|G_)' } }).toArray();
  const upsertDish = sqlite.prepare(`
    INSERT OR IGNORE INTO dishes (id, restaurant_id, name, veg_type, jain_friendly, spice_level, allergens, price, prep_minutes, rating)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const d of liveMongoDishes) {
    upsertDish.run(
      String(d.id),
      String(d.restaurant_id),
      String(d.name),
      String(d.veg_type),
      Number(d.jain_friendly ?? 0),
      Number(d.spice_level ?? 2),
      typeof d.allergens === 'string' ? d.allergens : JSON.stringify(d.allergens || []),
      Number(d.price),
      Number(d.prep_minutes ?? 15),
      Number(d.rating ?? 4.2)
    );
  }

  // Hydrate users from MongoDB into local SQLite (preserves accounts across serverless cold starts)
  const mongoUsers = await mdb.collection('users').find({}).toArray();
  const upsertUser = sqlite.prepare(`
    INSERT OR REPLACE INTO users
    (id, email, password_hash, name, phone, address, city, lat, lng, diet, allergens, budget, spice_preference, favorite_cuisines, saved_addresses, favorites, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const u of mongoUsers) {
    upsertUser.run(
      String(u.id),
      String(u.email),
      String(u.password_hash),
      String(u.name),
      String(u.phone || ''),
      String(u.address),
      String(u.city),
      Number(u.lat),
      Number(u.lng),
      String(u.diet),
      JSON.stringify(u.allergens || []),
      Number(u.budget || 500),
      Number(u.spice_preference || 3),
      JSON.stringify(u.favorite_cuisines || []),
      JSON.stringify(u.saved_addresses || []),
      JSON.stringify(u.favorites || []),
      String(u.created_at || new Date().toISOString())
    );
  }

  // Sync local demo user to MongoDB if MongoDB users collection was empty
  if (mongoUsers.length === 0) {
    const localUsers = sqlite.prepare('SELECT * FROM users').all() as Record<string, unknown>[];
    for (const lu of localUsers) {
      await mdb.collection('users').updateOne(
        { id: String(lu.id) },
        {
          $setOnInsert: {
            id: String(lu.id),
            email: String(lu.email),
            password_hash: String(lu.password_hash),
            name: String(lu.name),
            phone: String(lu.phone || ''),
            address: String(lu.address),
            city: String(lu.city),
            lat: Number(lu.lat),
            lng: Number(lu.lng),
            diet: String(lu.diet),
            allergens: JSON.parse(String(lu.allergens || '[]')),
            budget: Number(lu.budget || 500),
            spice_preference: Number(lu.spice_preference || 3),
            favorite_cuisines: JSON.parse(String(lu.favorite_cuisines || '[]')),
            saved_addresses: JSON.parse(String(lu.saved_addresses || '[]')),
            favorites: JSON.parse(String(lu.favorites || '[]')),
            created_at: String(lu.created_at),
          },
        },
        { upsert: true }
      );
    }
  }

  // Hydrate orders from MongoDB
  const mongoOrders = await mdb.collection('orders').find({}).toArray();
  const upsertOrder = sqlite.prepare(`
    INSERT OR IGNORE INTO orders
    (id, user_id, restaurant_id, restaurant_name, items_json, total_amount, delivery_address, eta_minutes, status, confirmation_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const o of mongoOrders) {
    upsertOrder.run(
      String(o.id),
      String(o.user_id),
      String(o.restaurant_id),
      String(o.restaurant_name),
      JSON.stringify(o.items || []),
      Number(o.total_amount),
      String(o.delivery_address),
      Number(o.eta_minutes),
      String(o.status),
      String(o.confirmation_id || ''),
      String(o.created_at),
      String(o.updated_at)
    );
  }
}

export async function syncUserToMongo(user: User): Promise<void> {
  if (!mongoDb) return;
  try {
    await mongoDb.collection('users').updateOne(
      { id: user.id },
      { $set: { ...user } },
      { upsert: true }
    );
  } catch (err) {
    console.warn('syncUserToMongo error:', err);
  }
}

export async function findUserInMongoByEmail(email: string): Promise<User | null> {
  if (!mongoDb) return null;
  const doc = await mongoDb.collection('users').findOne({ email });
  if (!doc) return null;
  return {
    id: String(doc.id),
    email: String(doc.email),
    password_hash: String(doc.password_hash),
    name: String(doc.name),
    phone: doc.phone ? String(doc.phone) : '',
    address: String(doc.address),
    city: String(doc.city),
    lat: Number(doc.lat),
    lng: Number(doc.lng),
    diet: doc.diet as User['diet'],
    allergens: Array.isArray(doc.allergens) ? doc.allergens : [],
    budget: Number(doc.budget || 500),
    spice_preference: Number(doc.spice_preference || 3),
    favorite_cuisines: Array.isArray(doc.favorite_cuisines) ? doc.favorite_cuisines : [],
    saved_addresses: Array.isArray(doc.saved_addresses) ? doc.saved_addresses : [],
    favorites: Array.isArray(doc.favorites) ? doc.favorites : [],
    created_at: String(doc.created_at),
  };
}

export async function syncOrderToMongo(order: Order): Promise<void> {
  if (!mongoDb) return;
  try {
    await mongoDb.collection('orders').updateOne(
      { id: order.id },
      { $set: { ...order } },
      { upsert: true }
    );
  } catch (err) {
    console.warn('syncOrderToMongo error:', err);
  }
}

export async function syncCartToMongo(userId: string, items: Array<{ dish_id: string; restaurant_id: string; quantity: number }>): Promise<void> {
  if (!mongoDb) return;
  try {
    await mongoDb.collection('carts').updateOne(
      { user_id: userId },
      { $set: { user_id: userId, items, updated_at: new Date().toISOString() } },
      { upsert: true }
    );
  } catch (err) {
    console.warn('syncCartToMongo error:', err);
  }
}

export async function syncLiveCatalogToMongo(
  restaurants: Array<Record<string, unknown>>,
  dishes: Array<Record<string, unknown>>
): Promise<void> {
  if (!mongoDb) return;
  try {
    if (restaurants.length > 0) {
      await mongoDb
        .collection('restaurants')
        .bulkWrite(
          restaurants.map((r) => ({
            updateOne: { filter: { id: String(r.id) }, update: { $set: { ...r, source: 'live_nearby' } }, upsert: true },
          })),
          { ordered: false }
        )
        .catch(() => {});
    }
    if (dishes.length > 0) {
      await mongoDb
        .collection('dishes')
        .bulkWrite(
          dishes.map((d) => ({
            updateOne: { filter: { id: String(d.id) }, update: { $set: { ...d, source: 'live_nearby' } }, upsert: true },
          })),
          { ordered: false }
        )
        .catch(() => {});
    }
  } catch (err) {
    console.warn('syncLiveCatalogToMongo error:', err);
  }
}
