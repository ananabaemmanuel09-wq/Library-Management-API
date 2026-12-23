import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { app } from '../../src/app.js';
import { prisma } from '../../src/config/db.js';

const userIds: number[] = [];
const bookIds: number[] = [];

afterEach(async () => {
  if (userIds.length > 0) {
    await prisma.loan.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    userIds.length = 0;
  }

  if (bookIds.length > 0) {
    await prisma.loan.deleteMany({ where: { bookId: { in: bookIds } } });
    await prisma.book.deleteMany({ where: { id: { in: bookIds } } });
    bookIds.length = 0;
  }
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('MySQL book borrowing and returning', () => {
  it('persists a borrow and return with matching stock changes', async () => {
    const suffix = randomUUID();
    const email = `integration-${suffix}@example.test`;
    const password = 'integration-test-password-123';
    const registration = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Integration Member', email, password });

    if (typeof registration.body.user?.id === 'number') {
      userIds.push(registration.body.user.id);
    }
    expect(registration.status).toBe(201);

    const book = await prisma.book.create({
      data: {
        title: `Integration Book ${suffix}`,
        author: 'Integration Test',
        isbn: `integration-${suffix}`,
        stock: 1,
      },
    });
    bookIds.push(book.id);

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email, password });
    expect(login.status).toBe(200);
    const authorization = `Bearer ${login.body.token as string}`;

    const borrow = await request(app)
      .post(`/api/books/${book.id}/borrow`)
      .set('Authorization', authorization);

    expect(borrow.status).toBe(201);
    const activeLoan = await prisma.loan.findUnique({
      where: { id: borrow.body.loan.id as number },
    });
    expect(activeLoan?.returnedAt).toBeNull();
    expect((await prisma.book.findUnique({ where: { id: book.id } }))?.stock).toBe(0);

    const returned = await request(app)
      .post(`/api/books/${book.id}/return`)
      .set('Authorization', authorization);

    expect(returned.status).toBe(200);
    const returnedLoan = await prisma.loan.findUnique({
      where: { id: borrow.body.loan.id as number },
    });
    expect(returnedLoan?.returnedAt).toBeInstanceOf(Date);
    expect((await prisma.book.findUnique({ where: { id: book.id } }))?.stock).toBe(1);
  });
});
