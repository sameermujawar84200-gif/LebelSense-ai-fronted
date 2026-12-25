import type { Response } from 'express';
import { createIngredientId, sanitizeSourceField } from '../config/auth.ts';
import type { LabelSenseSqliteDb, SqliteIngredientInput } from '../config/database.ts';
import { validateIngredientPayload, type AuthenticatedRequest } from '../middleware/authMiddleware.ts';
import { logServerError } from '../services/geminiClient.ts';

export function createAdminController(sqliteDb: LabelSenseSqliteDb) {
  const getOverview = (_req: AuthenticatedRequest, res: Response) => {
    try {
      res.json({ ok: true, overview: sqliteDb.getAdminOverview() });
    } catch (err) {
      logServerError('GET /api/admin/overview', err);
      res.status(500).json({ ok: false, message: 'Failed to load admin overview.' });
    }
  };

  const listUsers = (_req: AuthenticatedRequest, res: Response) => {
    try {
      res.json({ ok: true, users: sqliteDb.listUsersWithStats() });
    } catch (err) {
      logServerError('GET /api/admin/users', err);
      res.status(500).json({ ok: false, message: 'Failed to load users.' });
    }
  };

  const updateUserRole = (req: AuthenticatedRequest, res: Response) => {
    const targetId = String(req.params.id || '').trim();
    const role = req.body?.role;
    if (!targetId || targetId.length > 120 || (role !== 'admin' && role !== 'user')) {
      res.status(400).json({ ok: false, message: 'Valid user id and role (user or admin) are required.' });
      return;
    }
    try {
      const updated = sqliteDb.setUserRole(targetId, role);
      if (!updated.ok) {
        if (updated.code === 'NOT_FOUND') {
          res.status(404).json({ ok: false, code: 'NOT_FOUND', message: 'User not found.' });
          return;
        }
        res.status(409).json({
          ok: false,
          code: 'LAST_ADMIN',
          message: 'Cannot remove admin role from the last admin account.',
        });
        return;
      }
      res.json({ ok: true, user: updated.user });
    } catch (err) {
      logServerError('PATCH /api/admin/users/:id/role', err);
      res.status(500).json({ ok: false, message: 'Failed to update user role.' });
    }
  };

  const listIngredients = (req: AuthenticatedRequest, res: Response) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 120) : '';
      const category = typeof req.query.category === 'string' ? req.query.category : 'all';
      const safety = typeof req.query.safety === 'string' ? req.query.safety : 'all';
      const verified = typeof req.query.verified === 'string' ? req.query.verified : 'all';
      const limit = Number(req.query.limit || 50);
      const offset = Number(req.query.offset || 0);
      const result = sqliteDb.queryIngredients({ q, category, safety, verified, limit, offset });
      const counts = sqliteDb.getIngredientCounts();
      res.json({ ok: true, ...result, counts });
    } catch (err) {
      logServerError('GET /api/admin/ingredients', err);
      res.status(500).json({ ok: false, message: 'Failed to load ingredients.' });
    }
  };

  const createIngredient = (req: AuthenticatedRequest, res: Response) => {
    const validated = validateIngredientPayload(req.body, true);
    if (!validated.ok) {
      res.status(400).json({ ok: false, message: validated.message });
      return;
    }
    try {
      const payload = validated.data as SqliteIngredientInput;
      const id = createIngredientId(payload.category);
      const created = sqliteDb.createIngredient(id, payload);
      res.status(201).json({ ok: true, ingredient: created });
    } catch (err) {
      logServerError('POST /api/admin/ingredients', err);
      res.status(500).json({ ok: false, message: 'Failed to create ingredient.' });
    }
  };

  const updateIngredient = (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id || '').trim();
    if (!id || id.length > 120) {
      res.status(400).json({ ok: false, message: 'Valid ingredient id required.' });
      return;
    }
    const validated = validateIngredientPayload(req.body, false);
    if (!validated.ok) {
      res.status(400).json({ ok: false, message: validated.message });
      return;
    }
    try {
      const updated = sqliteDb.updateIngredient(id, validated.data);
      if (!updated) {
        res.status(404).json({ ok: false, message: 'Ingredient not found.' });
        return;
      }
      res.json({ ok: true, ingredient: updated });
    } catch (err) {
      logServerError('PUT /api/admin/ingredients/:id', err);
      res.status(500).json({ ok: false, message: 'Failed to update ingredient.' });
    }
  };

  const verifyIngredient = (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id || '').trim();
    const { verified, source } = req.body ?? {};
    if (!id || id.length > 120 || typeof verified !== 'boolean') {
      res.status(400).json({ ok: false, message: 'Valid ingredient id and boolean verified flag are required.' });
      return;
    }
    let cleanSource: string | undefined = undefined;
    if (source !== undefined) {
      const checked = sanitizeSourceField(source);
      if (!checked.ok) {
        res.status(400).json({ ok: false, message: checked.message });
        return;
      }
      cleanSource = checked.value;
    }
    try {
      const updated = sqliteDb.setIngredientVerified(id, verified, cleanSource);
      if (!updated) {
        res.status(404).json({ ok: false, message: 'Ingredient not found.' });
        return;
      }
      res.json({ ok: true, ingredient: updated });
    } catch (err) {
      logServerError('PATCH /api/admin/ingredients/:id/verify', err);
      res.status(500).json({ ok: false, message: 'Failed to update verification status.' });
    }
  };

  const deleteIngredient = (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id || '').trim();
    if (!id || id.length > 120) {
      res.status(400).json({ ok: false, message: 'Valid ingredient id required.' });
      return;
    }
    try {
      const deleted = sqliteDb.deleteIngredientById(id);
      if (!deleted) {
        res.status(404).json({ ok: false, message: 'Ingredient not found.' });
        return;
      }
      res.json({ ok: true, id });
    } catch (err) {
      logServerError('DELETE /api/admin/ingredients/:id', err);
      res.status(500).json({ ok: false, message: 'Failed to delete ingredient.' });
    }
  };

  return {
    getOverview,
    listUsers,
    updateUserRole,
    listIngredients,
    createIngredient,
    updateIngredient,
    verifyIngredient,
    deleteIngredient,
  };
}
