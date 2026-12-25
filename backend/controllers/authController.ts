import type { Request, Response } from 'express';
import {
  createSessionToken,
  createUserId,
  extractBearerToken,
  hashPassword,
  hashSessionToken,
  isValidEmail,
  normalizeEmail,
  SESSION_TTL_MS,
  timingSafeEqualString,
  validateDisplayName,
  validatePassword,
  verifyPassword,
} from '../config/auth.ts';
import type { LabelSenseSqliteDb } from '../config/database.ts';
import { checkAuthRateLimit, type AuthenticatedRequest } from '../middleware/authMiddleware.ts';
import { logServerError } from '../services/geminiClient.ts';

export function createAuthController(
  sqliteDb: LabelSenseSqliteDb,
  configuredAdminEmail: string,
  configuredAdminSetupCode: string
) {
  const signup = (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkAuthRateLimit(clientIp)) {
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMIT',
        message: 'Too many attempts. Please wait a few minutes and try again.',
      });
      return;
    }

    const rawName = typeof req.body?.name === 'string' ? req.body.name : '';
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    const nameError = validateDisplayName(rawName);
    if (nameError) {
      res.status(400).json({ ok: false, code: 'INVALID_INPUT', message: nameError });
      return;
    }
    const email = normalizeEmail(rawEmail);
    if (!isValidEmail(email)) {
      res.status(400).json({ ok: false, code: 'INVALID_INPUT', message: 'Please enter a valid email address.' });
      return;
    }
    const passwordError = validatePassword(rawPassword);
    if (passwordError) {
      res.status(400).json({ ok: false, code: 'INVALID_INPUT', message: passwordError });
      return;
    }

    try {
      const passwordHash = hashPassword(rawPassword);
      const assignedRole =
        configuredAdminEmail && email === configuredAdminEmail ? 'admin' : 'user';
      const created = sqliteDb.createUser({
        id: createUserId(),
        name: rawName.trim(),
        email,
        passwordHash,
        role: assignedRole,
      });
      if (!created.ok) {
        res.status(409).json({
          ok: false,
          code: 'EMAIL_EXISTS',
          message: 'An account with this email already exists.',
        });
        return;
      }

      const token = createSessionToken();
      const tokenHash = hashSessionToken(token);
      const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
      sqliteDb.createSession(created.user.id, tokenHash, expiresAt);

      res.status(201).json({
        ok: true,
        token,
        expiresAt,
        user: created.user,
      });
    } catch (err) {
      logServerError('POST /api/auth/signup', err);
      res.status(500).json({ ok: false, message: 'Failed to create account.' });
    }
  };

  const login = (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkAuthRateLimit(clientIp)) {
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMIT',
        message: 'Too many attempts. Please wait a few minutes and try again.',
      });
      return;
    }

    const rawEmail = typeof req.body?.email === 'string' ? req.body.email : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';
    const email = normalizeEmail(rawEmail);

    if (!email || !rawPassword) {
      res.status(400).json({ ok: false, code: 'INVALID_INPUT', message: 'Email and password are required.' });
      return;
    }

    try {
      const userRecord = sqliteDb.getUserByEmail(email);
      if (!userRecord || !verifyPassword(rawPassword, userRecord.passwordHash)) {
        res.status(401).json({
          ok: false,
          code: 'INVALID_CREDENTIALS',
          message: 'Invalid email or password.',
        });
        return;
      }

      if (configuredAdminEmail && userRecord.email === configuredAdminEmail && userRecord.role !== 'admin') {
        sqliteDb.ensureAdminByEmail(configuredAdminEmail);
        userRecord.role = 'admin';
      }

      const token = createSessionToken();
      const tokenHash = hashSessionToken(token);
      const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
      sqliteDb.createSession(userRecord.id, tokenHash, expiresAt);

      res.json({
        ok: true,
        token,
        expiresAt,
        user: {
          id: userRecord.id,
          name: userRecord.name,
          email: userRecord.email,
          role: userRecord.role,
          createdAt: userRecord.createdAt,
        },
      });
    } catch (err) {
      logServerError('POST /api/auth/login', err);
      res.status(500).json({ ok: false, message: 'Login failed.' });
    }
  };

  const logout = (req: Request, res: Response) => {
    try {
      const token = extractBearerToken(req.headers.authorization);
      if (token) {
        sqliteDb.deleteSession(hashSessionToken(token));
      }
      res.json({ ok: true });
    } catch (err) {
      logServerError('POST /api/auth/logout', err);
      res.status(500).json({ ok: false, message: 'Logout failed.' });
    }
  };

  const getCurrentUser = (req: AuthenticatedRequest, res: Response) => {
    res.json({ ok: true, user: req.authUser });
  };

  const getAdminBootstrapStatus = (req: AuthenticatedRequest, res: Response) => {
    try {
      const hasAdmin = sqliteDb.countAdmins() > 0;
      const isAdmin = req.authUser!.role === 'admin';
      const requiresSetupCode = Boolean(configuredAdminSetupCode);
      const envEmailLocked = Boolean(configuredAdminEmail);
      const canClaim = !hasAdmin && !envEmailLocked;
      res.json({
        ok: true,
        hasAdmin,
        isAdmin,
        canClaim,
        requiresSetupCode,
        envEmailLocked,
      });
    } catch (err) {
      logServerError('GET /api/admin/bootstrap-status', err);
      res.status(500).json({ ok: false, message: 'Failed to load admin status.' });
    }
  };

  const claimInitialAdmin = (req: AuthenticatedRequest, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkAuthRateLimit(clientIp)) {
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMIT',
        message: 'Too many attempts. Please wait a few minutes and try again.',
      });
      return;
    }

    if (configuredAdminEmail) {
      res.status(403).json({
        ok: false,
        code: 'ADMIN_ENV_MANAGED',
        message: 'Admin access is managed by ADMIN_EMAIL in the server environment.',
      });
      return;
    }

    if (configuredAdminSetupCode) {
      const provided = typeof req.body?.setupCode === 'string' ? req.body.setupCode.trim() : '';
      if (!provided || !timingSafeEqualString(provided, configuredAdminSetupCode)) {
        res.status(403).json({
          ok: false,
          code: 'INVALID_SETUP_CODE',
          message: 'Invalid admin setup code.',
        });
        return;
      }
    }

    try {
      const result = sqliteDb.claimInitialAdmin(req.authUser!.id);
      if (!result.ok) {
        res.status(403).json({
          ok: false,
          code: result.code,
          message: 'An admin account has already been configured.',
        });
        return;
      }
      res.json({ ok: true, user: result.user });
    } catch (err) {
      logServerError('POST /api/admin/claim', err);
      res.status(500).json({ ok: false, message: 'Failed to claim admin access.' });
    }
  };

  return {
    signup,
    login,
    logout,
    getCurrentUser,
    getAdminBootstrapStatus,
    claimInitialAdmin,
  };
}
