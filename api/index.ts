import type { Request, Response } from 'express';
import { createApp } from '../server/src/app.js';

let appInstance: ReturnType<typeof createApp> | null = null;
let initError: string | null = null;

try {
  appInstance = createApp();
} catch (err) {
  initError = err instanceof Error ? err.stack || err.message : String(err);
  console.error('Vercel app init failed:', initError);
}

export default function handler(req: Request, res: Response) {
  if (!appInstance) {
    res.status(500).json({ error: 'Server initialization failed', details: initError });
    return;
  }
  return appInstance(req, res);
}
