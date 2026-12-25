const prisma = require('../config/prisma');
const orderClient = require('./order.client');
const { getProvider } = require('../providers');
const HttpError = require('../errors/HttpError');

// Order statuses in which a payment may be initiated or retried.
const PAYABLE_ORDER_STATUSES = new Set([
  'PENDING',
  'PAYMENT_PENDING',
  'PAYMENT_FAILED',
]);

// Payment statuses that still hold a live provider attempt.
const ACTIVE_PAYMENT_STATUSES = new Set(['INITIATED', 'PENDING']);

// An INITIATED row older than this never reached the provider (crash
// between DB insert and provider call) — expire it so the order can be
// paid again. PENDING rows have a providerOrderId and stay until
// verify/webhook resolves them.
const STALE_INITIATED_MS = 10 * 60 * 1000;

// Statuses verify/webhook may transition FROM. FAILED is included so a
// locally-failed payment can be reconciled to SUCCESS when the provider
// later reports captured funds (async methods like UPI). SUCCESS,
// REFUNDED and REFUND_PENDING are terminal/in-flight and never regress.
const VERIFIABLE_STATUSES = new Set(['INITIATED', 'PENDING', 'FAILED']);

function toResponse(payment, { simulated = false } = {}) {
  return {
    id: payment.id,
    orderId: payment.orderId,
    userEmail: payment.userEmail,
    amount: Number(payment.amount),
    currency: payment.currency,
    paymentMethod: payment.paymentMethod,
    provider: payment.provider,
    providerOrderId: payment.providerOrderId,
    providerPaymentId: payment.providerPaymentId,
    status: payment.status,
    failureReason: payment.failureReason,
    refundAmount: payment.refundAmount != null ? Number(payment.refundAmount) : null,
    refundedAmount: payment.refundedAmount != null ? Number(payment.refundedAmount) : null,
    createdAt: payment.createdAt,
    updatedAt: payment.updatedAt,
    simulated,
  };
}

function isAdmin(requester) {
  return requester.role === 'ADMIN';
}

function assertOwnerOrAdmin(payment, requester) {
  if (payment.userEmail !== requester.email && !isAdmin(requester)) {
    throw new HttpError(403, 'You do not have access to this payment');
  }
}

async function findPaymentOrThrow(id) {
  const payment = await prisma.payment.findUnique({ where: { id } });
  if (!payment) throw new HttpError(404, 'Payment not found');
  return payment;
}

