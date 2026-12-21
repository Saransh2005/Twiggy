import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { getDb } from '../db/index.js';
import {
  AuthenticatedRequest,
  createUserAccount,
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
  address: z.string().min(1).optional(),
  city: z.string().optional(),
  diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']).optional(),
  allergens: z.array(z.string()).optional(),
  budget: z.number().positive().optional(),
});

router.post('/signup', (req, res) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid signup payload', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(parsed.data.email);
  if (existing) {
    res.status(409).json({ error: 'Email already registered' });
    return;
  }

  const result = createUserAccount(parsed.data);
  res.status(201).json(result);
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post('/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid login payload' });
    return;
  }

  const db = getDb();
  const row = db.prepare('SELECT * FROM users WHERE email = ?').get(parsed.data.email) as
    | Record<string, unknown>
    | undefined;
  if (!row) {
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }

  const user = rowToUser(row);
  if (!bcrypt.compareSync(parsed.data.password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }

  const token = signUserToken(user);
  res.json({ user: toPublicUser(user), token });
});

router.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: toPublicUser(req.user!) });
});

const profileUpdateSchema = z.object({
  name: z.string().min(1).optional(),
  address: z.string().min(1).optional(),
  city: z.string().min(1).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']).optional(),
  allergens: z.array(z.string()).optional(),
  budget: z.number().positive().optional(),
});

router.put('/profile', requireAuth, (req: AuthenticatedRequest, res) => {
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
  const nextAddress = parsed.data.address ?? user.address;
  const nextDiet = parsed.data.diet ?? user.diet;
  const nextAllergens = parsed.data.allergens
    ? parsed.data.allergens.map((a) => a.trim().toLowerCase()).filter(Boolean)
    : user.allergens;
  const nextBudget = parsed.data.budget ? Math.round(parsed.data.budget) : user.budget;

  db.prepare(`
    UPDATE users
    SET name = ?, address = ?, city = ?, lat = ?, lng = ?, diet = ?, allergens = ?, budget = ?
    WHERE id = ?
  `).run(
    nextName,
    nextAddress,
    nextCity,
    nextLat,
    nextLng,
    nextDiet,
    JSON.stringify(nextAllergens),
    nextBudget,
    user.id
  );

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as Record<string, unknown>;
  res.json({ user: toPublicUser(rowToUser(updated)) });
});

export default router;
