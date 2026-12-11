import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestContext, TEST_JWT_SECRET, type TestContext } from './helpers/testApp';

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

describe('POST /api/auth/login', () => {
  let ctx: TestContext;

  beforeEach(async () => {
    ctx = createTestContext();
    await request(ctx.app).post('/api/auth/register').send(validRegistration);
  });

  it('returns a token and the user for valid credentials', async () => {
    const response = await request(ctx.app)
      .post('/api/auth/login')
      .send({ email: validRegistration.email, password: validRegistration.password });

    expect(response.status).toBe(200);
    expect(response.body.token).toEqual(expect.any(String));
    expect(response.body.user).toMatchObject({ email: 'asha@example.com', role: 'user' });
  });

  it('treats the email as case-insensitive', async () => {
    const response = await request(ctx.app)
      .post('/api/auth/login')
      .send({ email: 'ASHA@example.com', password: validRegistration.password });

    expect(response.status).toBe(200);
  });

  it('rejects a wrong password with 401', async () => {
    const response = await request(ctx.app)
      .post('/api/auth/login')
      .send({ email: validRegistration.email, password: 'wrong-password' });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('gives an unknown email the same 401 as a wrong password, so accounts cannot be probed', async () => {
    const wrongPassword = await request(ctx.app)
      .post('/api/auth/login')
      .send({ email: validRegistration.email, password: 'wrong-password' });
    const unknownEmail = await request(ctx.app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'whatever-123' });

    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body).toEqual(wrongPassword.body);
  });

  it('rejects a request without credentials with 400', async () => {
    const response = await request(ctx.app).post('/api/auth/login').send({});

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('GET /api/auth/me (token authentication)', () => {
  let ctx: TestContext;
  let token: string;
  let userId: number;

  beforeEach(async () => {
    ctx = createTestContext();
    const registered = await request(ctx.app).post('/api/auth/register').send(validRegistration);
    token = registered.body.token;
    userId = registered.body.user.id;
  });

  it('returns the current user for a valid bearer token', async () => {
    const response = await request(ctx.app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.user).toEqual({
      id: userId,
      name: 'Asha Patel',
      email: 'asha@example.com',
      role: 'user',
    });
  });

  it('rejects a request without a token with 401', async () => {
    const response = await request(ctx.app).get('/api/auth/me');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects an Authorization header that is not a bearer token with 401', async () => {
    const response = await request(ctx.app).get('/api/auth/me').set('Authorization', `Basic ${token}`);

    expect(response.status).toBe(401);
  });

  it('rejects a token signed with a different secret with 401', async () => {
    const forged = jwt.sign({ role: 'admin' }, 'some-other-secret', { subject: String(userId) });

    const response = await request(ctx.app).get('/api/auth/me').set('Authorization', `Bearer ${forged}`);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('INVALID_TOKEN');
  });

  it('rejects an expired token with 401', async () => {
    const expired = jwt.sign({ role: 'user', exp: Math.floor(Date.now() / 1000) - 60 }, TEST_JWT_SECRET, {
      subject: String(userId),
    });

    const response = await request(ctx.app).get('/api/auth/me').set('Authorization', `Bearer ${expired}`);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('INVALID_TOKEN');
  });

  it('rejects a valid token whose user no longer exists with 401', async () => {
    ctx.db.prepare('DELETE FROM users WHERE id = ?').run(userId);

    const response = await request(ctx.app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(401);
  });
});
