import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { getDb } from '../db/index.js';
import { findUserInMongoByEmail, getMongoStatus, syncUserToMongo } from '../db/mongo.js';
import {
  AuthenticatedRequest,
  createUserAccount,
  getUserById,
  requireAuth,
  rowToUser,
  signUserToken,
  toPublicUser,
} from '../auth/auth.js';
import { CITY_COORDS } from '../types.js';

const router = Router();

const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
  name: z.string().min(1).optional(),
  phone: z.string().optional(),
  address: z.string().min(1).optional(),
  city: z.string().optional(),
  diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']).optional(),
  allergens: z.array(z.string()).optional(),
  budget: z.number().positive().optional(),
  spice_preference: z.number().int().min(1).max(5).optional(),
  favorite_cuisines: z.array(z.string()).optional(),
});

router.post('/signup', async (req, res) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid signup payload', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(parsed.data.email);
  const mongoExisting = !existing ? await findUserInMongoByEmail(parsed.data.email) : null;
  if (existing || mongoExisting) {
    res.status(409).json({ error: 'Email already registered' });
    return;
  }

  const result = createUserAccount(parsed.data);
  const fullUser = getUserById(result.user.id);
  if (fullUser) await syncUserToMongo(fullUser);
  res.status(201).json({ ...result, mongo: getMongoStatus() });
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid login payload' });
    return;
  }

  const db = getDb();
  let row = db.prepare('SELECT * FROM users WHERE email = ?').get(parsed.data.email) as
    | Record<string, unknown>
    | undefined;

  let user = row ? rowToUser(row) : await findUserInMongoByEmail(parsed.data.email);
  if (!user) {
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }

  if (!bcrypt.compareSync(parsed.data.password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }

  const token = signUserToken(user);
  res.json({ user: toPublicUser(user), token, mongo: getMongoStatus() });
});

router.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: toPublicUser(req.user!), mongo: getMongoStatus() });
});

const savedAddressSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  address: z.string().min(1),
  city: z.string().min(1),
  lat: z.number(),
  lng: z.number(),
});

const profileUpdateSchema = z.object({
  name: z.string().min(1).optional(),
  phone: z.string().optional(),
  address: z.string().min(1).optional(),
  city: z.string().min(1).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']).optional(),
  allergens: z.array(z.string()).optional(),
  budget: z.number().positive().optional(),
  spice_preference: z.number().int().min(1).max(5).optional(),
  favorite_cuisines: z.array(z.string()).optional(),
  saved_addresses: z.array(savedAddressSchema).optional(),
  favorites: z.array(z.string()).optional(),
});

router.put('/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid profile payload', details: parsed.error.flatten() });
    return;
  }

  const user = req.user!;
  const db = getDb();
  const nextCity = parsed.data.city ?? user.city;
  const fallbackCoords = CITY_COORDS[nextCity] || { lat: user.lat, lng: user.lng };
  const nextLat = parsed.data.lat ?? fallbackCoords.lat;
  const nextLng = parsed.data.lng ?? fallbackCoords.lng;
  const nextName = parsed.data.name ?? user.name;
  const nextPhone = parsed.data.phone ?? user.phone ?? '';
  const nextAddress = parsed.data.address ?? user.address;
  const nextDiet = parsed.data.diet ?? user.diet;
  const nextAllergens = parsed.data.allergens
    ? parsed.data.allergens.map((a) => a.trim().toLowerCase()).filter(Boolean)
    : user.allergens;
  const nextBudget = parsed.data.budget ? Math.round(parsed.data.budget) : user.budget;
  const nextSpice = parsed.data.spice_preference ?? user.spice_preference ?? 3;
  const nextFavCuisines = parsed.data.favorite_cuisines ?? user.favorite_cuisines ?? [];
  const nextSavedAddresses = parsed.data.saved_addresses ?? user.saved_addresses ?? [];
  const nextFavorites = parsed.data.favorites ?? user.favorites ?? [];

  db.prepare(`
    UPDATE users
    SET name = ?, phone = ?, address = ?, city = ?, lat = ?, lng = ?, diet = ?, allergens = ?, budget = ?, spice_preference = ?, favorite_cuisines = ?, saved_addresses = ?, favorites = ?
    WHERE id = ?
  `).run(
    nextName,
    nextPhone,
    nextAddress,
    nextCity,
    nextLat,
    nextLng,
    nextDiet,
    JSON.stringify(nextAllergens),
    nextBudget,
    nextSpice,
    JSON.stringify(nextFavCuisines),
    JSON.stringify(nextSavedAddresses),
    JSON.stringify(nextFavorites),
    user.id
  );

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as Record<string, unknown>;
  const updatedUser = rowToUser(updated);
  await syncUserToMongo(updatedUser);
  res.json({ user: toPublicUser(updatedUser), mongo: getMongoStatus() });
});

export default router;
