import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestContext, type TestContext } from './helpers/testApp';

const validRegistration = {
  name: 'Asha Patel',
  email: 'asha@example.com',
  password: 'secret-pass-1',
};

describe('POST /api/auth/register', () => {
  let ctx: TestContext;

  beforeEach(() => {
    ctx = createTestContext();
  });

  it('creates a user and returns a token with the public user profile', async () => {
    const response = await request(ctx.app).post('/api/auth/register').send(validRegistration);

    expect(response.status).toBe(201);
    expect(response.body.token).toEqual(expect.any(String));
    expect(response.body.user).toEqual({
      id: expect.any(Number),
      name: 'Asha Patel',
      email: 'asha@example.com',
      role: 'user',
    });
  });

  it('never returns or stores the plain-text password', async () => {
    const response = await request(ctx.app).post('/api/auth/register').send(validRegistration);

    expect(JSON.stringify(response.body)).not.toContain(validRegistration.password);
    const row = ctx.db.prepare('SELECT password_hash FROM users WHERE email = ?').get(validRegistration.email);
    expect(row?.password_hash).not.toBe(validRegistration.password);
    expect(String(row?.password_hash)).toMatch(/^\$2[aby]\$/);
  });

  it('normalises the email address to trimmed lower case', async () => {
    const response = await request(ctx.app)
      .post('/api/auth/register')
      .send({ ...validRegistration, email: '  Asha@Example.COM ' });

    expect(response.status).toBe(201);
    expect(response.body.user.email).toBe('asha@example.com');
  });

  it('always creates a regular user, even if the client asks to be an admin', async () => {
    const response = await request(ctx.app)
      .post('/api/auth/register')
      .send({ ...validRegistration, role: 'admin' });

    expect(response.status).toBe(201);
    expect(response.body.user.role).toBe('user');
  });

  it('rejects an email that is already registered (case-insensitive) with 409', async () => {
    await request(ctx.app).post('/api/auth/register').send(validRegistration);

    const response = await request(ctx.app)
      .post('/api/auth/register')
      .send({ ...validRegistration, email: 'ASHA@example.com' });

    expect(response.status).toBe(409);
    expect(response.body.error).toMatchObject({ code: 'EMAIL_TAKEN' });
  });

  it.each([
    ['name is missing', { name: undefined }],
    ['name is blank', { name: '   ' }],
    ['email is invalid', { email: 'not-an-email' }],
    ['email is missing', { email: undefined }],
    ['password is shorter than 8 characters', { password: 'short' }],
    ['password is missing', { password: undefined }],
  ])('rejects the request with 400 when %s', async (_case, override) => {
    const response = await request(ctx.app)
      .post('/api/auth/register')
      .send({ ...validRegistration, ...override });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: expect.any(String) })]),
    );
  });
});
