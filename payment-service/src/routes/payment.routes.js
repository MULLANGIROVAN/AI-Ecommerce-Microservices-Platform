const express = require('express');
const authMiddleware = require('../middleware/auth.middleware');
const paymentController = require('../controllers/payment.controller');

const router = express.Router();

// All payment routes require a valid JWT from auth-service.
router.use(authMiddleware);

router.post('/initiate', paymentController.initiate);
router.get('/my-payments', paymentController.getMyPayments);
router.get('/:id', paymentController.getById);
router.post('/:id/verify', paymentController.verify);
router.post('/:id/refund', paymentController.refund);

module.exports = router;
