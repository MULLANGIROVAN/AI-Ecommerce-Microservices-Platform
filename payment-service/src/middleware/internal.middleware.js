const crypto = require('crypto');

// Service-to-service auth — same X-Internal-Token pattern as the other
// services. Fails closed when INTERNAL_SERVICE_TOKEN is unset.
function internalAuth(req, res, next) {
  const expected = process.env.INTERNAL_SERVICE_TOKEN;
  const provided = req.headers['x-internal-token'];

  if (!expected || typeof provided !== 'string') {
    return res.status(401).json({
      status: 401,
      error: 'Unauthorized',
      message: 'Invalid internal token',
    });
  }

  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({
      status: 401,
      error: 'Unauthorized',
      message: 'Invalid internal token',
    });
  }
  next();
}

module.exports = internalAuth;
