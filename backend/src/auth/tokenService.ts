import jwt from 'jsonwebtoken';
import { USER_ROLES, type Role } from '../domain/user';
import { UnauthorizedError } from '../errors';

/** What a verified token tells us about the caller. */
export interface TokenClaims {
  userId: number;
  role: Role;
}

/** Issues and verifies signed access tokens. */
export interface TokenService {
  issue(user: { id: number; role: Role }): string;
  /** Returns the claims of a valid token; throws UnauthorizedError otherwise. */
  verify(token: string): TokenClaims;
}

/** JWT implementation: the user id is the `sub` claim and the role is a custom claim. */
export class JwtTokenService implements TokenService {
  constructor(
    private readonly secret: string,
    private readonly expiresIn: string,
  ) {}

  issue(user: { id: number; role: Role }): string {
    return jwt.sign({ role: user.role }, this.secret, {
      subject: String(user.id),
      expiresIn: this.expiresIn as jwt.SignOptions['expiresIn'],
    });
  }

  verify(token: string): TokenClaims {
    let payload: string | jwt.JwtPayload;
    try {
      // Pin the algorithm so a token can't choose a weaker one (e.g. "none").
      payload = jwt.verify(token, this.secret, { algorithms: ['HS256'] });
    } catch {
      throw invalidToken();
    }

    if (typeof payload === 'string') throw invalidToken();
    const userId = Number(payload.sub);
    const role = payload.role as Role;
    if (!Number.isInteger(userId) || !USER_ROLES.includes(role)) throw invalidToken();

    return { userId, role };
  }
}

function invalidToken(): UnauthorizedError {
  return new UnauthorizedError('Your session is invalid or has expired. Please log in again.', 'INVALID_TOKEN');
}
