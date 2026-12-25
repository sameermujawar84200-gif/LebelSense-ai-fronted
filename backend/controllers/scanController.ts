import type { Request, Response } from 'express';
import type { LabelSenseSqliteDb } from '../config/database.ts';
import type { AuthenticatedRequest } from '../middleware/authMiddleware.ts';
import { isObject, logServerError } from '../services/geminiClient.ts';

export function createScanController(sqliteDb: LabelSenseSqliteDb) {
  const listScans = (req: AuthenticatedRequest, res: Response) => {
    try {
      const scans = sqliteDb.getAllScans(req.authUser!.id);
      res.json({ ok: true, scans });
    } catch (err) {
      logServerError('GET /api/scans', err);
      res.status(500).json({ ok: false, message: 'Failed to load scans from SQLite.' });
    }
  };

  const saveScan = (req: AuthenticatedRequest, res: Response) => {
    const scan = req.body?.scan ?? req.body;
    if (!isObject(scan) || typeof scan.id !== 'string' || !scan.id.trim() || scan.id.length > 160) {
      res.status(400).json({ ok: false, message: 'Valid scan object with id is required.' });
      return;
    }
    try {
      sqliteDb.upsertScan(
        req.authUser!.id,
        scan as { id: string; name: string; brand: string; healthScore: number; scannedAt: string }
      );
      res.json({ ok: true, id: scan.id });
    } catch (err) {
      logServerError('POST /api/scans', err);
      res.status(500).json({ ok: false, message: 'Failed to save scan to SQLite.' });
    }
  };

  const saveScansBulk = (req: AuthenticatedRequest, res: Response) => {
    const scans = req.body?.scans;
    if (!Array.isArray(scans)) {
      res.status(400).json({ ok: false, message: 'scans array is required.' });
      return;
    }
    try {
      const safeScans = scans
        .slice(0, 200)
        .filter((s): s is { id: string; name: string; brand: string; healthScore: number; scannedAt: string } =>
          Boolean(isObject(s) && typeof s.id === 'string' && s.id.trim() && s.id.length <= 160)
        );
      const count = sqliteDb.upsertManyScans(req.authUser!.id, safeScans);
      res.json({ ok: true, count });
    } catch (err) {
      logServerError('POST /api/scans/bulk', err);
      res.status(500).json({ ok: false, message: 'Failed to bulk save scans.' });
    }
  };

  const toggleFavorite = (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id || '').trim();
    const { isFavorite } = req.body ?? {};
    if (!id || id.length > 160 || typeof isFavorite !== 'boolean') {
      res.status(400).json({ ok: false, message: 'Valid id and boolean isFavorite required.' });
      return;
    }
    try {
      const updated = sqliteDb.setScanFavorite(req.authUser!.id, id, isFavorite);
      if (!updated) {
        res.status(404).json({ ok: false, message: 'Scan not found.' });
        return;
      }
      res.json({ ok: true, id, isFavorite });
    } catch (err) {
      logServerError('PATCH /api/scans/:id/favorite', err);
      res.status(500).json({ ok: false, message: 'Failed to update favorite status.' });
    }
  };

  const deleteScan = (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id || '').trim();
    if (!id || id.length > 160) {
      res.status(400).json({ ok: false, message: 'Valid scan id required.' });
      return;
    }
    try {
      const deleted = sqliteDb.deleteScanById(req.authUser!.id, id);
      if (!deleted) {
        res.status(404).json({ ok: false, message: 'Scan not found.' });
        return;
      }
      res.json({ ok: true, id });
    } catch (err) {
      logServerError('DELETE /api/scans/:id', err);
      res.status(500).json({ ok: false, message: 'Failed to delete scan.' });
    }
  };

  const clearScans = (req: AuthenticatedRequest, res: Response) => {
    try {
      sqliteDb.clearAllScans(req.authUser!.id);
      res.json({ ok: true });
    } catch (err) {
      logServerError('DELETE /api/scans', err);
      res.status(500).json({ ok: false, message: 'Failed to clear scans.' });
    }
  };

  const getProfile = (req: AuthenticatedRequest, res: Response) => {
    try {
      const userId = req.authUser!.id;
      const familyMembers = sqliteDb.getFamilyMembers(userId);
      const profile = sqliteDb.getSetting<Record<string, unknown>>(userId, 'user_profile');
      res.json({ ok: true, profile, familyMembers });
    } catch (err) {
      logServerError('GET /api/profile', err);
      res.status(500).json({ ok: false, message: 'Failed to load profile from SQLite.' });
    }
  };

  const saveProfile = (req: AuthenticatedRequest, res: Response) => {
    const { profile } = req.body ?? {};
    if (!isObject(profile)) {
      res.status(400).json({ ok: false, message: 'profile object is required.' });
      return;
    }
    try {
      const userId = req.authUser!.id;
      if (Array.isArray(profile.familyMembers)) {
        const validMembers = profile.familyMembers
          .slice(0, 50)
          .filter((m): m is Record<string, unknown> => isObject(m) && typeof m.id === 'string' && Boolean(m.id.trim()))
          .map((m) => ({
            id: String(m.id).trim(),
            name: String(m.name || 'Member').trim().slice(0, 80),
            role: typeof m.role === 'string' ? m.role : 'custom',
            allergies: Array.isArray(m.allergies) ? m.allergies.filter((x): x is string => typeof x === 'string') : [],
            diets: Array.isArray(m.diets) ? m.diets.filter((x): x is string => typeof x === 'string') : [],
            healthGoal: typeof m.healthGoal === 'string' ? m.healthGoal : 'balanced',
            skinType: typeof m.skinType === 'string' ? m.skinType : 'normal',
            cosmeticAllergies: Array.isArray(m.cosmeticAllergies)
              ? m.cosmeticAllergies.filter((x): x is string => typeof x === 'string')
              : [],
          }));
        sqliteDb.saveFamilyMembers(userId, validMembers);
      }
      sqliteDb.setSetting(userId, 'user_profile', profile);
      res.json({ ok: true });
    } catch (err) {
      logServerError('PUT /api/profile', err);
      res.status(500).json({ ok: false, message: 'Failed to save profile to SQLite.' });
    }
  };

  const listIngredients = (req: Request, res: Response) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 120) : '';
      const category = typeof req.query.category === 'string' ? req.query.category : 'all';
      const safety = typeof req.query.safety === 'string' ? req.query.safety : 'all';
      const verified = typeof req.query.verified === 'string' ? req.query.verified : 'all';
      const limit = Number(req.query.limit || 60);
      const offset = Number(req.query.offset || 0);
      const result = sqliteDb.queryIngredients({ q, category, safety, verified, limit, offset });
      const counts = sqliteDb.getIngredientCounts();
      res.json({ ok: true, ...result, counts });
    } catch (err) {
      logServerError('GET /api/ingredients', err);
      res.status(500).json({ ok: false, message: 'Failed to query ingredients.' });
    }
  };

  const listClaimChecks = (req: AuthenticatedRequest, res: Response) => {
    try {
      const limit = Number(req.query.limit || 20);
      res.json({ ok: true, items: sqliteDb.getRecentClaimChecks(req.authUser!.id, limit) });
    } catch (err) {
      logServerError('GET /api/claim-checks', err);
      res.status(500).json({ ok: false, message: 'Failed to load claim checks.' });
    }
  };

  const saveClaimCheck = (req: AuthenticatedRequest, res: Response) => {
    const { category, claims, ingredientsText, results } = req.body ?? {};
    if (!Array.isArray(claims) || typeof ingredientsText !== 'string' || !Array.isArray(results)) {
      res.status(400).json({ ok: false, message: 'Invalid claim check payload.' });
      return;
    }
    try {
      sqliteDb.saveClaimCheck(req.authUser!.id, {
        category: typeof category === 'string' ? category : 'food',
        claims: claims.slice(0, 50).filter((c): c is string => typeof c === 'string'),
        ingredientsText,
        results: results.slice(0, 50),
      });
      res.json({ ok: true });
    } catch (err) {
      logServerError('POST /api/claim-checks', err);
      res.status(500).json({ ok: false, message: 'Failed to save claim check.' });
    }
  };

  return {
    listScans,
    saveScan,
    saveScansBulk,
    toggleFavorite,
    deleteScan,
    clearScans,
    getProfile,
    saveProfile,
    listIngredients,
    listClaimChecks,
    saveClaimCheck,
  };
}
