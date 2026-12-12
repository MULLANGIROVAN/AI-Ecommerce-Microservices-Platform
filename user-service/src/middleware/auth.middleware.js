const jwt = require('jsonwebtoken');

// Verifies the JWT issued by auth-service (HS256, same secret).
// On success, attaches req.user = { email, role } taken from verified claims.
// The request body is never trusted for identity.
function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      status: 401,
      error: 'Unauthorized',
      message: 'Missing or invalid Authorization header',
    });
  }

  const token = authHeader.substring(7);

  try {
    // auth-service's jjwt picks the HMAC algorithm from the key size
    // (our 56-byte secret produces HS384), so accept all HS* variants.
    const decoded = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ['HS256', 'HS384', 'HS512'],
    });

    req.user = {
      email: decoded.sub,
      role: decoded.role,
    };

    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({
        status: 401,
        error: 'Unauthorized',
        message: 'Token expired',
      });
    }

    return res.status(401).json({
      status: 401,
      error: 'Unauthorized',
      message: 'Invalid token',
    });
  }
}

module.exports = authMiddleware;
