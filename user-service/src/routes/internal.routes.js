const express = require('express');
const internalAuth = require('../middleware/internal.middleware');
const userService = require('../services/user.service');

const router = express.Router();

// Internal service-to-service routes — NOT exposed through the gateway
// (gateway only routes /api/users/** which requires a user JWT).
router.use(internalAuth);

// Minimal profile lookup by email for other services (e.g. order-service
// needs the customer's display name for notification emails). Returns
// only non-sensitive fields — never private profile data.
router.get('/by-email', async (req, res, next) => {
  try {
    const email = String(req.query.email || '').trim().toLowerCase();
    if (!email) {
      return res.status(400).json({
        status: 400,
        error: 'Bad Request',
        message: 'email query parameter is required',
      });
    }
    const profile = await userService.getMyProfile(email);
    res.json({
      email: profile.email,
      fullName: profile.fullName || null,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
