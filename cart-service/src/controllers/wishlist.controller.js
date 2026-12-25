const prisma = require('../config/prisma');
const productClient = require('../services/product.client');
const HttpError = require('../errors/HttpError');

const MAX_WISHLIST_ITEMS = 25;

function parseProductId(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) {
    throw new HttpError(400, 'productId must be a positive integer');
  }
  return n;
}

// Shape a wishlist row + hydrated product into the API DTO.
function toItem(row, product) {
  return { productId: row.productId, product: product ?? null };
}

// GET /api/wishlist — the caller's wishlist with live product data.
// Missing/deleted products come back as product: null so the UI can
// show them as unavailable instead of silently dropping rows.
async function getWishlist(req, res, next) {
  try {
    const rows = await prisma.wishlistItem.findMany({
      where: { userEmail: req.user.email },
      orderBy: { createdAt: 'asc' },
    });

    const items = await Promise.all(
      rows.map(async (row) => {
        let product = null;
        try {
          product = await productClient.getProduct(row.productId);
        } catch {
          product = null; // product-service hiccup — don't fail the whole list
        }
        return toItem(row, product);
      }),
    );

    res.json({ items });
  } catch (err) {
    next(err);
  }
}

// POST /api/wishlist/items {productId} — idempotent add.
// 201 when newly added, 200 when it was already wishlisted.
async function addItem(req, res, next) {
  try {
    const productId = parseProductId(req.body?.productId);

    const product = await productClient.getProduct(productId);
    if (!product) {
      throw new HttpError(404, 'Product not found');
    }

    const existing = await prisma.wishlistItem.findUnique({
      where: {
        userEmail_productId: { userEmail: req.user.email, productId },
      },
    });
    if (existing) {
      return res.status(200).json(toItem(existing, product));
    }

    // Cap the wishlist per account — re-adding an existing item is
    // always allowed (handled above), only new entries count.
    const count = await prisma.wishlistItem.count({
      where: { userEmail: req.user.email },
    });
    if (count >= MAX_WISHLIST_ITEMS) {
      throw new HttpError(409, `Wishlist is full (max ${MAX_WISHLIST_ITEMS} items)`);
    }

    const row = await prisma.wishlistItem.create({
      data: { userEmail: req.user.email, productId },
    });
    res.status(201).json(toItem(row, product));
  } catch (err) {
    next(err);
  }
}

// DELETE /api/wishlist/items/:productId — idempotent remove.
async function removeItem(req, res, next) {
  try {
    const productId = parseProductId(req.params.productId);
    await prisma.wishlistItem.deleteMany({
      where: { userEmail: req.user.email, productId },
    });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}

// DELETE /api/wishlist — clear the whole wishlist (idempotent).
async function clearWishlist(req, res, next) {
  try {
    await prisma.wishlistItem.deleteMany({ where: { userEmail: req.user.email } });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}

module.exports = { getWishlist, addItem, removeItem, clearWishlist, parseProductId };
