import assert from 'node:assert/strict';
import test from 'node:test';
import { Role } from '@prisma/client';
import { hashToken, safeEqualTokenHashes } from '../src/utils/generators';
import { GetUsersQuerySchema } from '../src/modules/user/validation';
import { RegisterSchema } from '../src/modules/auth/validation';
import {
  assertCanCreateRole,
  assertCanManageUser,
  rolesVisibleTo,
} from '../src/modules/user/policy';

void test('application exposes JSON liveness and correlated 404 responses', async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_ACCESS_SECRET ??= 'test-access-secret-that-is-at-least-32-characters';
  process.env.JWT_REFRESH_SECRET ??= 'test-refresh-secret-that-is-at-least-32-characters';
  process.env.COOKIE_SECRET ??= 'test-cookie-secret-that-is-at-least-32-characters';
  process.env.DATABASE_URL ??= 'postgresql://postgres:postgres@localhost:5432/test';

  const { default: app } = await import('../src/app');
  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));

  try {
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const baseUrl = `http://127.0.0.1:${address.port}`;

    const health = await fetch(`${baseUrl}/health`);
    assert.equal(health.status, 200);
    assert.equal(((await health.json()) as { status: string }).status, 'ok');

    const invalidJsonRequest = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(invalidJsonRequest.status, 422);
    assert.equal(
      ((await invalidJsonRequest.json()) as { message: string }).message,
      'Validation failed'
    );

    const notFound = await fetch(`${baseUrl}/missing`, {
      headers: { 'x-request-id': 'test-request-id' },
    });
    assert.equal(notFound.status, 404);
    assert.equal(((await notFound.json()) as { requestId: string }).requestId, 'test-request-id');
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

void test('token digests are deterministic, secret-bound, and safe to compare', () => {
  const token = 'one-time-secret';
  const first = hashToken(token, 'a'.repeat(32));
  const second = hashToken(token, 'a'.repeat(32));
  const differentSecret = hashToken(token, 'b'.repeat(32));

  assert.notEqual(first, token);
  assert.equal(first, second);
  assert.notEqual(first, differentSecret);
  assert.equal(safeEqualTokenHashes(first, second), true);
  assert.equal(safeEqualTokenHashes(first, differentSecret), false);
});

void test('user query validation blocks arbitrary Prisma sort fields', () => {
  const valid = GetUsersQuerySchema.safeParse({
    query: { page: '2', limit: '25', sortBy: 'email', sortOrder: 'asc' },
  });
  const invalid = GetUsersQuerySchema.safeParse({
    query: { sortBy: 'password' },
  });

  assert.equal(valid.success, true);
  assert.equal(invalid.success, false);
  if (valid.success) assert.equal(valid.data.query.page, 2);
});

void test('registration normalizes identity fields and rejects unknown input', () => {
  const parsed = RegisterSchema.safeParse({
    body: {
      email: '  Person@Example.COM ',
      username: 'Example_User',
      password: 'Strong!Pass1',
      confirmPassword: 'Strong!Pass1',
    },
  });
  const polluted = RegisterSchema.safeParse({
    body: {
      email: 'person@example.com',
      password: 'Strong!Pass1',
      confirmPassword: 'Strong!Pass1',
      role: 'SUPER_ADMIN',
    },
  });

  assert.equal(parsed.success, true);
  assert.equal(polluted.success, false);
  if (parsed.success) {
    assert.equal(parsed.data.body.email, 'person@example.com');
    assert.equal(parsed.data.body.username, 'example_user');
  }
});

void test('role hierarchy prevents peer and super-admin management', () => {
  const admin = { id: 1, role: Role.ADMIN };
  const peer = { id: 2, role: Role.ADMIN };
  const manager = { id: 3, role: Role.MANAGER };
  const root = { id: 4, role: Role.SUPER_ADMIN };

  assert.doesNotThrow(() => assertCanManageUser(admin, manager));
  assert.throws(() => assertCanManageUser(admin, peer));
  assert.throws(() => assertCanManageUser(admin, root));
  assert.throws(() => assertCanCreateRole(admin, Role.ADMIN));
  assert.deepEqual(rolesVisibleTo(Role.MANAGER), [Role.MANAGER, Role.EMPLOYEE, Role.USER]);
});
