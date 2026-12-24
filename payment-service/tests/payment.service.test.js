const { test, beforeEach } = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');

// ---- In-memory Prisma stub (payments + webhook_events) ----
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
  // Advisory-lock + transaction passthrough — the fake is single-threaded
  // so the lock is a no-op; $transaction just runs the callback with the
  // same fake client (tx === prisma).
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
      if (data.idempotencyKey) {
        for (const p of payments.values()) {
          if (p.idempotencyKey === data.idempotencyKey) {
            const err = new Error('Unique constraint failed');
            err.code = 'P2002';
            throw err;
          }
        }
      }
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
        if (matchesWhere(p, where)) {
          Object.assign(p, data);
          count++;
        }
      }
      return { count };
    },
  },
  webhookEvent: {
    create: async ({ data }) => {
      const key = `${data.provider}:${data.eventId}`;
      if (webhookEvents.has(key)) {
        const err = new Error('Unique constraint failed');
        err.code = 'P2002';
        throw err;
      }
      const row = { id: `evt-${webhookEvents.size + 1}`, processed: false, ...data };
      webhookEvents.set(key, row);
      return row;
    },
    update: async ({ where, data }) => {
      for (const [key, row] of webhookEvents) {
        if (row.id === where.id) {
          Object.assign(row, data);
          return row;
        }
      }
      throw new Error('not found');
    },
    delete: async ({ where }) => {
      for (const [key, row] of webhookEvents) {
        if (row.id === where.id) {
          webhookEvents.delete(key);
          return row;
        }
      }
      throw new Error('not found');
    },
    updateMany: async ({ where, data }) => {
      let count = 0;
      for (const [key, row] of webhookEvents) {
        if (matchesWhere(row, where)) {
          Object.assign(row, data);
          count++;
        }
      }
      return { count };
    },
  },
};

// ---- Stub order.client (returns a configurable order) ----
let mockOrder = {
  id: 'order-1',
  userEmail: 'alice@example.com',
  status: 'PENDING',
  totalAmount: 499.0,
};
let orderClientError = null;
const orderStatusCalls = [];
let orderStatusError = null;

const orderClientPath = require.resolve('../src/services/order.client');
require.cache[orderClientPath] = {
  id: orderClientPath,
  filename: orderClientPath,
  loaded: true,
  exports: {
    getOrder: async (orderId, token) => {
      if (orderClientError) throw orderClientError;
      return { ...mockOrder, id: orderId };
    },
    postPaymentStatus: async (orderId, outcome) => {
      orderStatusCalls.push({ orderId, outcome });
      if (orderStatusError) throw orderStatusError;
      return { id: orderId, status: outcome === 'SUCCESS' ? 'CONFIRMED' : 'PAYMENT_FAILED' };
    },
  },
};

// ---- Stub providers/index with a programmable fake provider ----
let providerBehaviour = {
  createOrderResult: { providerOrderId: 'prov_order_1' },
  createOrderError: null,
  fetchStatusResult: { status: 'SUCCESS', providerPaymentId: 'prov_pay_1' },
  fetchStatusError: null,
  refundError: null,
};

const fakeProvider = {
  name: 'mock',
  simulated: true,
  createOrder: async () => {
    if (providerBehaviour.createOrderError) throw providerBehaviour.createOrderError;
    return providerBehaviour.createOrderResult;
  },
  fetchOrderStatus: async () => {
    if (providerBehaviour.fetchStatusError) throw providerBehaviour.fetchStatusError;
    return providerBehaviour.fetchStatusResult;
  },
  refund: async () => {
    if (providerBehaviour.refundError) throw providerBehaviour.refundError;
    return { refundId: 'rfnd_1' };
  },
  verifyWebhookSignature: (rawBody, signature) => signature === 'valid-sig',
  extractWebhookEvent: (rawBody) => JSON.parse(rawBody.toString('utf8')),
};

const providersPath = require.resolve('../src/providers/index');
require.cache[providersPath] = {
  id: providersPath,
  filename: providersPath,
  loaded: true,
  exports: { getProvider: () => fakeProvider },
};

// ---- Stub prisma BEFORE requiring the service ----
const prismaPath = require.resolve('../src/config/prisma');
require.cache[prismaPath] = {
  id: prismaPath,
  filename: prismaPath,
  loaded: true,
  exports: fakePrisma,
};

const paymentService = require('../src/services/payment.service');
const HttpError = require('../src/errors/HttpError');

