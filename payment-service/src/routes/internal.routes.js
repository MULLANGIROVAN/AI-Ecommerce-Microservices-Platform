const express = require('express');
const internalAuth = require('../middleware/internal.middleware');
const paymentController = require('../controllers/payment.controller');

const router = express.Router();

// Service-to-service only — X-Internal-Token, never a customer JWT.
// Used by order-service to inspect/refund payments during the
// admin-approved cancellation flow.
router.use(internalAuth);
router.get('/by-order/:orderId', paymentController.paymentByOrder);
router.post('/refund-by-order/:orderId', paymentController.refundByOrder);

module.exports = router;
