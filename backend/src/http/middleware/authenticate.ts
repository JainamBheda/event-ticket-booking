import type { RequestHandler } from 'express';
import type { TokenService } from '../../auth/tokenService';
import { toPublicUser } from '../../domain/user';
import { UnauthorizedError } from '../../errors';
import type { UserRepository } from '../../repositories/userRepository';
import '../requestContext';

const BEARER_PREFIX = 'Bearer ';

/**
 * Requires a valid `Authorization: Bearer <jwt>` header and attaches the caller to `req.user`.
 * The user is re-read from the database so deleted users and role changes take effect immediately.
 */
export function createAuthenticate(tokens: TokenService, users: UserRepository): RequestHandler {
  return (req, _res, next) => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith(BEARER_PREFIX)) {
      throw new UnauthorizedError('Authentication is required. Please log in.');
    }

    const claims = tokens.verify(header.slice(BEARER_PREFIX.length).trim());
    const user = users.findById(claims.userId);
    if (!user) {
      throw new UnauthorizedError('Your account no longer exists. Please register again.', 'INVALID_TOKEN');
    }

    req.user = toPublicUser(user);
    next();
  };
}
