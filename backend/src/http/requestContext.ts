import type { Request } from 'express';
import type { PublicUser } from '../domain/user';
import { UnauthorizedError } from '../errors';

// Extends Express's Request type with the authenticated user.
declare global {
  namespace Express {
    interface Request {
      /** Set by the `authenticate` middleware once the bearer token is verified. */
      user?: PublicUser;
    }
  }
}

/** The authenticated caller. Only call this on routes behind `authenticate`. */
export function currentUser(req: Request): PublicUser {
  if (!req.user) throw new UnauthorizedError();
  return req.user;
}
