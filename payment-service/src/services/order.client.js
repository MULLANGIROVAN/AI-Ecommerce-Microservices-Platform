const HttpError = require('../errors/HttpError');

// Calls order-service directly (ORDER_SERVICE_URL) forwarding the
// customer's JWT — order-service enforces owner-or-admin on GET /{id}.
// The amount we charge ALWAYS comes from this response, never the client.

const TIMEOUT_MS = 5000;

async function getOrder(orderId, authToken) {
  const baseUrl = process.env.ORDER_SERVICE_URL || 'http://localhost:8084';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let res;
  try {
    res = await fetch(`${baseUrl}/api/orders/${orderId}`, {
      headers: { Authorization: `Bearer ${authToken}` },
      signal: controller.signal,
    });
  } catch (err) {
    throw new HttpError(502, 'Order service unreachable');
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 404) {
    throw new HttpError(404, 'Order not found');
  }
  if (res.status === 403) {
    throw new HttpError(403, 'You do not have access to this order');
  }
  if (!res.ok) {
    throw new HttpError(502, `Order service error: ${res.status}`);
  }

  return res.json();
}

// Service-to-service payment outcome callback. order-service exposes
// POST /api/orders/{id}/payment-status guarded by X-Internal-Token —
// this call carries NO customer JWT by design.
async function postPaymentStatus(orderId, outcome) {
  const baseUrl = process.env.ORDER_SERVICE_URL || 'http://localhost:8084';
  const internalToken = process.env.INTERNAL_SERVICE_TOKEN;
  if (!internalToken) {
    throw new HttpError(500, 'INTERNAL_SERVICE_TOKEN is not configured');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let res;
  try {
    res = await fetch(`${baseUrl}/api/orders/${orderId}/payment-status`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Token': internalToken,
      },
      body: JSON.stringify({ outcome }),
      signal: controller.signal,
    });
  } catch (err) {
    throw new HttpError(502, 'Order service unreachable');
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new HttpError(res.status >= 500 ? 502 : res.status,
      `Order service payment-status failed: ${res.status} ${body.slice(0, 200)}`);
  }

  return res.json();
}

module.exports = { getOrder, postPaymentStatus };
