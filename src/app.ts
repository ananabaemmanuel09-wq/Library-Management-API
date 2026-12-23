import express from 'express';
import type { PrismaClient } from './generated/prisma/client.js';
import { prisma } from './config/db.js';
import { errorHandler } from './middleware/error.middleware.js';
import { maintenanceMode } from './middleware/maintenanceMode.middleware.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { createBooksRouter } from './routes/books.routes.js';
import { healthRouter } from './routes/health.routes.js';

const maintenanceRetryAfterSeconds = (): number => {
  const seconds = Number(process.env.MAINTENANCE_RETRY_AFTER_SECONDS ?? 60);
  if (!Number.isSafeInteger(seconds) || seconds < 1) {
    throw new Error('MAINTENANCE_RETRY_AFTER_SECONDS must be a positive integer');
  }
  return seconds;
};

export const createApp = (
  db: PrismaClient = prisma,
  retryAfterSeconds = maintenanceRetryAfterSeconds(),
) => {
  const app = express();

  app.use(maintenanceMode(retryAfterSeconds));
  app.use(express.json());
  app.use('/health', healthRouter);
  app.use('/api/auth', createAuthRouter(db));
  app.use('/api/books', createBooksRouter(db));
  app.use((_request, response) => {
    response.status(404).json({ message: 'Route not found' });
  });
  app.use(errorHandler);

  return app;
};

export const app = createApp();
