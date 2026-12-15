const { test } = require('node:test');
const assert = require('node:assert');

const rateLimit = require('../src/middleware/rateLimit.middleware');

function mockReqRes(ip = '1.2.3.4') {
  const req = { ip, socket: { remoteAddress: ip } };
  const res = {
    statusCode: null,
    body: null,
    headers: {},
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
    set(k, v) { this.headers[k] = v; return this; },
  };
  return { req, res };
}

test('allows requests under the limit', () => {
  const limiter = rateLimit({ windowMs: 60_000, max: 3 });
  for (let i = 0; i < 3; i++) {
    const { req, res } = mockReqRes();
    let nexted = false;
    limiter(req, res, () => { nexted = true; });
    assert.strictEqual(nexted, true);
  }
});

test('blocks requests over the limit with 429', () => {
  const limiter = rateLimit({ windowMs: 60_000, max: 2 });
  for (let i = 0; i < 2; i++) {
    const { req, res } = mockReqRes('5.6.7.8');
    limiter(req, res, () => {});
  }
  const { req, res } = mockReqRes('5.6.7.8');
  let nexted = false;
  limiter(req, res, () => { nexted = true; });

  assert.strictEqual(nexted, false);
  assert.strictEqual(res.statusCode, 429);
  assert.strictEqual(res.headers['Retry-After'] > 0, true);
});

test('different IPs have independent buckets', () => {
  const limiter = rateLimit({ windowMs: 60_000, max: 1 });
  limiter(mockReqRes('10.0.0.1').req, mockReqRes('10.0.0.1').res, () => {});

  // Same IP blocked on second call
  const same = mockReqRes('10.0.0.1');
  let sameNexted = false;
  limiter(same.req, same.res, () => { sameNexted = true; });
  assert.strictEqual(sameNexted, false);

  // Different IP still allowed
  const other = mockReqRes('10.0.0.2');
  let otherNexted = false;
  limiter(other.req, other.res, () => { otherNexted = true; });
  assert.strictEqual(otherNexted, true);
});