const ALICE = { email: 'alice@example.com', role: 'USER' };
const ADMIN = { email: 'admin@example.com', role: 'ADMIN' };
const BOB = { email: 'bob@example.com', role: 'USER' };

beforeEach(() => {
  payments.clear();
  webhookEvents.clear();
  idCounter = 0;
  orderClientError = null;
  orderStatusCalls.length = 0;
  orderStatusError = null;
  providerBehaviour = {
    createOrderResult: { providerOrderId: 'prov_order_1' },
    createOrderError: null,
    fetchStatusResult: { status: 'SUCCESS', providerPaymentId: 'prov_pay_1' },
    fetchStatusError: null,
    refundError: null,
  };
  mockOrder = {
    id: 'order-1',
    userEmail: 'alice@example.com',
    status: 'PENDING',
    totalAmount: 499.0,
  };
});

async function initiate(overrides = {}) {
  return paymentService.initiatePayment({
    userEmail: ALICE.email,
    authToken: 'jwt',
    orderId: 'order-1',
    ...overrides,
  });
}

// ---------- initiation ----------

test('initiate creates PENDING payment with provider order id', async () => {
  const p = await initiate({ paymentMethod: 'upi' });

  assert.strictEqual(p.status, 'PENDING');
  assert.strictEqual(p.providerOrderId, 'prov_order_1');
  assert.strictEqual(p.amount, 499);
  assert.strictEqual(p.userEmail, 'alice@example.com');
  assert.strictEqual(p.simulated, true);
});

test('initiate rejects missing orderId', async () => {
  await assert.rejects(() => initiate({ orderId: null }),
    (e) => e.statusCode === 400);
});

test('initiate rejects order belonging to another user', async () => {
  await assert.rejects(
    () => paymentService.initiatePayment({
      userEmail: BOB.email, authToken: 'jwt', orderId: 'order-1',
    }),
    (e) => e.statusCode === 403
  );
});

test('initiate rejects non-payable order status', async () => {
  mockOrder.status = 'DELIVERED';
  await assert.rejects(() => initiate(), (e) => e.statusCode === 409);
});

test('initiate rejects invalid order total', async () => {
  mockOrder.totalAmount = -5;
  await assert.rejects(() => initiate(), (e) => e.statusCode === 502);
});

test('initiate returns existing payment for duplicate idempotency key', async () => {
  const first = await initiate({ idempotencyKey: 'key-1' });
  const second = await initiate({ idempotencyKey: 'key-1' });

  assert.strictEqual(second.id, first.id);
  assert.strictEqual(payments.size, 1);
});

test('initiate returns active payment instead of duplicating per order', async () => {
  const first = await initiate();
  const second = await initiate();

  assert.strictEqual(second.id, first.id);
  assert.strictEqual(payments.size, 1);
});

test('concurrent initiate with same key resolves to one payment', async () => {
  // Simulate the P2002 race: first create wins, second hits unique violation
  // then finds the winner's row.
  const [a, b] = await Promise.all([
    initiate({ idempotencyKey: 'race-1' }),
    initiate({ idempotencyKey: 'race-1' }),
  ]);

  assert.strictEqual(a.id, b.id);
});

test('stale INITIATED payment expires so order can be paid again', async () => {
  // Orphaned INITIATED row (simulates crash before provider call).
  const orphan = await fakePrisma.payment.create({
    data: {
      orderId: 'order-1', userEmail: ALICE.email, amount: 499,
      currency: 'INR', provider: 'mock', status: 'INITIATED',
    },
  });
  orphan.createdAt = new Date(Date.now() - 11 * 60 * 1000);

  const p = await initiate();

  assert.notStrictEqual(p.id, orphan.id);
  assert.strictEqual(payments.get(orphan.id).status, 'FAILED');
  assert.strictEqual(p.status, 'PENDING');
});

test('fresh INITIATED payment is returned, not duplicated', async () => {
  const orphan = await fakePrisma.payment.create({
    data: {
      orderId: 'order-1', userEmail: ALICE.email, amount: 499,
      currency: 'INR', provider: 'mock', status: 'INITIATED',
    },
  });

  const p = await initiate();
  assert.strictEqual(p.id, orphan.id);
});

test('provider createOrder failure marks payment FAILED and throws 502', async () => {
  providerBehaviour.createOrderError = new Error('provider down');

  await assert.rejects(() => initiate(), (e) => e.statusCode === 502);

  const only = [...payments.values()][0];
  assert.strictEqual(only.status, 'FAILED');
});

