import bcrypt from 'bcrypt';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { Role } from '../src/generated/prisma/client.js';
import { createMemoryDatabase } from './helpers.js';

describe('authentication endpoints', () => {
  it('registers members with a bcrypt hash and does not accept a client role', async () => {
    const db = createMemoryDatabase();
    const response = await request(createApp(db.client))
      .post('/api/auth/register')
      .send({ name: 'Ada Member', email: 'ADA@example.com', password: 'strong-pass-123', role: 'LIBRARIAN' });

    expect(response.status).toBe(201);
    expect(response.body.user.role).toBe(Role.MEMBER);
    expect(response.body.user).not.toHaveProperty('password');
    expect(await bcrypt.compare('strong-pass-123', db.state.users[0].password)).toBe(true);
  });

  it('logs in with valid credentials and rejects invalid credentials', async () => {
    const db = createMemoryDatabase();
    const password = await bcrypt.hash('strong-pass-123', 4);
    db.addUser({ id: 8, role: Role.MEMBER, email: 'reader@example.com', password });
    const app = createApp(db.client);

    const success = await request(app)
      .post('/api/auth/login')
      .send({ email: 'reader@example.com', password: 'strong-pass-123' });
    const failure = await request(app)
      .post('/api/auth/login')
      .send({ email: 'reader@example.com', password: 'wrong-password' });

    expect(success.status).toBe(200);
    expect(success.body.token).toEqual(expect.any(String));
    expect(failure.status).toBe(401);
  });
});
