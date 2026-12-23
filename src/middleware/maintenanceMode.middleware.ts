import type { RequestHandler } from 'express';

export const maintenanceMode = (retryAfterSeconds = 60): RequestHandler =>
  (request, response, next) => {
    if (process.env.MAINTENANCE !== 'true' || (request.method === 'GET' && request.path === '/health')) {
      next();
      return;
    }

    response
      .set('Retry-After', String(retryAfterSeconds))
      .status(503)
      .json({ message: 'Service temporarily unavailable due to maintenance' });
  };
