import type { Request, Response } from 'express';
import type { PrismaClient } from '../generated/prisma/client.js';
import { BooksService } from '../services/books.service.js';
import { AppError } from '../services/appError.js';

const parseBookId = (value: string | string[] | undefined): number => {
  if (typeof value !== 'string') {
    throw new AppError(400, 'Book ID must be a positive integer');
  }
  const bookId = Number(value);
  if (!Number.isSafeInteger(bookId) || bookId < 1) {
    throw new AppError(400, 'Book ID must be a positive integer');
  }
  return bookId;
};

export const createBooksController = (db: PrismaClient) => {
  const service = new BooksService(db);

  return {
    borrow: async (request: Request, response: Response) => {
      const user = request.user;
      if (!user) {
        throw new AppError(401, 'Authentication required');
      }
      const loan = await service.borrow(parseBookId(request.params.id), user.id);
      response.status(201).json({ loan });
    },

    returnBook: async (request: Request, response: Response) => {
      const user = request.user;
      if (!user) {
        throw new AppError(401, 'Authentication required');
      }
      const loan = await service.returnBook(parseBookId(request.params.id), user.id, user.role);
      response.status(200).json({ loan });
    },
  };
};
