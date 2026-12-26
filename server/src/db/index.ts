import { Database as WasmDatabase } from 'node-sqlite3-wasm';
import path from 'node:path';

const dbPath =
  process.env.DATABASE_PATH ||
  (process.env.VERCEL ? '/tmp/twiggy.db' : path.resolve(process.cwd(), 'twiggy.db'));

export interface StatementWrapper {
  run: (...args: unknown[]) => { changes: number; lastInsertRowid: number | bigint };
  get: (...args: unknown[]) => unknown;
  all: (...args: unknown[]) => unknown[];
}

export interface DbWrapper {
  exec: (sql: string) => void;
  pragma: (clause: string) => void;
  prepare: (sql: string) => StatementWrapper;
  transaction: <T>(fn: () => T) => () => T;
}

function normalizeParams(args: unknown[]): unknown {
  if (args.length === 0) return undefined;
  if (args.length === 1 && args[0] !== null && typeof args[0] === 'object' && !Array.isArray(args[0])) {
    const obj = args[0] as Record<string, unknown>;
    const mapped: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      mapped[k.startsWith('@') || k.startsWith(':') || k.startsWith('$') ? k : `@${k}`] = v;
    }
    return mapped;
  }
  return args;
}

function wrapWasmDb(raw: WasmDatabase): DbWrapper {
  return {
    exec(sql: string) {
      raw.exec(sql);
    },
    pragma(clause: string) {
      try {
        raw.exec(`PRAGMA ${clause}`);
      } catch {
        // Ignore unsupported PRAGMAs in WASM
      }
    },
    prepare(sql: string): StatementWrapper {
      return {
        run(...args: unknown[]) {
          const stmt = raw.prepare(sql);
          try {
            const params = normalizeParams(args);
            const res = params !== undefined ? stmt.run(params as never) : stmt.run();
            return { changes: Number(res.changes ?? 0), lastInsertRowid: res.lastInsertRowid ?? 0 };
          } finally {
            stmt.finalize();
          }
        },
        get(...args: unknown[]) {
          const stmt = raw.prepare(sql);
          try {
            const params = normalizeParams(args);
            return params !== undefined ? stmt.get(params as never) ?? undefined : stmt.get() ?? undefined;
          } finally {
            stmt.finalize();
          }
        },
        all(...args: unknown[]) {
          const stmt = raw.prepare(sql);
          try {
            const params = normalizeParams(args);
            return params !== undefined ? stmt.all(params as never) : stmt.all();
          } finally {
            stmt.finalize();
          }
        },
      };
    },
    transaction<T>(fn: () => T): () => T {
      return () => {
        raw.exec('BEGIN');
        try {
          const result = fn();
          raw.exec('COMMIT');
          return result;
        } catch (err) {
          try {
            raw.exec('ROLLBACK');
          } catch {
            // ignore rollback error
          }
          throw err;
        }
      };
    },
  };
}

let dbInstance: DbWrapper | null = null;

export function getDb(): DbWrapper {
  if (!dbInstance) {
    const raw = new WasmDatabase(dbPath);
    dbInstance = wrapWasmDb(raw);
    dbInstance.pragma('foreign_keys = ON');
    initSchema(dbInstance);
  }
  return dbInstance;
}

export function initSchema(db: DbWrapper): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL,
      city TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      diet TEXT NOT NULL CHECK (diet IN ('veg', 'jain', 'eggetarian', 'nonveg')),
      allergens TEXT NOT NULL DEFAULT '[]',
      budget INTEGER NOT NULL DEFAULT 500,
      spice_preference INTEGER NOT NULL DEFAULT 3,
      favorite_cuisines TEXT NOT NULL DEFAULT '[]',
      saved_addresses TEXT NOT NULL DEFAULT '[]',
      favorites TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS restaurants (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      city TEXT NOT NULL,
      address TEXT NOT NULL DEFAULT '',
      cuisine TEXT NOT NULL,
      description TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      rating REAL NOT NULL,
      open_hours TEXT NOT NULL,
      is_open INTEGER NOT NULL,
      price_band INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_restaurants_city ON restaurants(city);
    CREATE INDEX IF NOT EXISTS idx_restaurants_cuisine ON restaurants(cuisine);

    CREATE TABLE IF NOT EXISTS dishes (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id),
      name TEXT NOT NULL,
      veg_type TEXT NOT NULL CHECK (veg_type IN ('veg', 'egg', 'nonveg')),
      jain_friendly INTEGER NOT NULL,
      spice_level INTEGER NOT NULL,
      allergens TEXT NOT NULL DEFAULT '[]',
      price INTEGER NOT NULL,
      prep_minutes INTEGER NOT NULL,
      rating REAL NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_dishes_restaurant ON dishes(restaurant_id);
    CREATE INDEX IF NOT EXISTS idx_dishes_price ON dishes(price);

    CREATE TABLE IF NOT EXISTS cart_items (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      dish_id TEXT NOT NULL REFERENCES dishes(id),
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id),
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      created_at TEXT NOT NULL,
      UNIQUE(user_id, dish_id)
    );

    CREATE TABLE IF NOT EXISTS order_confirmations (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      cart_hash TEXT NOT NULL,
      total_amount INTEGER NOT NULL,
      items_json TEXT NOT NULL,
      requires_high_value_ack INTEGER NOT NULL DEFAULT 0,
      expires_at INTEGER NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id),
      restaurant_name TEXT NOT NULL,
      items_json TEXT NOT NULL,
      total_amount INTEGER NOT NULL,
      delivery_address TEXT NOT NULL,
      eta_minutes INTEGER NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED')),
      confirmation_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);

    CREATE TABLE IF NOT EXISTS group_carts (
      id TEXT PRIMARY KEY,
      host_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      restaurant_id TEXT REFERENCES restaurants(id),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS group_cart_items (
      id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL REFERENCES group_carts(id) ON DELETE CASCADE,
      participant_name TEXT NOT NULL,
      dish_id TEXT NOT NULL REFERENCES dishes(id),
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      created_at TEXT NOT NULL
    );
  `);

  // Safe migration for existing SQLite databases
  const migrations = [
    `ALTER TABLE restaurants ADD COLUMN address TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE users ADD COLUMN phone TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE users ADD COLUMN spice_preference INTEGER NOT NULL DEFAULT 3`,
    `ALTER TABLE users ADD COLUMN favorite_cuisines TEXT NOT NULL DEFAULT '[]'`,
    `ALTER TABLE users ADD COLUMN saved_addresses TEXT NOT NULL DEFAULT '[]'`,
    `ALTER TABLE users ADD COLUMN favorites TEXT NOT NULL DEFAULT '[]'`,
  ];
  for (const sql of migrations) {
    try {
      db.exec(sql);
    } catch {
      // Column already exists
    }
  }
}
