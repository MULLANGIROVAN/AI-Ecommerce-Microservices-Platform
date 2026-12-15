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

module.exports = { getOrder };
