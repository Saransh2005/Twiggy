import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { getDb } from './index.js';
import { CITY_COORDS } from '../types.js';

interface RawRestaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

interface RawDish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: 'veg' | 'egg' | 'nonveg';
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

export function ensureSeeded(): { restaurants: number; dishes: number } {
  const db = getDb();
  const countRow = db.prepare('SELECT COUNT(*) as count FROM restaurants').get() as { count: number };
  if (countRow.count > 0) {
    const dishCount = db.prepare('SELECT COUNT(*) as count FROM dishes').get() as { count: number };
    return { restaurants: countRow.count, dishes: dishCount.count };
  }

  const datasetDir = path.resolve(process.cwd(), 'dataset', 'twiggy_genie_v1');
  const restaurantsRaw: RawRestaurant[] = JSON.parse(
    fs.readFileSync(path.join(datasetDir, 'restaurants.json'), 'utf-8')
  );
  const dishesRaw: RawDish[] = JSON.parse(
    fs.readFileSync(path.join(datasetDir, 'dishes.json'), 'utf-8')
  );

  const insertRestaurant = db.prepare(`
    INSERT INTO restaurants (id, name, city, cuisine, description, lat, lng, rating, open_hours, is_open, price_band)
    VALUES (@id, @name, @city, @cuisine, @description, @lat, @lng, @rating, @open_hours, @is_open, @price_band)
  `);

  const insertDish = db.prepare(`
    INSERT INTO dishes (id, restaurant_id, name, veg_type, jain_friendly, spice_level, allergens, price, prep_minutes, rating)
    VALUES (@id, @restaurant_id, @name, @veg_type, @jain_friendly, @spice_level, @allergens, @price, @prep_minutes, @rating)
  `);

  const seedTx = db.transaction(() => {
    for (const r of restaurantsRaw) {
      insertRestaurant.run({
        id: r.id,
        name: r.name,
        city: r.city,
        cuisine: r.cuisine,
        description: r.description,
        lat: r.lat,
        lng: r.lng,
        rating: r.rating,
        open_hours: r.open_hours,
        is_open: r.is_open ? 1 : 0,
        price_band: r.price_band,
      });
    }

    for (const d of dishesRaw) {
      insertDish.run({
        id: d.id,
        restaurant_id: d.restaurant_id,
        name: d.name,
        veg_type: d.veg_type,
        jain_friendly: d.jain_friendly ? 1 : 0,
        spice_level: d.spice_level,
        allergens: JSON.stringify(d.allergens ?? []),
        price: d.price,
        prep_minutes: d.prep_minutes,
        rating: d.rating,
      });
    }

    // Seed a default demo user for quick UI testing
    const demoExists = db.prepare('SELECT id FROM users WHERE email = ?').get('demo@twiggy.in');
    if (!demoExists) {
      const coords = CITY_COORDS.Bengaluru;
      db.prepare(`
        INSERT INTO users (id, email, password_hash, name, address, city, lat, lng, diet, allergens, budget, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        'usr_demo_001',
        'demo@twiggy.in',
        bcrypt.hashSync('twiggy123', 10),
        'Aarav Sharma',
        '100 Feet Road, Indiranagar, Bengaluru',
        'Bengaluru',
        coords.lat,
        coords.lng,
        'veg',
        JSON.stringify(['peanut']),
        500,
        new Date().toISOString()
      );
    }
  });

  seedTx();
  return { restaurants: restaurantsRaw.length, dishes: dishesRaw.length };
}

if (process.argv[1]?.endsWith('seed.ts') || process.argv[1]?.endsWith('seed.js')) {
  const res = ensureSeeded();
  console.log(`Seeded ${res.restaurants} restaurants and ${res.dishes} dishes.`);
}
