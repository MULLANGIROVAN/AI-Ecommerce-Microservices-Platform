const crypto = require('crypto');

// Razorpay adapter — plain REST, no SDK dependency.
// Docs: https://razorpay.com/docs/api/orders/ , /webhooks
//
// createOrder  -> POST /v1/orders            (amount in paise)
// orderStatus -> GET  /v1/orders/{id}        (paid => capture evidence)
// refund      -> POST /v1/payments/{id}/refund
// webhook sig -> HMAC_SHA256(rawBody, secret) hex == x-razorpay-signature

const API_BASE = 'https://api.razorpay.com/v1';
const TIMEOUT_MS = 8000;

function authHeader() {
  const creds = Buffer.from(
    `${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`
  ).toString('base64');
  return `Basic ${creds}`;
}

async function apiCall(method, path, body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        Authorization: authHeader(),
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const text = await res.text();
    let json;
    try { json = JSON.parse(text); } catch { json = { raw: text }; }
    if (!res.ok) {
      const err = new Error(`Razorpay ${method} ${path} -> ${res.status}`);
      err.providerBody = json;
      err.statusCode = 502;
      throw err;
    }
    return json;
  } finally {
    clearTimeout(timer);
  }
}

const razorpayProvider = {
  name: 'razorpay',

  async createOrder({ amount, currency, receipt }) {
    // Razorpay expects the smallest currency unit (paise for INR).
    const paise = Math.round(Number(amount) * 100);
    const order = await apiCall('POST', '/orders', {
      amount: paise,
      currency,
      receipt,
    });
    return { providerOrderId: order.id };
  },

  async fetchOrderStatus(providerOrderId) {
    const order = await apiCall('GET', `/orders/${providerOrderId}`);
    // order.status: created | attempted | paid
    if (order.status === 'paid') {
      // Find the captured payment id for this order.
      const payments = await apiCall(
        'GET',
        `/orders/${providerOrderId}/payments`
      );
      const captured = (payments.items || []).find(
        (p) => p.status === 'captured'
      );
      return {
        status: 'SUCCESS',
        providerPaymentId: captured ? captured.id : null,
      };
    }
    if (order.status === 'attempted') {
      return { status: 'PENDING' };
    }
    return { status: 'PENDING' };
  },

  async refund(providerPaymentId, amount) {
    const body = amount != null
      ? { amount: Math.round(Number(amount) * 100) }
      : {};
    const refund = await apiCall(
      'POST',
      `/payments/${providerPaymentId}/refund`,
      body
    );
    return { refundId: refund.id };
  },

  verifyWebhookSignature(rawBody, signature) {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!secret || !signature) return false;
    const expected = crypto
      .createHmac('sha256', secret)
      .update(rawBody)
      .digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(String(signature), 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  },

  // Razorpay webhook payload:
  // { event: 'payment.captured'|'payment.failed'|..., payload: { payment: { entity: {...} } } }
  extractWebhookEvent(rawBody) {
    let body;
    try {
      body = JSON.parse(rawBody.toString('utf8'));
    } catch {
      return null;
    }
    const entity = body?.payload?.payment?.entity;
    if (!entity) return null;

    const eventType = body.event === 'payment.captured'
      ? 'payment.success'
      : body.event === 'payment.failed'
        ? 'payment.failed'
        : null;
    if (!eventType) return null;

    return {
      eventId: body.id || `${entity.id}:${body.event}:${entity.created_at || ''}`,
      eventType,
      providerOrderId: entity.order_id || null,
      providerPaymentId: entity.id || null,
      // Razorpay amounts are in the smallest currency unit (paise).
      amount: entity.amount != null ? entity.amount / 100 : null,
      currency: entity.currency || null,
      failureReason: entity.error_description || entity.error_reason || null,
    };
  },
};

module.exports = razorpayProvider;
