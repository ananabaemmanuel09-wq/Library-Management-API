import type { RequestHandler } from 'express';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import { Role } from '../generated/prisma/client.js';
import { AppError } from '../services/appError.js';

const jwtSecret = (): string => {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 characters');
  }
  return secret;
};

const jwtLifetimeSeconds = (): number => {
  const configuredLifetime = process.env.JWT_EXPIRES_IN ?? '1d';
  const match = /^([1-9]\d*)(s|m|h|d)$/.exec(configuredLifetime);
  if (!match) {
    throw new Error('JWT_EXPIRES_IN must be a positive duration such as 30m or 1d');
  }

  const unitSeconds: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400 };
  return Number(match[1]) * unitSeconds[match[2]];
};

export const signAuthToken = (user: { id: number; role: Role }): string =>
  jwt.sign(
    { userId: user.id, role: user.role },
    jwtSecret(),
    { expiresIn: jwtLifetimeSeconds() },
  );

export const authenticate: RequestHandler = (request, _response, next) => {
  const authorization = request.header('Authorization');
  const match = authorization?.match(/^Bearer\s+(.+)$/i);

  if (!match) {
    next(new AppError(401, 'Authentication required'));
    return;
  }

  let secret: string;
  try {
    secret = jwtSecret();
  } catch (error) {
    next(error);
    return;
  }

  try {
    const payload: string | JwtPayload = jwt.verify(match[1], secret);
    if (
      typeof payload === 'string' ||
      typeof payload.userId !== 'number' ||
      (payload.role !== Role.MEMBER && payload.role !== Role.LIBRARIAN)
    ) {
      throw new AppError(401, 'Invalid authentication token');
    }

    request.user = {
      id: payload.userId,
      role: payload.role,
    };
    next();
  } catch (error) {
    if (error instanceof AppError && error.statusCode !== 401) {
      next(error);
      return;
    }
    next(new AppError(401, 'Invalid or expired authentication token'));
  }
};
