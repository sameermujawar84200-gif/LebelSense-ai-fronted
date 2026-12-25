import { Router } from 'express';
import { registerIngredientRoutes, type FssaiEntry } from '../controllers/ingredientController.ts';

export function createAiRoutes(fssaiData: FssaiEntry[]) {
  const router = Router();
  // Routes inside registerIngredientRoutes already include the /api prefix.
  registerIngredientRoutes(router, fssaiData);
  return router;
}
