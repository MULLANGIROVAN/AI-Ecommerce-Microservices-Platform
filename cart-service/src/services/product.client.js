const HttpError = require('../errors/HttpError');

// Reads product data from product-service (PRODUCT_SERVICE_URL). Public
// GET endpoints need no auth. Used to (a) verify a product exists before
// it enters a cart and (b) hydrate cart lines with live price/stock —
// the cart never stores prices itself.

const TIMEOUT_MS = 5000;

function baseUrl() {
  return process.env.PRODUCT_SERVICE_URL || 'http://localhost:8082';
}

async function getProduct(productId) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let res;
  try {
    res = await fetch(`${baseUrl()}/api/products/${productId}`, {
      signal: controller.signal,
    });
  } catch (err) {
    throw new HttpError(502, 'Product service unreachable');
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 404) return null;
  if (!res.ok) {
    throw new HttpError(502, `Product service error: ${res.status}`);
  }
  return res.json();
}

module.exports = { getProduct };
