const express = require('express');
const authMiddleware = require('../middleware/auth.middleware');
const wishlistController = require('../controllers/wishlist.controller');

const router = express.Router();

// Wishlist routes require a valid customer JWT — same per-account
// identity model as the cart (keyed by the verified token subject).
router.use(authMiddleware);

router.get('/', wishlistController.getWishlist);
router.post('/items', wishlistController.addItem);
router.delete('/items/:productId', wishlistController.removeItem);
router.delete('/', wishlistController.clearWishlist);

module.exports = router;
