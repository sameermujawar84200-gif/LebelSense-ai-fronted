import { Router, type Request, type Response } from 'express';
import { registerIngredientRoutes } from '../controllers/ingredientController.ts';
import { verifyFssaiLicenseNumber, type FssaiEntry } from '../data/fssaiAdditives.ts';

export function createAnalysisRoutes(fssaiData: FssaiEntry[]) {
  const router = Router();

  // Check Indian 14-digit FSSAI license number structure & state/central type.
  const handleFssaiCheck = (req: Request, res: Response) => {
    const rawNumber =
      req.method === 'POST'
        ? (req.body?.licenseNumber ?? req.body?.number ?? '')
        : (req.query.license ?? req.query.number ?? '');
    const result = verifyFssaiLicenseNumber(rawNumber);
    res.json({ ok: true, ...result });
  };

  router.get('/api/analysis/fssai-check', handleFssaiCheck);
  router.post('/api/analysis/fssai-check', handleFssaiCheck);

  // Mount Gemini OCR/analysis, barcode lookup, and Open Food Facts search routes.
  registerIngredientRoutes(router, fssaiData);

  return router;
}
