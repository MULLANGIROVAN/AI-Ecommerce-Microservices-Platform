const { test } = require('node:test');
const assert = require('node:assert');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'test-secret-for-middleware';

const authMiddleware = require('../src/middleware/auth.middleware');

function mockReqRes(token) {
  const req = { headers: {} };
  if (token !== undefined) req.headers.authorization = `Bearer ${token}`;
  const res = {
    statusCode: null,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
  };
  return { req, res };
}

function run(token) {
  const { req, res } = mockReqRes(token);
  let nexted = false;
  authMiddleware(req, res, () => { nexted = true; });
  return { req, res, nexted };
}

test('valid JWT passes and attaches user claims', () => {
  const token = jwt.sign({ sub: 'a@b.com', role: 'USER' }, process.env.JWT_SECRET, { algorithm: 'HS384' });
  const { req, res, nexted } = run(token);

  assert.strictEqual(nexted, true);
  assert.deepStrictEqual(req.user, { email: 'a@b.com', role: 'USER' });
});

test('missing Authorization header -> 401', () => {
  const { res, nexted } = run(undefined);
  assert.strictEqual(nexted, false);
  assert.strictEqual(res.statusCode, 401);
});

test('malformed token -> 401', () => {
  const { res, nexted } = run('not-a-jwt');
  assert.strictEqual(nexted, false);
  assert.strictEqual(res.statusCode, 401);
});

test('token signed with wrong secret -> 401', () => {
  const token = jwt.sign({ sub: 'a@b.com' }, 'wrong-secret', { algorithm: 'HS256' });
  const { res, nexted } = run(token);
  assert.strictEqual(nexted, false);
  assert.strictEqual(res.statusCode, 401);
});

test('expired token -> 401', () => {
  const token = jwt.sign({ sub: 'a@b.com' }, process.env.JWT_SECRET, {
    algorithm: 'HS256', expiresIn: '-1s',
  });
  const { res, nexted } = run(token);
  assert.strictEqual(nexted, false);
  assert.strictEqual(res.statusCode, 401);
});
