const paymentService = require('../services/payment.service');

const paymentController = {
  async initiate(req, res, next) {
    try {
      const payment = await paymentService.initiatePayment({
        userEmail: req.user.email,
        role: req.user.role,
        authToken: req.headers.authorization.substring(7),
        orderId: req.body?.orderId,
        paymentMethod: req.body?.paymentMethod,
        idempotencyKey: req.headers['idempotency-key'] || req.body?.idempotencyKey,
      });
      res.status(201).json(payment);
    } catch (err) {
      next(err);
    }
  },

  async getById(req, res, next) {
    try {
      const payment = await paymentService.getPayment(req.params.id, req.user);
      res.status(200).json(payment);
    } catch (err) {
      next(err);
    }
  },

  async getMyPayments(req, res, next) {
    try {
      const payments = await paymentService.getMyPayments(req.user.email, {
        page: req.query.page,
        size: req.query.size,
      });
      res.status(200).json(payments);
    } catch (err) {
      next(err);
    }
  },

  async verify(req, res, next) {
    try {
      const payment = await paymentService.verifyPayment(req.params.id, req.user);
      res.status(200).json(payment);
    } catch (err) {
      next(err);
    }
  },

  async refund(req, res, next) {
    try {
      const payment = await paymentService.requestRefund(req.params.id, req.user, {
        amount: req.body?.amount,
      });
      res.status(200).json(payment);
    } catch (err) {
      next(err);
    }
  },

  // Webhook: raw body + provider signature. No customer JWT — the
  // signature IS the authentication.
  async webhook(req, res, next) {
    try {
      const signature = req.headers['x-razorpay-signature']
        || req.headers['x-webhook-signature'];
      const result = await paymentService.handleWebhook(req.body, signature);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  },
};

module.exports = paymentController;
