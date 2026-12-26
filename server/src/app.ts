import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { ensureSeeded } from './db/seed.js';
import { ensureMongoReady, getMongoStatus } from './db/mongo.js';
import authRoutes from './routes/auth.js';
import evalRoutes from './routes/eval.js';
import commerceRoutes from './routes/commerce.js';
import chatRoutes from './routes/chat.js';
import { handleMcpRequest } from './mcp/server.js';

export function createApp() {
  ensureSeeded();

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  app.use(async (_req, _res, next) => {
    await ensureMongoReady();
    next();
  });

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'twiggy-genie', mongodb: getMongoStatus() });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/eval', evalRoutes);
  app.use('/api/chat', chatRoutes);
  app.use('/api', commerceRoutes);

  // Remote Streamable HTTP MCP endpoint
  app.all('/mcp', handleMcpRequest);

  // Serve built React frontend if present
  const webDist = path.resolve(process.cwd(), 'web', 'dist');
  if (fs.existsSync(webDist)) {
    app.use(express.static(webDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/mcp')) {
        return next();
      }
      res.sendFile(path.join(webDist, 'index.html'));
    });
  }

  return app;
}
