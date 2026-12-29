export class HttpError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export const validationError = (fields, message = 'Please correct the highlighted fields.') =>
  new HttpError(400, 'VALIDATION_ERROR', message, fields);

// Used for both "does not exist" and "belongs to someone else" so that
// responses never reveal whether another user's resource exists.
export const notFound = (what = 'Resource') =>
  new HttpError(404, 'NOT_FOUND', `${what} not found.`);

export const unauthenticated = () =>
  new HttpError(401, 'UNAUTHENTICATED', 'Please sign in to continue.');
