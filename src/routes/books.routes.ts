import { Router } from 'express';
import type { PrismaClient } from '../generated/prisma/client.js';
import { createBooksController } from '../controllers/books.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { authorize } from '../middleware/authorize.middleware.js';
import { Role } from '../generated/prisma/client.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const createBooksRouter = (db: PrismaClient): Router => {
  const router = Router();
  const controller = createBooksController(db);

  router.post('/:id/borrow', authenticate, authorize(Role.MEMBER), asyncHandler(controller.borrow));
  router.post('/:id/return', authenticate, asyncHandler(controller.returnBook));
  return router;
};
