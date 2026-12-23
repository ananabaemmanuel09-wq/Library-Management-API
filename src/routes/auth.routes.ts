import { Router } from 'express';
import type { PrismaClient } from '../generated/prisma/client.js';
import { createAuthController } from '../controllers/auth.controller.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const createAuthRouter = (db: PrismaClient): Router => {
  const router = Router();
  const controller = createAuthController(db);

  router.post('/register', asyncHandler(controller.register));
  router.post('/login', asyncHandler(controller.login));
  return router;
};