const paymentService = {
  // POST /api/payments/initiate
  // Amount and ownership are verified against Order Service — the client
  // only supplies orderId (+ optional Idempotency-Key and paymentMethod).
  // paymentMethod is stored for reporting/audit. Two cases:
  //   COD — no provider interaction at all: the payment stays PENDING
  //         (cash is collected on delivery) while the order is confirmed
  //         via the same callback verify/webhook use. The customer can
  //         later switch to online payment ("pay now"), which supersedes
  //         the pending COD row.
  //   anything else (UPI/card/...) — the actual method is chosen at the
  //         provider's checkout; paymentMethod stays informational.
  async initiatePayment({ userEmail, role, authToken, orderId, paymentMethod, idempotencyKey }) {
    if (!orderId) {
      throw new HttpError(400, 'orderId is required');
    }

    const provider = getProvider();
    const requester = { email: userEmail, role };
    const isCod = String(paymentMethod || '').trim().toUpperCase() === 'COD';

    // Idempotent replay: same key returns the existing payment.
    if (idempotencyKey) {
      const existing = await prisma.payment.findUnique({
        where: { idempotencyKey },
      });
      if (existing) {
        assertOwnerOrAdmin(existing, requester);
        return toResponse(existing, { simulated: provider.simulated });
      }
    }

    // Fetch the order through order-service with the caller's JWT.
    const order = await orderClient.getOrder(orderId, authToken);

    if (order.userEmail !== userEmail) {
      throw new HttpError(403, 'This order does not belong to you');
    }
    // COD orders confirm at initiation while their cash payment stays
    // PENDING. Follow-up cases:
    //  - re-initiating COD returns that pending payment (idempotent)
    //  - an ONLINE payment may replace it ("pay now"): CONFIRMED is
    //    otherwise not a payable status, so it is allowed only when a
    //    pending COD payment exists to supersede.
    const codPending = await prisma.payment.findFirst({
      where: { orderId, provider: 'cod', status: 'PENDING' },
    });
    if (isCod && order.status === 'CONFIRMED' && codPending) {
      return toResponse(codPending, { simulated: provider.simulated });
    }
    const codPayable = !isCod && order.status === 'CONFIRMED' && codPending != null;
    if (!PAYABLE_ORDER_STATUSES.has(order.status) && !codPayable) {
      throw new HttpError(409, `Order cannot be paid in status: ${order.status}`);
    }

    const amount = Number(order.totalAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new HttpError(502, 'Order has an invalid total amount');
    }

    const currency = process.env.DEFAULT_CURRENCY || 'INR';

    // Serialize initiation per orderId with a Postgres advisory lock —
    // the "one active payment" check and the INSERT must be atomic, or
    // two concurrent requests could both create provider orders (double
    // charge). Same pattern as order-service idempotency keys.
    const outcome = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${orderId}, 0))`;

      const active = await tx.payment.findFirst({
        where: { orderId, status: { in: [...ACTIVE_PAYMENT_STATUSES] } },
      });
      if (active) {
        const isStaleInitiated = active.status === 'INITIATED'
          && (Date.now() - new Date(active.createdAt).getTime()) > STALE_INITIATED_MS;
        // A pending COD payment can be superseded by an online payment
        // ("pay now") — expire it and fall through to create a new one.
        const supersedeCod = !isCod && active.provider === 'cod' && active.status === 'PENDING';
        if (!isStaleInitiated && !supersedeCod) return { existing: active };
        // Expire the old attempt, then fall through to create a new one.
        await tx.payment.update({
          where: { id: active.id },
          data: {
            status: 'FAILED',
            failureReason: supersedeCod
              ? 'Superseded by online payment'
              : 'Payment initiation timed out',
          },
        });
      }

      const succeeded = await tx.payment.findFirst({
        where: { orderId, status: 'SUCCESS' },
      });
      if (succeeded) {
        throw new HttpError(409, 'Order already has a successful payment');
      }

      try {
        const created = await tx.payment.create({
          data: {
            orderId,
            userEmail,
            amount,
            currency,
            paymentMethod: paymentMethod || null,
            provider: isCod ? 'cod' : provider.name,
            status: isCod ? 'PENDING' : 'INITIATED',
            idempotencyKey: idempotencyKey || null,
          },
        });
        return { created };
      } catch (err) {
        // Concurrent insert on idempotencyKey — return the winner's row.
        if (idempotencyKey && err.code === 'P2002') {
          const existing = await tx.payment.findUnique({
            where: { idempotencyKey },
          });
          if (existing) return { existing };
        }
        throw err;
      }
    });

    if (outcome.existing) {
      return toResponse(outcome.existing, { simulated: provider.simulated });
    }
    let payment = outcome.created;

    // COD: skip the provider entirely — payment stays PENDING because
    // cash is collected on delivery. Confirm the order through the same
    // callback used by verify/webhook so the order state machine stays
    // identical; the payment row remains payable-online until then.
    if (isCod) {
      try {
        await orderClient.postPaymentStatus(payment.orderId, 'SUCCESS');
      } catch (err) {
        console.error(
          `order payment-status callback failed for order ${payment.orderId}: ${err.message}`);
      }
      return toResponse(payment, { simulated: provider.simulated });
    }

    // Ask the provider for a payable order. On failure mark the payment
    // FAILED so it doesn't linger as a phantom INITIATED record.
    try {
      const { providerOrderId } = await provider.createOrder({
        amount,
        currency,
        receipt: payment.id,
      });
      payment = await prisma.payment.update({
        where: { id: payment.id },
        data: { providerOrderId, status: 'PENDING' },
      });
    } catch (err) {
      await prisma.payment.update({
        where: { id: payment.id },
        data: { status: 'FAILED', failureReason: 'Provider order creation failed' },
      });
      throw new HttpError(502, 'Payment provider unavailable');
    }

    return toResponse(payment, { simulated: provider.simulated });
  },

  async getPayment(id, requester) {
    const payment = await findPaymentOrThrow(id);
    assertOwnerOrAdmin(payment, requester);
    return toResponse(payment, { simulated: getProvider().simulated });
  },

  async getMyPayments(userEmail, { page = 0, size = 20 } = {}) {
    const take = Math.min(Math.max(parseInt(size, 10) || 20, 1), 100);
    const skip = Math.max(parseInt(page, 10) || 0, 0) * take;

    const [rows, total] = await Promise.all([
      prisma.payment.findMany({
        where: { userEmail },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      prisma.payment.count({ where: { userEmail } }),
    ]);

    const simulated = getProvider().simulated;
    return {
      content: rows.map((p) => toResponse(p, { simulated })),
      totalElements: total,
      totalPages: Math.ceil(total / take),
      number: skip / take,
      size: take,
    };
  },

  // POST /api/payments/:id/verify — asks the PROVIDER for ground truth.
  // Client-submitted "I paid" is never trusted.
  async verifyPayment(id, requester) {
    let payment = await findPaymentOrThrow(id);
    assertOwnerOrAdmin(payment, requester);

    if (!payment.providerOrderId) {
      throw new HttpError(409, 'Payment has no provider order to verify');
    }
    if (!VERIFIABLE_STATUSES.has(payment.status)) {
      // SUCCESS / REFUNDED / REFUND_PENDING — terminal or refund in
      // flight; provider status must never overwrite these.
      return toResponse(payment, { simulated: getProvider().simulated });
    }

    const provider = getProvider();
    let result;
    try {
      result = await provider.fetchOrderStatus(payment.providerOrderId);
    } catch (err) {
      // Unknown outcome: leave status unchanged, surface as 502 so the
      // client can retry later. Never guess SUCCESS.
      throw new HttpError(502, 'Could not reach payment provider');
    }

    const updates = {};
    let orderOutcome = null;
    if (result.status === 'SUCCESS') {
      updates.status = 'SUCCESS';
      updates.providerPaymentId = result.providerPaymentId || payment.providerPaymentId;
      updates.failureReason = null;
      orderOutcome = 'SUCCESS';
    } else if (result.status === 'FAILED') {
      updates.status = 'FAILED';
      updates.providerPaymentId = result.providerPaymentId || payment.providerPaymentId;
      updates.failureReason = result.failureReason || 'Payment failed';
      orderOutcome = 'FAILED';
    }
    // PENDING/unknown -> no status change.

    if (Object.keys(updates).length > 0) {
      payment = await prisma.payment.update({
        where: { id: payment.id },
        data: updates,
      });

      // Propagate the outcome to order-service so the order can leave
      // PAYMENT_PENDING. Non-fatal here: the payment row is the source of
      // truth, and the provider webhook retries the same callback.
      if (orderOutcome) {
        try {
          await orderClient.postPaymentStatus(payment.orderId, orderOutcome);
        } catch (err) {
          console.error(
            `order payment-status callback failed for order ${payment.orderId}: ${err.message}`);
        }
      }
    }

    return toResponse(payment, { simulated: provider.simulated });
  },

  // Internal lookup for order-service: the latest SUCCESS payment for an
  // order, or null. Used to tell paid orders apart from COD/unpaid ones
  // before allowing or denying a cancellation.
  async getSuccessfulPaymentByOrder(orderId) {
    const payment = await prisma.payment.findFirst({
      where: { orderId, status: 'SUCCESS' },
      orderBy: { createdAt: 'desc' },
    });
    return payment ? toResponse(payment, { simulated: getProvider().simulated }) : null;
  },

  // Internal orchestration for order-service's admin-approved cancel:
  // fully refund the order's latest SUCCESS payment. refunded:false with
  // NO_SUCCESS_PAYMENT means the order was never paid online (COD or
  // unpaid) — callers may proceed with cancellation without a refund.
  // Provider failures propagate as 502 so the order stays untouched and
  // the admin can retry.
  async refundByOrder(orderId) {
    const payment = await prisma.payment.findFirst({
      where: { orderId, status: 'SUCCESS' },
      orderBy: { createdAt: 'desc' },
    });
    if (!payment) {
      return { refunded: false, reason: 'NO_SUCCESS_PAYMENT' };
    }
    // Internal caller acts as admin — assertOwnerOrAdmin passes on role.
    const refunded = await this.requestRefund(payment.id, {
      email: payment.userEmail,
      role: 'ADMIN',
    });
    return {
      refunded: refunded.status === 'REFUNDED',
      paymentId: refunded.id,
      paymentStatus: refunded.status,
      refundAmount: refunded.refundAmount ?? refunded.amount,
    };
  },

  // POST /api/payments/:id/refund — owner or admin, only after SUCCESS.
  async requestRefund(id, requester, { amount } = {}) {
    let payment = await findPaymentOrThrow(id);
    assertOwnerOrAdmin(payment, requester);

    if (payment.status !== 'SUCCESS') {
      throw new HttpError(409, `Cannot refund payment in status: ${payment.status}`);
    }
    if (!payment.providerPaymentId) {
      throw new HttpError(409, 'Payment has no provider payment id to refund');
    }

    // Cumulative refunds: only the un-refunded remainder may be claimed.
    const alreadyRefunded = Number(payment.refundedAmount || 0);
    const remaining = Number(payment.amount) - alreadyRefunded;
    const refundAmount = amount != null ? Number(amount) : remaining;
    if (!Number.isFinite(refundAmount) || refundAmount <= 0
        || refundAmount > remaining + 0.001) {
      throw new HttpError(400, 'Invalid refund amount');
    }

    const provider = getProvider();

    // Mark REFUND_PENDING first so a concurrent duplicate refund is rejected.
    const claimed = await prisma.payment.updateMany({
      where: { id: payment.id, status: 'SUCCESS' },
      data: { status: 'REFUND_PENDING', refundAmount },
    });
    if (claimed.count === 0) {
      throw new HttpError(409, 'Refund already in progress');
    }

    try {
      await provider.refund(payment.providerPaymentId, refundAmount);
    } catch (err) {
      // Provider refund failed — revert so the user can retry.
      await prisma.payment.update({
        where: { id: payment.id },
        data: { status: 'SUCCESS', refundAmount: null },
      });
      throw new HttpError(502, 'Refund provider unavailable');
    }

    const totalRefunded = alreadyRefunded + refundAmount;
    const fullyRefunded = totalRefunded >= Number(payment.amount) - 0.001;

    payment = await prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: fullyRefunded ? 'REFUNDED' : 'SUCCESS',
        refundedAmount: totalRefunded,
      },
    });

    return toResponse(payment, { simulated: provider.simulated });
  },

  // POST /api/payments/webhook — provider callback. Authenticated by
  // signature, NOT by customer JWT. Idempotent via webhook_events.
  async handleWebhook(rawBody, signature) {
    const provider = getProvider();

    if (!provider.verifyWebhookSignature(rawBody, signature)) {
      throw new HttpError(401, 'Invalid webhook signature');
    }

    const event = provider.extractWebhookEvent(rawBody);
    if (!event) {
      throw new HttpError(400, 'Unrecognized webhook payload');
    }

    // Dedup marker is written first so concurrent duplicates are caught,
    // BUT if processing fails we delete it — otherwise the provider's
    // retry would hit P2002 and the event would be lost forever.
    let eventRow;
    try {
      eventRow = await prisma.webhookEvent.create({
        data: {
          provider: provider.name,
          eventId: event.eventId,
          eventType: event.eventType,
          payload: JSON.parse(rawBody.toString('utf8')),
          processed: false,
        },
      });
    } catch (err) {
      if (err.code === 'P2002') {
        return { received: true, duplicate: true };
      }
      throw err;
    }

    try {
      const lookupKeys = [
        event.providerOrderId ? { providerOrderId: event.providerOrderId } : null,
        event.providerPaymentId ? { providerPaymentId: event.providerPaymentId } : null,
      ].filter(Boolean);

      const payment = lookupKeys.length > 0
        ? await prisma.payment.findFirst({ where: { OR: lookupKeys } })
        : null;

      if (payment) {
        const updates = {};
        // Never mark SUCCESS on mismatched amount/currency — the event is
        // recorded but the payment stays in its current state for review.
        const amountMatches = event.amount == null
          || Math.abs(Number(payment.amount) - Number(event.amount)) < 0.01;
        const currencyMatches = !event.currency
          || String(payment.currency).toUpperCase() === String(event.currency).toUpperCase();
        const moneyVerified = amountMatches && currencyMatches;

        if (event.eventType === 'payment.success' && moneyVerified
            && VERIFIABLE_STATUSES.has(payment.status)) {
          updates.status = 'SUCCESS';
          updates.providerPaymentId = event.providerPaymentId || payment.providerPaymentId;
          updates.failureReason = null;
        } else if (event.eventType === 'payment.failed'
            && !['SUCCESS', 'REFUNDED', 'REFUND_PENDING'].includes(payment.status)) {
          updates.status = 'FAILED';
          updates.providerPaymentId = event.providerPaymentId || payment.providerPaymentId;
          updates.failureReason = event.failureReason || 'Payment failed';
        }
        // Otherwise: stale/out-of-order event — record but don't regress.

        let current = payment;
        if (Object.keys(updates).length > 0) {
          current = await prisma.payment.update({ where: { id: payment.id }, data: updates });
        }

        // Propagate the outcome to order-service. Runs even when the
        // payment row didn't change (e.g. webhook retry after a prior
        // callback failure) so the order transition is eventually applied.
        // A 4xx from order-service is permanent (order cancelled/terminal)
        // — log and mark the event processed; a 5xx/network error throws
        // so the dedup marker is rolled back and the provider retries.
        let orderOutcome = null;
        if (event.eventType === 'payment.success' && moneyVerified
            && (VERIFIABLE_STATUSES.has(payment.status) || current.status === 'SUCCESS')) {
          orderOutcome = 'SUCCESS';
        } else if (event.eventType === 'payment.failed'
            && !['SUCCESS', 'REFUNDED', 'REFUND_PENDING'].includes(current.status)) {
          orderOutcome = 'FAILED';
        }

        if (orderOutcome) {
          try {
            await orderClient.postPaymentStatus(payment.orderId, orderOutcome);
          } catch (err) {
            if (err instanceof HttpError && err.statusCode < 500) {
              console.warn(
                `order payment-status rejected for order ${payment.orderId}: ${err.message}`);
            } else {
              throw err;
            }
          }
        }
      }

      await prisma.webhookEvent.update({
        where: { id: eventRow.id },
        data: { processed: true },
      });
    } catch (err) {
      // Roll back the dedup marker so the provider's retry reprocesses.
      await prisma.webhookEvent.delete({ where: { id: eventRow.id } }).catch(() => {});
      throw err;
    }

    return { received: true, duplicate: false };
  },
};

module.exports = paymentService;
