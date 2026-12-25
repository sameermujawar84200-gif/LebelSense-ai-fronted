import { Router, type RequestHandler } from 'express';
import type { createAuthController } from '../controllers/authController.ts';

export function createAuthRoutes(
  controller: ReturnType<typeof createAuthController>,
  requireAuth: RequestHandler
) {
  const router = Router();

  router.post('/auth/signup', controller.signup);
  router.post('/auth/login', controller.login);
  router.post('/auth/logout', controller.logout);
  router.get('/auth/me', requireAuth, controller.getCurrentUser);

  router.get('/admin/bootstrap-status', requireAuth, controller.getAdminBootstrapStatus);
  router.post('/admin/claim', requireAuth, controller.claimInitialAdmin);

  return router;
}
