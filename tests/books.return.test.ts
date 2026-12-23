import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { Role } from '../src/generated/prisma/client.js';
import { signAuthToken } from '../src/middleware/auth.middleware.js';
import { createMemoryDatabase } from './helpers.js';

describe('POST /api/books/:id/return', () => {
  it('allows the borrower to return a book and restores stock', async () => {
    const db = createMemoryDatabase();
    db.addUser({ id: 1, role: Role.MEMBER });
    db.addBook({ id: 10, stock: 0 });
    db.addLoan({ userId: 1, bookId: 10 });

    const response = await request(createApp(db.client))
      .post('/api/books/10/return')
      .set('Authorization', `Bearer ${signAuthToken({ id: 1, role: Role.MEMBER })}`);

    expect(response.status).toBe(200);
    expect(db.state.loans[0].returnedAt).toBeInstanceOf(Date);
    expect(db.state.books[0].stock).toBe(1);
  });

  it('allows librarians and forbids a different member from returning the loan', async () => {
    const db = createMemoryDatabase();
    db.addUser({ id: 1, role: Role.MEMBER });
    db.addBook({ id: 10, stock: 0 });
    db.addLoan({ userId: 1, bookId: 10 });
    const app = createApp(db.client);

    const forbidden = await request(app)
      .post('/api/books/10/return')
      .set('Authorization', `Bearer ${signAuthToken({ id: 2, role: Role.MEMBER })}`);
    const librarian = await request(app)
      .post('/api/books/10/return')
      .set('Authorization', `Bearer ${signAuthToken({ id: 3, role: Role.LIBRARIAN })}`);

    expect(forbidden.status).toBe(403);
    expect(librarian.status).toBe(200);
    expect(db.state.books[0].stock).toBe(1);
  });

  it('returns 404 when the book or applicable loan does not exist', async () => {
    const db = createMemoryDatabase();
    const token = signAuthToken({ id: 1, role: Role.MEMBER });
    const app = createApp(db.client);

    const missingBook = await request(app).post('/api/books/22/return').set('Authorization', `Bearer ${token}`);
    db.addBook({ id: 22 });
    const missingLoan = await request(app).post('/api/books/22/return').set('Authorization', `Bearer ${token}`);

    expect(missingBook.status).toBe(404);
    expect(missingLoan.status).toBe(404);
  });

  it('does not increment stock when the same loan is returned twice', async () => {
    const db = createMemoryDatabase();
    db.addUser({ id: 1, role: Role.MEMBER });
    db.addBook({ id: 10, stock: 0 });
    db.addLoan({ userId: 1, bookId: 10 });
    const app = createApp(db.client);
    const token = signAuthToken({ id: 1, role: Role.MEMBER });

    const first = await request(app).post('/api/books/10/return').set('Authorization', `Bearer ${token}`);
    const second = await request(app).post('/api/books/10/return').set('Authorization', `Bearer ${token}`);

    expect(first.status).toBe(200);
    expect(second.status).toBe(409);
    expect(db.state.books[0].stock).toBe(1);
  });

  it('rolls back the loan update if incrementing stock fails', async () => {
    const db = createMemoryDatabase();
    db.addUser({ id: 1, role: Role.MEMBER });
    db.addBook({ id: 10, stock: 0 });
    db.addLoan({ userId: 1, bookId: 10 });
    db.setFailBookUpdate(true);

    const response = await request(createApp(db.client))
      .post('/api/books/10/return')
      .set('Authorization', `Bearer ${signAuthToken({ id: 1, role: Role.MEMBER })}`);

    expect(response.status).toBe(500);
    expect(db.state.loans[0].returnedAt).toBeNull();
    expect(db.state.books[0].stock).toBe(0);
  });
});
