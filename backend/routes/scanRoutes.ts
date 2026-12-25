import { Router, type RequestHandler } from 'express';
import type { createScanController } from '../controllers/scanController.ts';

export function createScanRoutes(
  controller: ReturnType<typeof createScanController>,
  requireAuth: RequestHandler
) {
  const router = Router();

  router.get('/scans', requireAuth, controller.listScans);
  router.post('/scans', requireAuth, controller.saveScan);
  router.post('/scans/bulk', requireAuth, controller.saveScansBulk);
  router.patch('/scans/:id/favorite', requireAuth, controller.toggleFavorite);
  router.delete('/scans/:id', requireAuth, controller.deleteScan);
  router.delete('/scans', requireAuth, controller.clearScans);

  router.get('/profile', requireAuth, controller.getProfile);
  router.put('/profile', requireAuth, controller.saveProfile);

  router.get('/ingredients', controller.listIngredients);

  router.get('/claim-checks', requireAuth, controller.listClaimChecks);
  router.post('/claim-checks', requireAuth, controller.saveClaimCheck);

  return router;
}