// ---------- access control ----------

test('getPayment denies other users, allows owner and admin', async () => {
  const p = await initiate();

  await assert.rejects(
    () => paymentService.getPayment(p.id, BOB),
    (e) => e.statusCode === 403
  );
  assert.strictEqual((await paymentService.getPayment(p.id, ALICE)).id, p.id);
  assert.strictEqual((await paymentService.getPayment(p.id, ADMIN)).id, p.id);
});

test('getMyPayments returns only own payments', async () => {
  await initiate();
  mockOrder.userEmail = 'bob@example.com';
  await paymentService.initiatePayment({
    userEmail: BOB.email, authToken: 'jwt', orderId: 'order-2',
  });

  const alicePayments = await paymentService.getMyPayments(ALICE.email);
  assert.strictEqual(alicePayments.content.length, 1);
  assert.strictEqual(alicePayments.content[0].userEmail, 'alice@example.com');
  assert.strictEqual(alicePayments.totalElements, 1);
});

// ---------- verify ----------

test('verifyPayment marks SUCCESS from provider evidence', async () => {
  const p = await initiate();
  const verified = await paymentService.verifyPayment(p.id, ALICE);

  assert.strictEqual(verified.status, 'SUCCESS');
  assert.strictEqual(verified.providerPaymentId, 'prov_pay_1');
});

test('verifyPayment marks FAILED on provider failure', async () => {
  providerBehaviour.fetchStatusResult = {
    status: 'FAILED', providerPaymentId: 'prov_pay_x', failureReason: 'card declined',
  };
  const p = await initiate();
  const verified = await paymentService.verifyPayment(p.id, ALICE);

  assert.strictEqual(verified.status, 'FAILED');
  assert.strictEqual(verified.failureReason, 'card declined');
});

test('verifyPayment keeps PENDING when provider outcome unknown', async () => {
  providerBehaviour.fetchStatusResult = { status: 'PENDING' };
  const p = await initiate();
  const verified = await paymentService.verifyPayment(p.id, ALICE);

  assert.strictEqual(verified.status, 'PENDING');
});

test('verifyPayment returns 502 on provider timeout, status unchanged', async () => {
  providerBehaviour.fetchStatusError = new Error('timeout');
  const p = await initiate();

  await assert.rejects(
    () => paymentService.verifyPayment(p.id, ALICE),
    (e) => e.statusCode === 502
  );
  assert.strictEqual(payments.get(p.id).status, 'PENDING');
});

test('verifyPayment never regresses REFUND_PENDING', async () => {
  const p = await initiate();
  payments.get(p.id).status = 'REFUND_PENDING';

  const v = await paymentService.verifyPayment(p.id, ALICE);
  assert.strictEqual(v.status, 'REFUND_PENDING');
});

test('FAILED payment reconciles to SUCCESS when provider reports paid', async () => {
  const p = await initiate();
  payments.get(p.id).status = 'FAILED';

  const v = await paymentService.verifyPayment(p.id, ALICE);
  assert.strictEqual(v.status, 'SUCCESS');
});

// ---------- refund ----------

test('refund only allowed after SUCCESS', async () => {
  const p = await initiate(); // PENDING
  await assert.rejects(
    () => paymentService.requestRefund(p.id, ALICE),
    (e) => e.statusCode === 409
  );
});

test('refund succeeds and marks REFUNDED', async () => {
  const p = await initiate();
  await paymentService.verifyPayment(p.id, ALICE); // -> SUCCESS

  const refunded = await paymentService.requestRefund(p.id, ALICE);
  assert.strictEqual(refunded.status, 'REFUNDED');
  assert.strictEqual(refunded.refundAmount, 499);
});

test('duplicate refund is rejected', async () => {
  const p = await initiate();
  await paymentService.verifyPayment(p.id, ALICE);
  await paymentService.requestRefund(p.id, ALICE);

  await assert.rejects(
    () => paymentService.requestRefund(p.id, ALICE),
    (e) => e.statusCode === 409
  );
});

test('refund reverts to SUCCESS when provider refund fails', async () => {
  const p = await initiate();
  await paymentService.verifyPayment(p.id, ALICE);
  providerBehaviour.refundError = new Error('refund api down');

  await assert.rejects(
    () => paymentService.requestRefund(p.id, ALICE),
    (e) => e.statusCode === 502
  );
  assert.strictEqual(payments.get(p.id).status, 'SUCCESS');
});

