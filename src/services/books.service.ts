import type { PrismaClient } from '../generated/prisma/client.js';
import { Role } from '../generated/prisma/client.js';
import { AppError } from './appError.js';

const maxActiveLoans = 3;

export class BooksService {
  constructor(private readonly db: PrismaClient) {}

  async borrow(bookId: number, userId: number) {
    return this.db.$transaction(async (tx) => {
      const lockedUser = await tx.$queryRaw<Array<{ id: number }>>`SELECT id FROM \`User\` WHERE id = ${userId} FOR UPDATE`;
      if (lockedUser.length === 0) {
        throw new AppError(401, 'Authenticated member no longer exists');
      }

      const book = await tx.book.findUnique({ where: { id: bookId } });
      if (!book) {
        throw new AppError(404, 'Book not found');
      }

      const activeLoans = await tx.loan.count({
        where: { userId, returnedAt: null },
      });
      if (activeLoans >= maxActiveLoans) {
        throw new AppError(409, 'A member may have no more than three active loans');
      }

      const stockUpdate = await tx.book.updateMany({
        where: { id: bookId, stock: { gt: 0 } },
        data: { stock: { decrement: 1 } },
      });
      if (stockUpdate.count === 0) {
        throw new AppError(409, 'No copies of this book are currently available');
      }

      const loan = await tx.loan.create({
        data: { bookId, userId },
        include: { book: true },
      });

      return loan;
    }, { isolationLevel: 'Serializable' });
  }

  async returnBook(bookId: number, userId: number, role: Role) {
    return this.db.$transaction(async (tx) => {
      const book = await tx.book.findUnique({ where: { id: bookId } });
      if (!book) {
        throw new AppError(404, 'Book not found');
      }

      const ownActiveLoan = await tx.loan.findFirst({
        where: { bookId, userId, returnedAt: null },
        orderBy: { borrowedAt: 'asc' },
      });

      let loan = ownActiveLoan;
      if (!loan && role === Role.LIBRARIAN) {
        loan = await tx.loan.findFirst({
          where: { bookId, returnedAt: null },
          orderBy: { borrowedAt: 'asc' },
        });
      } else if (!loan && role !== Role.LIBRARIAN) {
        const ownReturnedLoan = await tx.loan.findFirst({
          where: { bookId, userId },
          orderBy: { borrowedAt: 'desc' },
        });
        if (ownReturnedLoan) {
          throw new AppError(409, 'This loan has already been returned');
        }

        const otherMemberLoan = await tx.loan.findFirst({
          where: { bookId, returnedAt: null },
        });
        if (otherMemberLoan) {
          throw new AppError(403, 'Only the borrower or a librarian may return this book');
        }
      }
      if (!loan) {
        const anyLoan = role === Role.LIBRARIAN
          ? await tx.loan.findFirst({ where: { bookId } })
          : null;
        if (anyLoan) {
          throw new AppError(409, 'This loan has already been returned');
        }
        throw new AppError(404, 'No applicable loan was found for this book');
      }
      if (role !== Role.LIBRARIAN && loan.userId !== userId) {
        throw new AppError(403, 'Only the borrower or a librarian may return this book');
      }

      const returnedAt = new Date();
      const update = await tx.loan.updateMany({
        where: { id: loan.id, bookId, returnedAt: null },
        data: { returnedAt },
      });
      if (update.count !== 1) {
        throw new AppError(409, 'This loan has already been returned');
      }

      await tx.book.update({
        where: { id: bookId },
        data: { stock: { increment: 1 } },
      });

      return { ...loan, returnedAt };
    }, { isolationLevel: 'Serializable' });
  }
}
