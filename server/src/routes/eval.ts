import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { createUserAccount } from '../auth/auth.js';

const router = Router();

const evalTokenSchema = z.object({
  diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']).default('veg'),
  allergens: z.array(z.string()).default([]),
  city: z.string().default('Bengaluru'),
  budget: z.number().positive().default(500),
  address: z.string().optional(),
  name: z.string().optional(),
});

router.post('/token', (req, res) => {
  const parsed = evalTokenSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid eval profile payload', details: parsed.error.flatten() });
    return;
  }

  const email = `eval_${crypto.randomUUID().slice(0, 10)}@eval.twiggy.in`;
  const { user, token } = createUserAccount({
    email,
    name: parsed.data.name || 'Eval User',
    city: parsed.data.city,
    address: parsed.data.address,
    diet: parsed.data.diet,
    allergens: parsed.data.allergens,
    budget: parsed.data.budget,
  });

  res.status(201).json({ token, user });
});

export default router;