test('refund rejects amount above payment total', async () => {
  const p = await initiate();
  await paymentService.verifyPayment(p.id, ALICE);

  await assert.rejects(
    () => paymentService.requestRefund(p.id, ALICE, { amount: 9999 }),
    (e) => e.statusCode === 400
  );
});

test('partial refunds accumulate and only fully refund at total', async () => {
  const p = await initiate(); // amount 499
  await paymentService.verifyPayment(p.id, ALICE);

  const first = await paymentService.requestRefund(p.id, ALICE, { amount: 200 });
  assert.strictEqual(first.status, 'SUCCESS'); // not fully refunded
  assert.strictEqual(first.refundedAmount, 200);

  // Cannot refund more than the remaining 299.
  await assert.rejects(
    () => paymentService.requestRefund(p.id, ALICE, { amount: 300 }),
    (e) => e.statusCode === 400
  );

  const second = await paymentService.requestRefund(p.id, ALICE, { amount: 299 });
  assert.strictEqual(second.status, 'REFUNDED');
  assert.strictEqual(second.refundedAmount, 499);

  // Fully refunded — no more refunds.
  await assert.rejects(
    () => paymentService.requestRefund(p.id, ALICE),
    (e) => e.statusCode === 409
  );
});

// ---------- webhook ----------

function webhookBody(overrides = {}) {
  return Buffer.from(JSON.stringify({
    eventId: 'evt_1',
    eventType: 'payment.success',
    providerOrderId: 'prov_order_1',
    providerPaymentId: 'prov_pay_1',
    ...overrides,
  }));
}

test('webhook rejects invalid signature', async () => {
  await assert.rejects(
    () => paymentService.handleWebhook(webhookBody(), 'bad-sig'),
    (e) => e.statusCode === 401
  );
});

test('webhook marks payment SUCCESS on valid signed event', async () => {
  const p = await initiate();
  const result = await paymentService.handleWebhook(webhookBody(), 'valid-sig');

  assert.strictEqual(result.received, true);
  assert.strictEqual(result.duplicate, false);
  assert.strictEqual(payments.get(p.id).status, 'SUCCESS');
});

test('duplicate webhook delivery is deduplicated', async () => {
  await initiate();
  await paymentService.handleWebhook(webhookBody(), 'valid-sig');
  const second = await paymentService.handleWebhook(webhookBody(), 'valid-sig');

  assert.strictEqual(second.duplicate, true);
  assert.strictEqual(webhookEvents.size, 1);
});

test('webhook failure event marks payment FAILED', async () => {
  const p = await initiate();
  await paymentService.handleWebhook(
    webhookBody({ eventId: 'evt_2', eventType: 'payment.failed', failureReason: 'declined' }),
    'valid-sig'
  );

  assert.strictEqual(payments.get(p.id).status, 'FAILED');
  assert.strictEqual(payments.get(p.id).failureReason, 'declined');
});

test('webhook does not regress a SUCCESS payment', async () => {
  const p = await initiate();
  await paymentService.handleWebhook(webhookBody(), 'valid-sig'); // SUCCESS
  // Late failure event for the same order — must not overwrite SUCCESS.
  await paymentService.handleWebhook(
    webhookBody({ eventId: 'evt_late', eventType: 'payment.failed' }),
    'valid-sig'
  );

  assert.strictEqual(payments.get(p.id).status, 'SUCCESS');
});

test('webhook success reconciles a FAILED payment', async () => {
  const p = await initiate();
  payments.get(p.id).status = 'FAILED';

  await paymentService.handleWebhook(webhookBody({ eventId: 'evt_recover' }), 'valid-sig');

  assert.strictEqual(payments.get(p.id).status, 'SUCCESS');
});

test('webhook success never touches REFUND_PENDING', async () => {
  const p = await initiate();
  payments.get(p.id).status = 'REFUND_PENDING';

  await paymentService.handleWebhook(webhookBody({ eventId: 'evt_refund_pending' }), 'valid-sig');

  assert.strictEqual(payments.get(p.id).status, 'REFUND_PENDING');
});

test('webhook success with correct amount/currency marks SUCCESS', async () => {
  const p = await initiate();
  await paymentService.handleWebhook(
    webhookBody({ eventId: 'evt_amt_ok', amount: 499, currency: 'INR' }),
    'valid-sig'
  );
  assert.strictEqual(payments.get(p.id).status, 'SUCCESS');
});

