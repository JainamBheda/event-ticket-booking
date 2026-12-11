import type { PasswordHasher } from '../auth/passwordHasher';
import type { TokenService } from '../auth/tokenService';
import type { Clock } from '../clock';
import { isUniqueConstraintError } from '../db/sqliteErrors';
import { toPublicUser, type PublicUser, type User } from '../domain/user';
import { ConflictError, UnauthorizedError } from '../errors';
import type { LoginInput, RegisterInput } from '../http/validation/authSchemas';
import type { UserRepository } from '../repositories/userRepository';

export interface AuthResult {
  token: string;
  user: PublicUser;
}

/** Registration and login. Knows nothing about HTTP. */
export class AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
    private readonly tokens: TokenService,
    private readonly clock: Clock,
  ) {}

  /** Registers a regular user. Admins are only ever created by the seed script. */
  async register(input: RegisterInput): Promise<AuthResult> {
    if (this.users.findByEmail(input.email)) {
      throw emailTaken();
    }

    const passwordHash = await this.hasher.hash(input.password);
    let user: User;
    try {
      user = this.users.create({
        name: input.name,
        email: input.email,
        passwordHash,
        role: 'user',
        createdAt: this.clock.now().toISOString(),
      });
    } catch (error) {
      // Another request may have registered the same email while we were hashing.
      if (isUniqueConstraintError(error)) throw emailTaken();
      throw error;
    }

    return this.authResultFor(user);
  }

  /**
   * Logs a user in. An unknown email and a wrong password produce the same error,
   * so the endpoint can't be used to discover which emails are registered.
   */
  async login(input: LoginInput): Promise<AuthResult> {
    const user = this.users.findByEmail(input.email);
    const passwordMatches = user ? await this.hasher.verify(input.password, user.passwordHash) : false;
    if (!user || !passwordMatches) {
      throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
    }
    return this.authResultFor(user);
  }

  private authResultFor(user: User): AuthResult {
    return { token: this.tokens.issue(user), user: toPublicUser(user) };
  }
}

function emailTaken(): ConflictError {
  return new ConflictError('An account with this email already exists', 'EMAIL_TAKEN');
}
