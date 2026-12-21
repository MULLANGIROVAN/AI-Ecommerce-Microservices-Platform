const express = require('express');
const authMiddleware = require('../middleware/auth.middleware');
const cartController = require('../controllers/cart.controller');

const router = express.Router();

// Every cart route requires a valid customer JWT — carts are strictly
// per-account (keyed by the verified token subject).
router.use(authMiddleware);

router.get('/', cartController.getCart);
router.post('/items', cartController.addItem);
router.put('/items/:productId', cartController.setQuantity);
router.delete('/items/:productId', cartController.removeItem);
router.delete('/', cartController.clearCart);

module.exports = router;