test('webhook success with wrong amount does NOT mark SUCCESS', async () => {
  const p = await initiate();
  await paymentService.handleWebhook(
    webhookBody({ eventId: 'evt_amt_bad', amount: 1, currency: 'INR' }),
    'valid-sig'
  );
  assert.strictEqual(payments.get(p.id).status, 'PENDING');
});

test('webhook success with wrong currency does NOT mark SUCCESS', async () => {
  const p = await initiate();
  await paymentService.handleWebhook(
    webhookBody({ eventId: 'evt_ccy_bad', amount: 499, currency: 'USD' }),
    'valid-sig'
  );
  assert.strictEqual(payments.get(p.id).status, 'PENDING');
});

test('webhook processing failure removes dedup marker so retry works', async () => {
  const p = await initiate();
  const origUpdate = fakePrisma.payment.update;
  fakePrisma.payment.update = async () => { throw new Error('db down'); };

  await assert.rejects(
    () => paymentService.handleWebhook(webhookBody(), 'valid-sig')
  );
  fakePrisma.payment.update = origUpdate;

  // Dedup marker was rolled back — provider retry reprocesses.
  assert.strictEqual(webhookEvents.size, 0);
  const retry = await paymentService.handleWebhook(webhookBody(), 'valid-sig');
  assert.strictEqual(retry.duplicate, false);
  assert.strictEqual(payments.get(p.id).status, 'SUCCESS');
});

// ---------- order-service payment-status callback ----------

test('verify SUCCESS notifies order-service with SUCCESS outcome', async () => {
  const p = await initiate();
  const res = await paymentService.verifyPayment(p.id, ALICE);

  assert.strictEqual(res.status, 'SUCCESS');
  assert.deepStrictEqual(orderStatusCalls, [{ orderId: 'order-1', outcome: 'SUCCESS' }]);
});

test('verify FAILED notifies order-service with FAILED outcome', async () => {
  const p = await initiate();
  providerBehaviour.fetchStatusResult = { status: 'FAILED', failureReason: 'declined' };

  const res = await paymentService.verifyPayment(p.id, ALICE);

  assert.strictEqual(res.status, 'FAILED');
  assert.deepStrictEqual(orderStatusCalls, [{ orderId: 'order-1', outcome: 'FAILED' }]);
});

test('verify still succeeds when order callback fails (webhook reconciles)', async () => {
  const p = await initiate();
  orderStatusError = new Error('order service down');

  const res = await paymentService.verifyPayment(p.id, ALICE);

  assert.strictEqual(res.status, 'SUCCESS');
});

test('webhook success notifies order-service', async () => {
  const p = await initiate();
  await paymentService.handleWebhook(webhookBody(), 'valid-sig');

  assert.deepStrictEqual(orderStatusCalls, [{ orderId: 'order-1', outcome: 'SUCCESS' }]);
});

test('webhook failure notifies order-service with FAILED', async () => {
  const p = await initiate();
  await paymentService.handleWebhook(
    webhookBody({ eventId: 'evt_fail_cb', eventType: 'payment.failed' }),
    'valid-sig'
  );

  assert.deepStrictEqual(orderStatusCalls, [{ orderId: 'order-1', outcome: 'FAILED' }]);
});

test('webhook retries order callback when payment row already SUCCESS', async () => {
  const p = await initiate();
  payments.get(p.id).status = 'SUCCESS'; // prior run updated payment, callback failed

  await paymentService.handleWebhook(webhookBody({ eventId: 'evt_retry_cb' }), 'valid-sig');

  assert.deepStrictEqual(orderStatusCalls, [{ orderId: 'order-1', outcome: 'SUCCESS' }]);
});

test('webhook order-callback 5xx rolls back dedup marker for provider retry', async () => {
  const p = await initiate();
  orderStatusError = new HttpError(502, 'Order service unreachable');

  await assert.rejects(
    () => paymentService.handleWebhook(webhookBody({ eventId: 'evt_cb_5xx' }), 'valid-sig')
  );
  assert.strictEqual(webhookEvents.size, 0);

  orderStatusError = null;
  const retry = await paymentService.handleWebhook(webhookBody({ eventId: 'evt_cb_5xx' }), 'valid-sig');
  assert.strictEqual(retry.duplicate, false);
  assert.deepStrictEqual(orderStatusCalls.at(-1), { orderId: 'order-1', outcome: 'SUCCESS' });
});

