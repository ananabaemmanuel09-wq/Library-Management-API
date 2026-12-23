import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { Role } from '../src/generated/prisma/client.js';
import { signAuthToken } from '../src/middleware/auth.middleware.js';
import { createMemoryDatabase } from './helpers.js';

describe('POST /api/books/:id/borrow', () => {
  it('creates a loan and decrements available stock', async () => {
    const db = createMemoryDatabase();
    db.addUser({ id: 1, role: Role.MEMBER });
    db.addBook({ id: 10, stock: 2 });

    const response = await request(createApp(db.client))
      .post('/api/books/10/borrow')
      .set('Authorization', `Bearer ${signAuthToken({ id: 1, role: Role.MEMBER })}`);

    expect(response.status).toBe(201);
    expect(db.state.loans).toHaveLength(1);
    expect(db.state.books[0].stock).toBe(1);
  });

  it('requires authentication and denies librarians', async () => {
    const db = createMemoryDatabase();
    const app = createApp(db.client);
    const unauthenticated = await request(app).post('/api/books/1/borrow');
    const librarian = await request(app)
      .post('/api/books/1/borrow')
      .set('Authorization', `Bearer ${signAuthToken({ id: 2, role: Role.LIBRARIAN })}`);

    expect(unauthenticated.status).toBe(401);
    expect(librarian.status).toBe(403);
  });

  it('returns 404 for a missing book and 400 for an invalid book ID', async () => {
    const db = createMemoryDatabase();
    db.addUser({ id: 1, role: Role.MEMBER });
    const token = signAuthToken({ id: 1, role: Role.MEMBER });
    const app = createApp(db.client);
    const missing = await request(app).post('/api/books/90/borrow').set('Authorization', `Bearer ${token}`);
    const malformed = await request(app).post('/api/books/nope/borrow').set('Authorization', `Bearer ${token}`);

    expect(missing.status).toBe(404);
    expect(malformed.status).toBe(400);
  });

  it('returns 401 for a malformed bearer token', async () => {
    const response = await request(createApp(createMemoryDatabase().client))
      .post('/api/books/1/borrow')
      .set('Authorization', 'Bearer not-a-valid-token');

    expect(response.status).toBe(401);
  });

  it('rejects a fourth active loan without creating or changing any records', async () => {
    const db = createMemoryDatabase();
    db.addUser({ id: 1, role: Role.MEMBER });
    for (let id = 1; id <= 4; id += 1) {
      db.addBook({ id, stock: 1 });
    }
    for (let id = 1; id <= 3; id += 1) {
      db.addLoan({ userId: 1, bookId: id });
    }

    const response = await request(createApp(db.client))
      .post('/api/books/4/borrow')
      .set('Authorization', `Bearer ${signAuthToken({ id: 1, role: Role.MEMBER })}`);

    expect(response.status).toBe(409);
    expect(db.state.loans).toHaveLength(3);
    expect(db.state.books[3].stock).toBe(1);
  });

  it('rejects unavailable stock without creating a loan', async () => {
    const db = createMemoryDatabase();
    db.addUser({ id: 1, role: Role.MEMBER });
    db.addBook({ id: 1, stock: 0 });

    const response = await request(createApp(db.client))
      .post('/api/books/1/borrow')
      .set('Authorization', `Bearer ${signAuthToken({ id: 1, role: Role.MEMBER })}`);

    expect(response.status).toBe(409);
    expect(db.state.loans).toHaveLength(0);
    expect(db.state.books[0].stock).toBe(0);
  });
});
