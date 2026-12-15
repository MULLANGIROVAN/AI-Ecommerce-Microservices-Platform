// Centralized error handler — must be registered LAST in app.js.
// Converts thrown errors into consistent JSON responses.
// eslint-disable-next-line no-unused-vars
function errorMiddleware(err, req, res, next) {
  console.error(err);

  const status = err.statusCode || 500;
  const message = err.expose ? err.message : 'Internal server error';

  res.status(status).json({
    status,
    error: err.name || 'Error',
    message,
  });
}

module.exports = errorMiddleware;
