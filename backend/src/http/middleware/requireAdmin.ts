import type { RequestHandler } from 'express';
import { ForbiddenError } from '../../errors';
import { currentUser } from '../requestContext';

/** Allows the request through only for admins. Must run after `authenticate`. */
export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (currentUser(req).role !== 'admin') {
    throw new ForbiddenError('Only admins can perform this action');
  }
  next();
};
