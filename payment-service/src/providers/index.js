// Payment provider abstraction. Implementations must never mark a
// payment successful without provider-side evidence.
//
// Interface:
//   name                                    -> 'razorpay' | 'mock'
//   createOrder({ amount, currency, receipt }) -> { providerOrderId }
//   fetchPayment(providerPaymentId)         -> { status: 'SUCCESS'|'FAILED'|'PENDING', raw }
//   refund(providerPaymentId, amount)       -> { refundId }
//   verifyWebhookSignature(rawBody, signature) -> boolean
//   extractWebhookEvent(rawBody)            -> { eventId, eventType, providerOrderId, providerPaymentId, failureReason? }

const razorpayProvider = require('./razorpay.provider');
const mockProvider = require('./mock.provider');

function getProvider() {
  const useRazorpay = !!(process.env.RAZORPAY_KEY_ID
    && process.env.RAZORPAY_KEY_SECRET
    && process.env.RAZORPAY_WEBHOOK_SECRET);

  const provider = useRazorpay ? razorpayProvider : mockProvider;

  if (!useRazorpay) {
    console.warn(
      '[payment-service] Razorpay credentials not configured — ' +
      'using SIMULATED mock provider. No real money moves.'
    );
  }

  return provider;
}

module.exports = { getProvider };
