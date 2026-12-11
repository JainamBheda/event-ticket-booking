export const USER_ROLES = ['user', 'admin'] as const;

export type Role = (typeof USER_ROLES)[number];

/** A user as stored, including the password hash. Never send this to a client. */
export interface User {
  id: number;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  createdAt: string;
}

/** The safe subset of a user that can be returned by the API. */
export interface PublicUser {
  id: number;
  name: string;
  email: string;
  role: Role;
}

export function toPublicUser(user: User): PublicUser {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}
