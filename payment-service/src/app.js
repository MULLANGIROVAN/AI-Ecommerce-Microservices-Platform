require('dotenv').config();
const express = require('express');
const paymentRoutes = require('./routes/payment.routes');
const internalPaymentRoutes = require('./routes/internal.routes');
const paymentController = require('./controllers/payment.controller');
const errorMiddleware = require('./middleware/error.middleware');

const app = express();

// Webhook MUST be registered before express.json() — signature
// verification needs the exact raw bytes the provider sent.
app.post(
  '/api/payments/webhook',
  express.raw({ type: '*/*', limit: '256kb' }),
  paymentController.webhook
);

app.use(express.json());

app.get('/health', (req, res) => {
  res.status(200).json({ status: 'UP', service: 'payment-service' });
});

app.use('/api/payments', paymentRoutes);
app.use('/internal/payments', internalPaymentRoutes);

app.use((req, res) => {
  res.status(404).json({
    status: 404,
    error: 'Not Found',
    message: `No endpoint for ${req.method} ${req.path}`,
  });
});

// Must be last — catches errors forwarded via next(err)
app.use(errorMiddleware);

module.exports = app;