test('webhook order-callback 4xx is permanent — event still processed', async () => {
  const p = await initiate();
  orderStatusError = new HttpError(409, 'Cannot apply payment outcome');

  const res = await paymentService.handleWebhook(webhookBody({ eventId: 'evt_cb_4xx' }), 'valid-sig');

  assert.strictEqual(res.received, true);
  assert.strictEqual(webhookEvents.size, 1); // marker kept — no infinite retries
});

// ---------- cash on delivery ----------

test('COD initiate skips provider and returns PENDING payment', async () => {
  providerBehaviour.createOrderError = new Error('provider must not be called');

  const p = await initiate({ paymentMethod: 'COD' });

  assert.strictEqual(p.status, 'PENDING');
  assert.strictEqual(p.provider, 'cod');
  assert.strictEqual(p.providerOrderId, null);
  assert.strictEqual(p.paymentMethod, 'COD');
  assert.strictEqual(p.amount, 499);
});

test('COD initiate confirms the order via payment-status callback', async () => {
  await initiate({ paymentMethod: 'COD' });

  assert.deepStrictEqual(orderStatusCalls, [{ orderId: 'order-1', outcome: 'SUCCESS' }]);
});

test('COD initiate is case-insensitive', async () => {
  const p = await initiate({ paymentMethod: 'cod' });
  assert.strictEqual(p.status, 'PENDING');
  assert.strictEqual(p.provider, 'cod');
});

test('COD payment replay via idempotency key returns same payment', async () => {
  const first = await initiate({ paymentMethod: 'COD', idempotencyKey: 'cod-key-1' });
  providerBehaviour.createOrderError = new Error('must not be called');

  const replay = await initiate({ paymentMethod: 'COD', idempotencyKey: 'cod-key-1' });

  assert.strictEqual(replay.id, first.id);
  assert.strictEqual(replay.status, 'PENDING');
});

test('second COD initiate returns the pending COD payment', async () => {
  const first = await initiate({ paymentMethod: 'COD', idempotencyKey: 'cod-key-a' });

  // The COD payment stays PENDING (cash on delivery) — a repeat COD
  // initiate is idempotent and returns the same row rather than 409.
  const second = await initiate({ paymentMethod: 'COD', idempotencyKey: 'cod-key-b' });
  assert.strictEqual(second.id, first.id);
});

test('COD retry on an already-confirmed order returns the pending payment', async () => {
  const cod = await initiate({ paymentMethod: 'COD' });
  mockOrder.status = 'CONFIRMED'; // order-service applied the SUCCESS callback

  const retry = await initiate({ paymentMethod: 'COD', idempotencyKey: 'cod-retry' });
  assert.strictEqual(retry.id, cod.id);
  assert.strictEqual(retry.status, 'PENDING');
});

test('COD order can switch to online payment (pay now)', async () => {
  const cod = await initiate({ paymentMethod: 'COD' });
  mockOrder.status = 'CONFIRMED';

  const online = await initiate({ paymentMethod: 'UPI', idempotencyKey: 'upi-after-cod' });

  assert.notStrictEqual(online.id, cod.id);
  assert.strictEqual(online.status, 'PENDING');
  assert.strictEqual(online.providerOrderId, 'prov_order_1');
  // The COD row was superseded, not deleted.
  const codRow = payments.get(cod.id);
  assert.strictEqual(codRow.status, 'FAILED');
  assert.strictEqual(codRow.failureReason, 'Superseded by online payment');
});

test('online payment on CONFIRMED order without COD is rejected', async () => {
  mockOrder.status = 'CONFIRMED';

  await assert.rejects(
    () => initiate({ paymentMethod: 'UPI' }),
    (err) => err instanceof HttpError && err.statusCode === 409
  );
});

test('online payment on CONFIRMED order with SUCCESS payment is rejected', async () => {
  await initiate({ paymentMethod: 'UPI', idempotencyKey: 'upi-1' });
  payments.get('pay-1').status = 'SUCCESS';
  mockOrder.status = 'CONFIRMED';

  await assert.rejects(
    () => initiate({ paymentMethod: 'UPI', idempotencyKey: 'upi-2' }),
    (err) => err instanceof HttpError && err.statusCode === 409
  );
});

test('non-COD payment still goes through provider flow', async () => {
  const p = await initiate({ paymentMethod: 'upi' });
  assert.strictEqual(p.status, 'PENDING');
  assert.strictEqual(p.providerOrderId, 'prov_order_1');
});
