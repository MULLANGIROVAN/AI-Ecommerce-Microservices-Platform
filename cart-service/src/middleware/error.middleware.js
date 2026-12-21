const HttpError = require('../errors/HttpError');

// Normalizes thrown errors into the platform's {status,error,message}
// shape. Must be registered AFTER all routes.
// eslint-disable-next-line no-unused-vars
function errorMiddleware(err, req, res, next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({
      status: err.status,
      error: err.status === 404 ? 'Not Found' : 'Error',
      message: err.message,
    });
  }

  // Prisma known errors -> 4xx where appropriate
  if (err && err.code === 'P2025') {
    return res.status(404).json({ status: 404, error: 'Not Found', message: 'Cart item not found' });
  }

  console.error('Unhandled error:', err);
  return res.status(500).json({
    status: 500,
    error: 'Internal Server Error',
    message: 'Something went wrong',
  });
}

module.exports = errorMiddleware;
