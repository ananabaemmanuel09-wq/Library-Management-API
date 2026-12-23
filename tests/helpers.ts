import { vi } from 'vitest';
import type { PrismaClient, Role } from '../src/generated/prisma/client.js';

export interface TestUser {
  id: number;
  name: string;
  email: string;
  password: string;
  role: Role;
  createdAt: Date;
  updatedAt: Date;
}

export interface TestBook {
  id: number;
  title: string;
  author: string;
  isbn: string;
  stock: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface TestLoan {
  id: number;
  userId: number;
  bookId: number;
  borrowedAt: Date;
  returnedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export const createMemoryDatabase = () => {
  const state: { users: TestUser[]; books: TestBook[]; loans: TestLoan[] } = {
    users: [],
    books: [],
    loans: [],
  };
  let nextUserId = 1;
  let nextBookId = 1;
  let nextLoanId = 1;
  let failBookUpdate = false;

  const transactionClient = {
    $queryRaw: vi.fn(async (_query: TemplateStringsArray, userId: number) =>
      state.users.some((user) => user.id === userId) ? [{ id: userId }] : []),
    user: {
      findUnique: vi.fn(async ({ where }: { where: { id?: number; email?: string } }) =>
        state.users.find((user) =>
          where.id !== undefined ? user.id === where.id : user.email === where.email,
        ) ?? null),
      create: vi.fn(async ({ data }: { data: { name: string; email: string; password: string } }) => {
        const now = new Date();
        const user = {
          id: nextUserId++,
          name: data.name,
          email: data.email,
          password: data.password,
          role: 'MEMBER' as Role,
          createdAt: now,
          updatedAt: now,
        };
        state.users.push(user);
        const { password: _password, ...publicUser } = user;
        return publicUser;
      }),
    },
    book: {
      findUnique: vi.fn(async ({ where }: { where: { id: number } }) =>
        state.books.find((book) => book.id === where.id) ?? null),
      updateMany: vi.fn(async ({ where, data }: {
        where: { id: number; stock?: { gt: number } };
        data: { stock: { decrement: number } };
      }) => {
        const book = state.books.find(
          (item) => item.id === where.id && (where.stock === undefined || item.stock > where.stock.gt),
        );
        if (!book) return { count: 0 };
        book.stock -= data.stock.decrement;
        return { count: 1 };
      }),
      update: vi.fn(async ({ where, data }: {
        where: { id: number };
        data: { stock: { increment: number } };
      }) => {
        if (failBookUpdate) throw new Error('simulated stock update failure');
        const book = state.books.find((item) => item.id === where.id);
        if (!book) throw new Error('book not found');
        book.stock += data.stock.increment;
        return book;
      }),
    },
    loan: {
      count: vi.fn(async ({ where }: { where: { userId: number; returnedAt: null } }) =>
        state.loans.filter((loan) => loan.userId === where.userId && loan.returnedAt === null).length),
      create: vi.fn(async ({ data }: { data: { userId: number; bookId: number } }) => {
        const now = new Date();
        const loan = {
          id: nextLoanId++,
          userId: data.userId,
          bookId: data.bookId,
          borrowedAt: now,
          returnedAt: null,
          createdAt: now,
          updatedAt: now,
        };
        state.loans.push(loan);
        const book = state.books.find((item) => item.id === loan.bookId);
        return { ...loan, book };
      }),
      findFirst: vi.fn(async ({ where, orderBy }: {
        where: { id?: number; bookId?: number; userId?: number; returnedAt?: null };
        orderBy?: { borrowedAt: 'asc' | 'desc' };
      }) => {
        const matches = state.loans.filter((loan) =>
          (where.id === undefined || loan.id === where.id) &&
          (where.bookId === undefined || loan.bookId === where.bookId) &&
          (where.userId === undefined || loan.userId === where.userId) &&
          (where.returnedAt !== null || loan.returnedAt === null),
        );
        if (orderBy?.borrowedAt === 'desc') matches.reverse();
        return matches[0] ?? null;
      }),
      updateMany: vi.fn(async ({ where, data }: {
        where: { id: number; bookId: number; returnedAt: null };
        data: { returnedAt: Date };
      }) => {
        const loan = state.loans.find((item) =>
          item.id === where.id && item.bookId === where.bookId && item.returnedAt === null,
        );
        if (!loan) return { count: 0 };
        loan.returnedAt = data.returnedAt;
        return { count: 1 };
      }),
    },
  };

  const transaction = vi.fn(async <T>(callback: (tx: typeof transactionClient) => Promise<T>) => {
    const snapshot = structuredClone(state);
    try {
      return await callback(transactionClient);
    } catch (error) {
      state.users = snapshot.users;
      state.books = snapshot.books;
      state.loans = snapshot.loans;
      throw error;
    }
  });

  const client = {
    ...transactionClient,
    $transaction: transaction,
  } as unknown as PrismaClient;

  return {
    client,
    state,
    addUser(input: Partial<TestUser> & Pick<TestUser, 'id' | 'role'>) {
      const now = new Date();
      const user: TestUser = {
        id: input.id,
        role: input.role,
        name: input.name ?? `User ${input.id}`,
        email: input.email ?? `user${input.id}@example.com`,
        password: input.password ?? 'hashed-password',
        createdAt: input.createdAt ?? now,
        updatedAt: input.updatedAt ?? now,
      };
      state.users.push(user);
      nextUserId = Math.max(nextUserId, user.id + 1);
      return user;
    },
    addBook(input: Partial<TestBook> & Pick<TestBook, 'id'>) {
      const now = new Date();
      const book: TestBook = {
        id: input.id,
        title: input.title ?? `Book ${input.id}`,
        author: input.author ?? 'Test Author',
        isbn: input.isbn ?? `isbn-${input.id}`,
        stock: input.stock ?? 1,
        createdAt: input.createdAt ?? now,
        updatedAt: input.updatedAt ?? now,
      };
      state.books.push(book);
      nextBookId = Math.max(nextBookId, book.id + 1);
      return book;
    },
    addLoan(input: Partial<TestLoan> & Pick<TestLoan, 'userId' | 'bookId'>) {
      const now = new Date();
      const loan: TestLoan = {
        id: input.id ?? nextLoanId++,
        userId: input.userId,
        bookId: input.bookId,
        borrowedAt: input.borrowedAt ?? now,
        returnedAt: input.returnedAt ?? null,
        createdAt: input.createdAt ?? now,
        updatedAt: input.updatedAt ?? now,
      };
      state.loans.push(loan);
      nextLoanId = Math.max(nextLoanId, loan.id + 1);
      return loan;
    },
    setFailBookUpdate(value: boolean) {
      failBookUpdate = value;
    },
  };
};
