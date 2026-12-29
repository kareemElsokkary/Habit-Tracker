import { HttpError } from '../lib/httpError.js';

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * CSRF defence in depth (alongside SameSite cookies): state-changing API
 * requests must declare a JSON content type. Browsers cannot send that
 * cross-site without a CORS preflight, which this API never approves.
 */
export function requireJsonForWrites(req, _res, next) {
  if (UNSAFE_METHODS.has(req.method)) {
    const type = req.headers['content-type'] ?? '';
    if (!type.toLowerCase().startsWith('application/json')) {
      return next(
        new HttpError(
          415,
          'UNSUPPORTED_MEDIA_TYPE',
          'Requests must use Content-Type: application/json.',
        ),
      );
    }
  }
  next();
}

export function notFoundHandler(_req, _res, next) {
  next(new HttpError(404, 'NOT_FOUND', 'Endpoint not found.'));
}

// Express identifies error handlers by their four-argument signature.
export function errorHandler(error, req, res, _next) {
  if (error.type === 'entity.parse.failed') {
    error = new HttpError(400, 'INVALID_JSON', 'Request body is not valid JSON.');
  } else if (error.type === 'entity.too.large') {
    error = new HttpError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large.');
  }
  if (!(error instanceof HttpError)) {
    // Log only method, path and stack: never request bodies (they may hold passwords or reflections).
    console.error(`Unhandled error on ${req.method} ${req.path}:`, error.stack ?? error);
    error = new HttpError(500, 'INTERNAL_ERROR', 'Something went wrong. Please try again.');
  }
  res.status(error.status).json({
    error: {
      code: error.code,
      message: error.message,
      ...(error.fields && { fields: error.fields }),
    },
  });
}
