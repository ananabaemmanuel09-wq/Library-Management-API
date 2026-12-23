import type { Request, Response } from 'express';
import type { PrismaClient } from '../generated/prisma/client.js';
import { AuthService } from '../services/auth.service.js';
import { AppError } from '../services/appError.js';

const isString = (value: unknown): value is string => typeof value === 'string';

export const createAuthController = (db: PrismaClient) => {
  const service = new AuthService(db);

  return {
    register: async (request: Request, response: Response) => {
      const { name, email, password } = request.body ?? {};
      if (![name, email, password].every(isString)) {
        throw new AppError(400, 'Name, email, and password are required');
      }

      const user = await service.register({ name, email, password });
      response.status(201).json({ user });
    },

    login: async (request: Request, response: Response) => {
      const { email, password } = request.body ?? {};
      if (!isString(email) || !isString(password)) {
        throw new AppError(400, 'Email and password are required');
      }

      response.status(200).json(await service.login({ email, password }));
    },
  };
};
