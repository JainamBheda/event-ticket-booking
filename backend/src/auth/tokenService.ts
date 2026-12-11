import jwt from 'jsonwebtoken';
import type { Role } from '../domain/user';

/** Issues signed access tokens for authenticated users. */
export interface TokenService {
  issue(user: { id: number; role: Role }): string;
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
}
