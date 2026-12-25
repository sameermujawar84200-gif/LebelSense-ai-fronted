import type { NextFunction, Request, Response } from 'express';
import { extractBearerToken, hashSessionToken, sanitizeSourceField } from '../config/auth.ts';
import type { LabelSenseSqliteDb, SqliteIngredientInput, SqlitePublicUser } from '../config/database.ts';
import { isObject } from '../services/geminiClient.ts';

export interface AuthenticatedRequest extends Request {
  authUser?: SqlitePublicUser;
  sessionTokenHash?: string;
}

const AUTH_RATE_WINDOW_MS = 15 * 60 * 1000;
const AUTH_RATE_MAX_ATTEMPTS = 25;
const authAttemptsByIp = new Map<string, number[]>();

export function checkAuthRateLimit(ip: string): boolean {
  const now = Date.now();
  const cutoff = now - AUTH_RATE_WINDOW_MS;
  const recent = (authAttemptsByIp.get(ip) ?? []).filter((ts) => ts > cutoff);
  if (recent.length >= AUTH_RATE_MAX_ATTEMPTS) {
    authAttemptsByIp.set(ip, recent);
    return false;
  }
  recent.push(now);
  authAttemptsByIp.set(ip, recent);
  return true;
}

export function createAuthMiddleware(db: LabelSenseSqliteDb) {
  const requireAuth = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      res.status(401).json({ ok: false, code: 'AUTH_REQUIRED', message: 'Please log in to continue.' });
      return;
    }
    const tokenHash = hashSessionToken(token);
    const user = db.getSessionUser(tokenHash);
    if (!user) {
      res.status(401).json({
        ok: false,
        code: 'SESSION_INVALID',
        message: 'Your session has expired. Please log in again.',
      });
      return;
    }
    req.authUser = user;
    req.sessionTokenHash = tokenHash;
    next();
  };

  const requireAdmin = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      res.status(401).json({ ok: false, code: 'AUTH_REQUIRED', message: 'Please log in to continue.' });
      return;
    }
    if (req.authUser.role !== 'admin') {
      res.status(403).json({
        ok: false,
        code: 'ADMIN_REQUIRED',
        message: 'Admin role is required to perform this action.',
      });
      return;
    }
    next();
  };

  return { requireAuth, requireAdmin };
}

export function validateIngredientPayload(
  body: unknown,
  isCreate: boolean
): { ok: true; data: Partial<SqliteIngredientInput> } | { ok: false; message: string } {
  if (!isObject(body)) return { ok: false, message: 'Invalid ingredient payload.' };

  const validCategories = new Set(['food', 'cosmetics', 'supplements']);
  const validSafety = new Set(['safe', 'caution', 'harmful', 'unverified']);
  const data: Partial<SqliteIngredientInput> = {};

  if (isCreate || body.name !== undefined) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name || name.length > 140) {
      return { ok: false, message: 'Ingredient name is required (max 140 characters).' };
    }
    data.name = name;
  }

  if (isCreate || body.category !== undefined) {
    const category = typeof body.category === 'string' ? body.category.trim().toLowerCase() : '';
    if (!validCategories.has(category)) {
      return { ok: false, message: 'Category must be food, cosmetics, or supplements.' };
    }
    data.category = category as 'food' | 'cosmetics' | 'supplements';
  }

  if (isCreate || body.safetyLevel !== undefined) {
    const safetyLevel =
      typeof body.safetyLevel === 'string' ? body.safetyLevel.trim().toLowerCase() : 'unverified';
    if (!validSafety.has(safetyLevel)) {
      return { ok: false, message: 'Safety level must be safe, caution, harmful, or unverified.' };
    }
    data.safetyLevel = safetyLevel as 'safe' | 'caution' | 'harmful' | 'unverified';
  }

  if (body.code !== undefined) {
    data.code = typeof body.code === 'string' ? body.code.trim().slice(0, 40) : '';
  }
  if (body.group !== undefined) {
    data.group = typeof body.group === 'string' ? body.group.trim().slice(0, 80) : '';
  }
  if (body.purpose !== undefined) {
    data.purpose = typeof body.purpose === 'string' ? body.purpose.trim().slice(0, 400) : '';
  }
  if (body.concern !== undefined) {
    data.concern = typeof body.concern === 'string' ? body.concern.trim().slice(0, 500) : '';
  }
  if (body.aliases !== undefined) {
    if (Array.isArray(body.aliases)) {
      data.aliases = body.aliases
        .map((item) => (typeof item === 'string' ? item.trim().slice(0, 80) : ''))
        .filter(Boolean)
        .slice(0, 25);
    } else if (typeof body.aliases === 'string') {
      data.aliases = body.aliases
        .split(',')
        .map((item) => item.trim().slice(0, 80))
        .filter(Boolean)
        .slice(0, 25);
    }
  }
  if (body.allergen !== undefined) {
    data.allergen = Boolean(body.allergen);
  }
  if (body.verified !== undefined) {
    data.verified = Boolean(body.verified);
  }
  if (body.source !== undefined) {
    const sourceCheck = sanitizeSourceField(body.source);
    if (!sourceCheck.ok) {
      return { ok: false, message: sourceCheck.message };
    }
    data.source = sourceCheck.value;
  }

  return { ok: true, data };
}
