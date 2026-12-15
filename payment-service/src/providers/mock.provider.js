const crypto = require('crypto');
const { randomUUID } = require('crypto');

// SIMULATED provider — used only when Razorpay credentials are absent.
// Every response is flagged simulated:true; no real money moves.
//
// Behaviour:
//  - createOrder  -> fake providerOrderId, order is instantly "paid"
//    (simulates a successful checkout for local dev/testing).
//  - fetchOrderStatus -> outcome controlled by MOCK_PAYMENT_OUTCOME env:
//    'success' (default) -> SUCCESS, 'failed' -> FAILED,
//    'pending' -> PENDING (payment never completes, for testing timeouts).
//    The literal marker '_fail' in the providerOrderId also forces FAILED.
//  - refund      -> instant success.
//  - webhooks    -> same HMAC scheme as Razorpay but with
//    PAYMENT_WEBHOOK_SECRET; accepts a simple event shape:
//    { eventId, eventType: 'payment.success'|'payment.failed',
//      providerOrderId, providerPaymentId, failureReason? }

const TIMEOUT_MS = 500;

function simulateLatency() {
  return new Promise((resolve) => setTimeout(resolve, TIMEOUT_MS));
}

// Deterministic id derived from the order id so tests are stable.
function mockPaymentId(providerOrderId) {
  return `pay_mock_${providerOrderId.replace(/[^a-zA-Z0-9]/g, '').slice(-12)}`;
}

const mockProvider = {
  name: 'mock',
  simulated: true,

  async createOrder({ amount, currency, receipt }) {
    await simulateLatency();
    return { providerOrderId: `order_mock_${randomUUID()}` };
  },

  async fetchOrderStatus(providerOrderId) {
    await simulateLatency();
    const outcome = (process.env.MOCK_PAYMENT_OUTCOME || 'success').toLowerCase();
    if (providerOrderId.includes('_fail') || outcome === 'failed') {
      return {
        status: 'FAILED',
        providerPaymentId: mockPaymentId(providerOrderId),
        failureReason: 'Simulated payment failure',
      };
    }
    if (outcome === 'pending') {
      return { status: 'PENDING' };
    }
    return {
      status: 'SUCCESS',
      providerPaymentId: mockPaymentId(providerOrderId),
    };
  },

  async refund(providerPaymentId) {
    await simulateLatency();
    return { refundId: `rfnd_mock_${randomUUID()}` };
  },

  verifyWebhookSignature(rawBody, signature) {
    const secret = process.env.PAYMENT_WEBHOOK_SECRET;
    if (!secret || !signature) return false;
    const expected = crypto
      .createHmac('sha256', secret)
      .update(rawBody)
      .digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(String(signature), 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  },

  extractWebhookEvent(rawBody) {
    let body;
    try {
      body = JSON.parse(rawBody.toString('utf8'));
    } catch {
      return null;
    }
    const eventType = body.eventType === 'payment.failed'
      ? 'payment.failed'
      : body.eventType === 'payment.success'
        ? 'payment.success'
        : null;
    if (!eventType || !body.providerOrderId) return null;

    return {
      eventId: body.eventId || `${body.providerOrderId}:${eventType}:${Date.now()}`,
      eventType,
      providerOrderId: body.providerOrderId,
      providerPaymentId: body.providerPaymentId || mockPaymentId(body.providerOrderId),
      amount: body.amount != null ? Number(body.amount) : null,
      currency: body.currency || null,
      failureReason: body.failureReason || null,
    };
  },
};

module.exports = mockProvider;
