const express = require('express');
const authMiddleware = require('../middleware/auth.middleware');
const rateLimit = require('../middleware/rateLimit.middleware');
const paymentController = require('../controllers/payment.controller');

const router = express.Router();

// All payment routes require a valid JWT from auth-service.
router.use(authMiddleware);

// Money-moving endpoints get a per-IP fixed-window limit (30/min).
const moneyLimiter = rateLimit({ windowMs: 60_000, max: 30 });

router.post('/initiate', moneyLimiter, paymentController.initiate);
router.get('/my-payments', paymentController.getMyPayments);
router.get('/:id', paymentController.getById);
router.post('/:id/verify', moneyLimiter, paymentController.verify);
router.post('/:id/refund', moneyLimiter, paymentController.refund);

module.exports = router;
