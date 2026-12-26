import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Request, Response, NextFunction } from 'express';
import { getDb } from '../db/index.js';
import { syncUserToMongo } from '../db/mongo.js';
import { CITY_COORDS, DietType, PublicUser, SavedAddress, User } from '../types.js';

const JWT_SECRET = process.env.JWT_SECRET || 'twiggy-genie-dev-secret-change-in-prod';

export interface JwtPayload {
  userId: string;
  email: string;
}

export function signUserToken(user: { id: string; email: string }): string {
  return jwt.sign({ userId: user.id, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
}

export function verifyUserToken(token: string): JwtPayload {
  return jwt.verify(token, JWT_SECRET) as JwtPayload;
}

export function rowToUser(row: Record<string, unknown>): User {
  return {
    id: String(row.id),
    email: String(row.email),
    password_hash: String(row.password_hash),
    name: String(row.name),
    phone: row.phone ? String(row.phone) : '',
    address: String(row.address),
    city: String(row.city),
    lat: Number(row.lat),
    lng: Number(row.lng),
    diet: row.diet as DietType,
    allergens: JSON.parse(String(row.allergens || '[]')),
    budget: Number(row.budget),
    spice_preference: Number(row.spice_preference || 3),
    favorite_cuisines: JSON.parse(String(row.favorite_cuisines || '[]')),
    saved_addresses: JSON.parse(String(row.saved_addresses || '[]')),
    favorites: JSON.parse(String(row.favorites || '[]')),
    created_at: String(row.created_at),
  };
}

export function toPublicUser(user: User): PublicUser {
  const { password_hash: _, ...pub } = user;
  return pub;
}

export function getUserById(userId: string): User | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown> | undefined;
  return row ? rowToUser(row) : null;
}

export function getUserFromBearerHeader(authHeader: string | undefined): User | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  try {
    const payload = verifyUserToken(token);
    return getUserById(payload.userId);
  } catch {
    return null;
  }
}

export interface AuthenticatedRequest extends Request {
  user?: User;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const user = getUserFromBearerHeader(req.headers.authorization);
  if (!user) {
    res.status(401).json({ error: 'Unauthorized: valid Bearer token required' });
    return;
  }
  req.user = user;
  next();
}

export function createUserAccount(params: {
  email: string;
  password?: string;
  name?: string;
  phone?: string;
  address?: string;
  city?: string;
  diet?: DietType;
  allergens?: string[];
  budget?: number;
  spice_preference?: number;
  favorite_cuisines?: string[];
}): { user: PublicUser; token: string } {
  const db = getDb();
  const id = `usr_${crypto.randomUUID().slice(0, 12)}`;
  const city = params.city && CITY_COORDS[params.city] ? params.city : 'Bengaluru';
  const coords = CITY_COORDS[city];
  const passwordHash = bcrypt.hashSync(params.password || crypto.randomBytes(16).toString('hex'), 10);
  const address = params.address || `MG Road, ${city}`;
  const name = params.name || 'Twiggy User';
  const phone = params.phone || '';
  const diet: DietType = params.diet || 'veg';
  const allergens = Array.isArray(params.allergens)
    ? params.allergens.map((a) => String(a).trim().toLowerCase()).filter(Boolean)
    : [];
  const budget = typeof params.budget === 'number' && params.budget > 0 ? Math.round(params.budget) : 500;
  const spicePref = typeof params.spice_preference === 'number' ? Math.min(5, Math.max(1, params.spice_preference)) : 3;
  const favCuisines = Array.isArray(params.favorite_cuisines) ? params.favorite_cuisines : [];
  const savedAddresses: SavedAddress[] = [
    { id: `addr_${crypto.randomUUID().slice(0, 6)}`, label: 'Home', address, city, lat: coords.lat, lng: coords.lng },
  ];
  const createdAt = new Date().toISOString();

  db.prepare(`
    INSERT INTO users (id, email, password_hash, name, phone, address, city, lat, lng, diet, allergens, budget, spice_preference, favorite_cuisines, saved_addresses, favorites, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    params.email,
    passwordHash,
    name,
    phone,
    address,
    city,
    coords.lat,
    coords.lng,
    diet,
    JSON.stringify(allergens),
    budget,
    spicePref,
    JSON.stringify(favCuisines),
    JSON.stringify(savedAddresses),
    '[]',
    createdAt
  );

  const created = getUserById(id)!;
  void syncUserToMongo(created);
  const token = signUserToken(created);
  return { user: toPublicUser(created), token };
}
