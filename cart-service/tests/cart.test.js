const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseQuantity, parseProductId } = require('../src/controllers/cart.controller');

test('parseQuantity accepts positive integers', () => {
  assert.equal(parseQuantity(1), 1);
  assert.equal(parseQuantity('5'), 5);
  assert.equal(parseQuantity(999), 999);
});

test('parseQuantity rejects invalid values', () => {
  for (const v of [0, -1, 1.5, 'abc', null, 1000, NaN]) {
    assert.throws(() => parseQuantity(v), (e) => e.status === 400);
  }
});

test('parseProductId accepts positive integers only', () => {
  assert.equal(parseProductId('42'), 42);
  for (const v of [0, -3, 1.5, 'x', null]) {
    assert.throws(() => parseProductId(v), (e) => e.status === 400);
  }
});
