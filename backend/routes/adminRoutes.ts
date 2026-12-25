import { Router, type RequestHandler } from 'express';
import type { createAdminController } from '../controllers/adminController.ts';

export function createAdminRoutes(
  controller: ReturnType<typeof createAdminController>,
  requireAuth: RequestHandler,
  requireAdmin: RequestHandler
) {
  const router = Router();

  router.get('/overview', requireAuth, requireAdmin, controller.getOverview);
  router.get('/users', requireAuth, requireAdmin, controller.listUsers);
  router.patch('/users/:id/role', requireAuth, requireAdmin, controller.updateUserRole);

  router.get('/ingredients', requireAuth, requireAdmin, controller.listIngredients);
  router.post('/ingredients', requireAuth, requireAdmin, controller.createIngredient);
  router.put('/ingredients/:id', requireAuth, requireAdmin, controller.updateIngredient);
  router.patch('/ingredients/:id/verify', requireAuth, requireAdmin, controller.verifyIngredient);
  router.delete('/ingredients/:id', requireAuth, requireAdmin, controller.deleteIngredient);

  return router;
}
