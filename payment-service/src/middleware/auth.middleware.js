const jwt = require('jsonwebtoken');

// Verifies the JWT issued by auth-service (same secret, HS* variants).
// On success, attaches req.user = { email, role } from verified claims.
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
