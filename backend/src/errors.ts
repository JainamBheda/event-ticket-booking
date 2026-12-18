/**
 * Application error hierarchy.
 *
 * Services throw these errors to describe *what* went wrong; the HTTP error
 * handler maps them to status codes and a consistent JSON body:
 *   { "error": { "code": "EVENT_CODE_TAKEN", "message": "...", "details": [...] } }
 */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

/** 400 - the request is malformed or fails validation. */
export class ValidationError extends AppError {
  constructor(message: string, details?: unknown, code = 'VALIDATION_ERROR') {
    super(400, code, message, details);
  }
}

/** 401 - the caller is not authenticated (missing, invalid or expired token). */
export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication is required', code = 'UNAUTHORIZED') {
    super(401, code, message);
  }
}

/** 402 - the action needs more money than the caller's wallet holds. */
export class PaymentRequiredError extends AppError {
  constructor(message: string, code = 'INSUFFICIENT_FUNDS') {
    super(402, code, message);
  }
}

/** 403 - the caller is authenticated but not allowed to perform the action. */
export class ForbiddenError extends AppError {
  constructor(message = 'You are not allowed to perform this action', code = 'FORBIDDEN') {
    super(403, code, message);
  }
}

/** 404 - the requested resource does not exist. */
export class NotFoundError extends AppError {
  constructor(message = 'Resource not found', code = 'NOT_FOUND') {
    super(404, code, message);
  }
}

/** 409 - the request conflicts with the current state of a resource (a business rule). */
export class ConflictError extends AppError {
  constructor(message: string, code = 'CONFLICT') {
    super(409, code, message);
  }
}

/** 502 - a service the app relies on (such as the mail server) failed, so the request could not be completed. */
export class UpstreamError extends AppError {
  constructor(message: string, code = 'UPSTREAM_ERROR') {
    super(502, code, message);
  }
}
