const { test } = require('node:test');
const assert = require('node:assert');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'test-secret';
const authMiddleware = require('../src/middleware/auth.middleware');

function mockRes() {
  return {
    statusCode: null,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
  };
}

test('rejects request with no Authorization header', () => {
  const req = { headers: {} };
  const res = mockRes();
  let nextCalled = false;

  authMiddleware(req, res, () => { nextCalled = true; });

  assert.strictEqual(res.statusCode, 401);
  assert.strictEqual(nextCalled, false);
});

test('rejects request with malformed header', () => {
  const req = { headers: { authorization: 'Token abc' } };
  const res = mockRes();

  authMiddleware(req, res, () => {});

  assert.strictEqual(res.statusCode, 401);
});

test('rejects invalid token', () => {
  const req = { headers: { authorization: 'Bearer not.a.token' } };
  const res = mockRes();

  authMiddleware(req, res, () => {});

  assert.strictEqual(res.statusCode, 401);
  assert.strictEqual(res.body.message, 'Invalid token');
});

test('rejects expired token', () => {
  const expired = jwt.sign({ role: 'USER' }, 'test-secret', {
    subject: 'a@b.com',
    expiresIn: '-1h',
  });
  const req = { headers: { authorization: `Bearer ${expired}` } };
  const res = mockRes();

  authMiddleware(req, res, () => {});

  assert.strictEqual(res.statusCode, 401);
  assert.strictEqual(res.body.message, 'Token expired');
});

test('rejects token signed with wrong secret', () => {
  const forged = jwt.sign({ role: 'ADMIN' }, 'wrong-secret', {
    subject: 'a@b.com',
  });
  const req = { headers: { authorization: `Bearer ${forged}` } };
  const res = mockRes();

  authMiddleware(req, res, () => {});

  assert.strictEqual(res.statusCode, 401);
});

test('accepts valid token and attaches user from claims', () => {
  const token = jwt.sign({ role: 'USER' }, 'test-secret', {
    subject: 'alice@example.com',
  });
  const req = { headers: { authorization: `Bearer ${token}` } };
  const res = mockRes();
  let nextCalled = false;

  authMiddleware(req, res, () => { nextCalled = true; });

  assert.strictEqual(nextCalled, true);
  assert.deepStrictEqual(req.user, {
    email: 'alice@example.com',
    role: 'USER',
  });
});
