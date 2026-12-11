import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createTestContext } from './helpers/testApp';

describe('application shell', () => {
  it('reports health on GET /api/health', async () => {
    const response = await request(createTestContext().app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('returns a JSON 404 error for unknown routes', async () => {
    const response = await request(createTestContext().app).get('/api/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body.error).toMatchObject({ code: 'NOT_FOUND' });
    expect(response.body.error.message).toEqual(expect.any(String));
  });

  it('returns a JSON 400 error when the request body is malformed JSON', async () => {
    const response = await request(createTestContext().app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"broken": ');

    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({ code: 'INVALID_JSON' });
  });
});
