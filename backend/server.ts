import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { normalizeEmail } from './config/auth.ts';
import { initSqliteDb } from './config/database.ts';
import { createAdminController } from './controllers/adminController.ts';
import { createAuthController } from './controllers/authController.ts';
import type { FssaiEntry } from './controllers/ingredientController.ts';
import { createScanController } from './controllers/scanController.ts';
import { createAuthMiddleware } from './middleware/authMiddleware.ts';
import { createAdminRoutes } from './routes/adminRoutes.ts';
import { createAiRoutes } from './routes/aiRoutes.ts';
import { createAuthRoutes } from './routes/authRoutes.ts';
import { createScanRoutes } from './routes/scanRoutes.ts';
import { getGeminiClient } from './services/geminiClient.ts';

const PORT = Number(process.env.PORT || 3000);
const ROOT_DIR = process.cwd();
const FSSAI_DATA_PATH = path.resolve(ROOT_DIR, 'frontend/src/data/fssai.json');
const fssaiData: FssaiEntry[] = JSON.parse(fs.readFileSync(FSSAI_DATA_PATH, 'utf8'));

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const sqliteDb = initSqliteDb();

  app.set('trust proxy', 1);
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Allow cross-origin API calls when frontend and backend are hosted separately.
  const allowedOrigin = (process.env.APP_URL || '').trim();
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (allowedOrigin && origin === allowedOrigin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });

  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const stats = sqliteDb.getStats();
    res.json({
      ok: true,
      service: 'LabelSense AI',
      sqlite: true,
      fssaiCount: fssaiData.length,
      geminiConfigured: Boolean(getGeminiClient()),
      ...stats,
    });
  });

  // Clean expired sessions and apply optional env-configured admin role on boot.
  sqliteDb.deleteExpiredSessions();
  const configuredAdminEmail = normalizeEmail(process.env.ADMIN_EMAIL || '');
  const configuredAdminSetupCode = (process.env.ADMIN_SETUP_CODE || '').trim();
  if (configuredAdminEmail) {
    sqliteDb.ensureAdminByEmail(configuredAdminEmail);
  }

  const { requireAuth, requireAdmin } = createAuthMiddleware(sqliteDb);
  const authController = createAuthController(
    sqliteDb,
    configuredAdminEmail,
    configuredAdminSetupCode
  );
  const scanController = createScanController(sqliteDb);
  const adminController = createAdminController(sqliteDb);

  app.use('/api', createAuthRoutes(authController, requireAuth));
  app.use('/api', createScanRoutes(scanController, requireAuth));
  app.use('/api/admin', createAdminRoutes(adminController, requireAuth, requireAdmin));
  app.use(createAiRoutes(fssaiData));

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    const indexHtml = path.join(distDir, 'index.html');
    if (!fs.existsSync(indexHtml)) {
      console.warn(
        '[LabelSense AI] Warning: dist/index.html not found. Run "npm run build" before starting in production mode.'
      );
    }
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ ok: false, message: 'API route not found.' });
        return;
      }
      if (!fs.existsSync(indexHtml)) {
        res
          .status(503)
          .send('Frontend build missing. Run "npm run build" and restart the server.');
        return;
      }
      res.sendFile(indexHtml);
    });
  } else {
    const vite = await createViteServer({
      server: {
        middlewareMode: { server: httpServer },
        hmr: false,
        ws: { server: httpServer },
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`LabelSense AI server listening on http://localhost:${PORT}`);
  });

  const shutdown = (signal: string) => {
    console.log(`[LabelSense AI] Received ${signal}, shutting down cleanly...`);
    httpServer.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start LabelSense AI server:', err instanceof Error ? err.message : err);
  process.exit(1);
});
