import type { ErrorRequestHandler } from 'express';
import { Prisma } from '../generated/prisma/client.js';
import { AppError } from '../services/appError.js';

export const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
  if (error instanceof AppError) {
    response.status(error.statusCode).json({ message: error.message });
    return;
  }

  if (
    typeof error === 'object' &&
    error !== null &&
    'type' in error &&
    error.type === 'entity.parse.failed'
  ) {
    response.status(400).json({ message: 'Request body contains invalid JSON' });
    return;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      response.status(409).json({ message: 'A record with that value already exists' });
      return;
    }
    if (error.code === 'P2034') {
      response.status(409).json({ message: 'The operation conflicted with another request; please retry' });
      return;
    }
  }

  console.error('Unhandled API error:', error instanceof Error ? error.name : 'UnknownError');
  response.status(500).json({ message: 'Internal server error' });
};
