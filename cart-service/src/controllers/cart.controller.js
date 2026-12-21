const prisma = require('../config/prisma');
const productClient = require('../services/product.client');
const HttpError = require('../errors/HttpError');

const MAX_QUANTITY = 999;

// Quantity must be a positive integer within a sane bound. Returns the
// sanitized value or throws HttpError(400).
function parseQuantity(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > MAX_QUANTITY) {
    throw new HttpError(400, `quantity must be an integer between 1 and ${MAX_QUANTITY}`);
  }
  return n;
}

function parseProductId(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) {
    throw new HttpError(400, 'productId must be a positive integer');
  }
  return n;
}

// Shape a DB row + hydrated product into the API DTO.
function toItem(row, product) {
  return {
    productId: row.productId,
    quantity: row.quantity,
    product: product ?? null,
  };
}

// GET /api/cart — the caller's cart with live product data hydrated.
// Products that no longer exist come back as product: null so the UI
// can show them as unavailable instead of silently dropping rows.
async function getCart(req, res, next) {
  try {
    const rows = await prisma.cartItem.findMany({
      where: { userEmail: req.user.email },
      orderBy: { createdAt: 'asc' },
    });

    const items = await Promise.all(
      rows.map(async (row) => {
        let product = null;
        try {
          product = await productClient.getProduct(row.productId);
        } catch {
          product = null; // product-service hiccup — don't fail the whole cart
        }
        return toItem(row, product);
      }),
    );

    const count = items.reduce((s, i) => s + i.quantity, 0);
    const subtotal = items.reduce(
      (s, i) => s + (i.product ? Number(i.product.price) * i.quantity : 0), 0,
    );

    res.json({ items, count, subtotal });
  } catch (err) {
    next(err);
  }
}

// POST /api/cart/items {productId, quantity?} — add or increment.
// Returns 201 with the resulting line.
async function addItem(req, res, next) {
  try {
    const productId = parseProductId(req.body?.productId);
    const quantity = req.body?.quantity == null ? 1 : parseQuantity(req.body.quantity);

    const product = await productClient.getProduct(productId);
    if (!product) {
      throw new HttpError(404, 'Product not found');
    }

    const row = await prisma.cartItem.upsert({
      where: {
        userEmail_productId: { userEmail: req.user.email, productId },
      },
      update: { quantity: { increment: quantity } },
      create: { userEmail: req.user.email, productId, quantity },
    });

    // Cap runaway increments.
    const finalQty = Math.min(row.quantity, MAX_QUANTITY);
    if (finalQty !== row.quantity) {
      await prisma.cartItem.update({
        where: { id: row.id },
        data: { quantity: finalQty },
      });
    }

    res.status(201).json(toItem({ ...row, quantity: finalQty }, product));
  } catch (err) {
    next(err);
  }
}

// PUT /api/cart/items/:productId {quantity} — set absolute quantity.
// quantity <= 0 removes the line (idempotent with DELETE).
async function setQuantity(req, res, next) {
  try {
    const productId = parseProductId(req.params.productId);
    const raw = req.body?.quantity;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 0 || n > MAX_QUANTITY) {
      throw new HttpError(400, `quantity must be an integer between 0 and ${MAX_QUANTITY}`);
    }

    if (n === 0) {
      await prisma.cartItem.deleteMany({
        where: { userEmail: req.user.email, productId },
      });
      return res.status(204).end();
    }

    const product = await productClient.getProduct(productId);
    if (!product) {
      throw new HttpError(404, 'Product not found');
    }

    const row = await prisma.cartItem.upsert({
      where: {
        userEmail_productId: { userEmail: req.user.email, productId },
      },
      update: { quantity: n },
      create: { userEmail: req.user.email, productId, quantity: n },
    });

    res.json(toItem(row, product));
  } catch (err) {
    next(err);
  }
}

// DELETE /api/cart/items/:productId — idempotent remove.
async function removeItem(req, res, next) {
  try {
    const productId = parseProductId(req.params.productId);
    await prisma.cartItem.deleteMany({
      where: { userEmail: req.user.email, productId },
    });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}

// DELETE /api/cart — clear the whole cart (post-checkout).
async function clearCart(req, res, next) {
  try {
    await prisma.cartItem.deleteMany({ where: { userEmail: req.user.email } });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}

module.exports = { getCart, addItem, setQuantity, removeItem, clearCart, parseQuantity, parseProductId };
