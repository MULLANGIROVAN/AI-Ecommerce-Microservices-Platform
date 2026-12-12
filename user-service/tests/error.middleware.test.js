const { test } = require('node:test');
const assert = require('node:assert');
const errorMiddleware = require('../src/middleware/error.middleware');

function mockRes() {
  return {
    statusCode: null,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
  };
}

test('returns exposed HttpError status and message', () => {
  const err = new Error('Profile not found');
  err.statusCode = 404;
  err.expose = true;
  const res = mockRes();

  errorMiddleware(err, {}, res, () => {});

  assert.strictEqual(res.statusCode, 404);
  assert.strictEqual(res.body.message, 'Profile not found');
});

test('hides message for unexpected errors', () => {
  const err = new Error('database exploded: password=secret');
  const res = mockRes();

  errorMiddleware(err, {}, res, () => {});

  assert.strictEqual(res.statusCode, 500);
  assert.strictEqual(res.body.message, 'Internal server error');
});
