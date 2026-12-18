const { test, before, after } = require('node:test');
const assert = require('node:assert');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'route-test-secret';
process.env.PAYMENT_WEBHOOK_SECRET = 'route-test-webhook-secret';

// ---- Stub prisma (empty store) BEFORE app modules load ----
const payments = new Map();
const webhookEvents = new Map();
let idCounter = 0;

function matchesWhere(row, where) {
  if (!where) return true;
  for (const [key, cond] of Object.entries(where)) {
    if (key === 'OR') {
      if (!cond.some((sub) => matchesWhere(row, sub))) return false;
      continue;
    }
    if (cond && typeof cond === 'object' && 'in' in cond) {
      if (!cond.in.includes(row[key])) return false;
      continue;
    }
    if (row[key] !== cond) return false;
  }
  return true;
}

const fakePrisma = {
  $transaction: async (fn) => fn(fakePrisma),
  $executeRaw: async () => 0,
  payment: {
    findUnique: async ({ where }) => {
      if (where.id) return payments.get(where.id) || null;
      if (where.idempotencyKey) {
        for (const p of payments.values()) {
          if (p.idempotencyKey === where.idempotencyKey) return p;
        }
      }
      return null;
    },
    findFirst: async ({ where }) => {
      for (const p of payments.values()) {
        if (matchesWhere(p, where)) return p;
      }
      return null;
    },
    findMany: async ({ where } = {}) =>
      [...payments.values()].filter((p) => matchesWhere(p, where)),
    count: async ({ where } = {}) =>
      [...payments.values()].filter((p) => matchesWhere(p, where)).length,
    create: async ({ data }) => {
      const row = {
        id: `pay-${++idCounter}`,
        providerOrderId: null,
        providerPaymentId: null,
        paymentMethod: null,
        failureReason: null,
        refundAmount: null,
        refundedAmount: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...data,
      };
      payments.set(row.id, row);
      return row;
    },
    update: async ({ where, data }) => {
      const row = payments.get(where.id);
      if (!row) throw new Error('not found');
      Object.assign(row, data, { updatedAt: new Date() });
      return row;
    },
    updateMany: async ({ where, data }) => {
      let count = 0;
      for (const p of payments.values()) {
        if (matchesWhere(p, where)) { Object.assign(p, data); count++; }
      }
      return { count };
    },
  },
  webhookEvent: {
    create: async ({ data }) => {
      const key = `${data.provider}:${data.eventId}`;
      if (webhookEvents.has(key)) {
        const err = new Error('dup'); err.code = 'P2002'; throw err;
      }
      const row = { id: `evt-${webhookEvents.size + 1}`, processed: false, ...data };
      webhookEvents.set(key, row);
      return row;
    },
    update: async ({ where, data }) => {
      for (const row of webhookEvents.values()) {
        if (row.id === where.id) { Object.assign(row, data); return row; }
      }
      throw new Error('not found');
    },
    delete: async ({ where }) => {
      for (const [key, row] of webhookEvents) {
        if (row.id === where.id) { webhookEvents.delete(key); return row; }
      }
      throw new Error('not found');
    },
  },
};

function stubModule(path, exports) {
  require.cache[require.resolve(path)] = {
    id: path, filename: path, loaded: true, exports,
  };
}

stubModule('../src/config/prisma', fakePrisma);
stubModule('../src/services/order.client', {
  getOrder: async (orderId) => ({
    id: orderId, userEmail: 'alice@example.com',
    status: 'PENDING', totalAmount: 100,
  }),
  postPaymentStatus: async () => ({}),
});
stubModule('../src/providers/index', {
  getProvider: () => ({
    name: 'mock', simulated: true,
    createOrder: async () => ({ providerOrderId: 'prov_o_1' }),
    fetchOrderStatus: async () => ({ status: 'PENDING' }),
    refund: async () => ({ refundId: 'rf_1' }),
    verifyWebhookSignature: (body, sig) => sig === 'good',
    extractWebhookEvent: (body) => JSON.parse(body.toString('utf8')),
  }),
});

const app = require('../src/app');

let server;
let baseUrl;

const userToken = jwt.sign(
  { sub: 'alice@example.com', role: 'USER' },
  process.env.JWT_SECRET,
  { algorithm: 'HS256' }
);

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      baseUrl = `http://localhost:${server.address().port}`;
      resolve();
    });
  });
});

after(() => server.close());

test('POST /initiate without JWT -> 401', async () => {
  const res = await fetch(`${baseUrl}/api/payments/initiate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderId: 'o1' }),
  });
  assert.strictEqual(res.status, 401);
});

test('GET /my-payments without JWT -> 401', async () => {
  const res = await fetch(`${baseUrl}/api/payments/my-payments`);
  assert.strictEqual(res.status, 401);
});

test('GET /my-payments with valid JWT -> 200 list', async () => {
  const res = await fetch(`${baseUrl}/api/payments/my-payments`, {
    headers: { Authorization: `Bearer ${userToken}` },
  });
  assert.strictEqual(res.status, 200);
  const body = await res.json();
  assert.ok(Array.isArray(body.content));
});

test('GET /:id unknown payment -> 404', async () => {
  const res = await fetch(`${baseUrl}/api/payments/nope`, {
    headers: { Authorization: `Bearer ${userToken}` },
  });
  assert.strictEqual(res.status, 404);
});

test('POST /initiate end-to-end via HTTP -> 201 PENDING', async () => {
  const res = await fetch(`${baseUrl}/api/payments/initiate`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${userToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ orderId: 'order-http-1', paymentMethod: 'card' }),
  });
  assert.strictEqual(res.status, 201);
  const body = await res.json();
  assert.strictEqual(body.status, 'PENDING');
  assert.strictEqual(body.providerOrderId, 'prov_o_1');
});

test('POST /webhook bad signature -> 401', async () => {
  const res = await fetch(`${baseUrl}/api/payments/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': 'bad' },
    body: JSON.stringify({ eventId: 'e1' }),
  });
  assert.strictEqual(res.status, 401);
});

test('POST /webhook valid signature -> 200 received', async () => {
  const payload = JSON.stringify({
    eventId: 'e2', eventType: 'payment.success',
    providerOrderId: 'prov_o_1', providerPaymentId: 'pp_1',
  });
  const res = await fetch(`${baseUrl}/api/payments/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': 'good' },
    body: payload,
  });
  assert.strictEqual(res.status, 200);
  const body = await res.json();
  assert.strictEqual(body.received, true);
});

test('unknown route -> 404 JSON', async () => {
  const res = await fetch(`${baseUrl}/api/payments/nonexistent-route`, {
    headers: { Authorization: `Bearer ${userToken}` },
  });
  assert.strictEqual(res.status, 404);
});
