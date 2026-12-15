// Shared HTTP error type, same convention as user-service.
class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
    this.expose = true;
    this.name = 'HttpError';
  }
}

module.exports = HttpError;
