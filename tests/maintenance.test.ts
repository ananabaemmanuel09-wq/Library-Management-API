import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createMemoryDatabase } from './helpers.js';

afterEach(() => {
  process.env.MAINTENANCE = 'false';
});

describe('maintenance mode', () => {
  it('allows normal routing when maintenance mode is disabled', async () => {
    process.env.MAINTENANCE = 'false';
    const response = await request(createApp(createMemoryDatabase().client)).get('/not-found');

    expect(response.status).toBe(404);
  });

  it('returns 503 with Retry-After for all non-health requests but keeps health available', async () => {
    process.env.MAINTENANCE = 'true';
    const app = createApp(createMemoryDatabase().client);

    const api = await request(app).post('/api/auth/register').send({});
    const health = await request(app).get('/health');

    expect(api.status).toBe(503);
    expect(api.headers['retry-after']).toBe('60');
    expect(api.body.message).toMatch(/maintenance/i);
    expect(health.status).toBe(200);
    expect(health.body.status).toBe('healthy');
  });

  it('uses the configured retry delay', async () => {
    process.env.MAINTENANCE = 'true';
    const app = createApp(createMemoryDatabase().client, 120);
    const response = await request(app).get('/not-found');

    expect(response.status).toBe(503);
    expect(response.headers['retry-after']).toBe('120');
  });
});
