import type { NextFunction, Request, Response } from 'express';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import { User } from '../models/User.js';
import { sendError, sendDbError, isValidId } from '../utils/helper.js';
import { hasPermission } from '../Config/permission.js';

const SESSION_MESSAGE = 'Your session is invalid or has expired. Sign in again.';

// Checks the header "Authorization: Bearer <token>".
// On success it loads the user from the database and puts it on req.user.
// The role comes from the database, not from the token, so a role change or a
// deleted account takes effect right away, even while an old token is still valid.
export const requireAuth = async (req: Request, res: Response, next: NextFunction) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return sendError(res, 401, 'Sign in to continue.');

  let payload: JwtPayload;
  try {
    // Only HS256 is accepted, so a token cannot choose a weaker algorithm
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] }) as JwtPayload;
  } catch {
    return sendError(res, 401, SESSION_MESSAGE);
  }
  if (!isValidId(payload.sub)) return sendError(res, 401, SESSION_MESSAGE);

  let user;
  try {
    user = await User.findById(payload.sub);
  } catch (err) {
    return sendDbError(res, err, 'Error checking sign-in');
  }
  if (!user) return sendError(res, 401, SESSION_MESSAGE);

  req.user = user;
  next();
};

// Use after requireAuth. Lets the request through only if req.user has one of the roles.
// Example: requireRole('admin')
export const requireRole = (...roles: string[]) => (req: Request, res: Response, next: NextFunction) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return sendError(res, 403, 'You do not have permission to do this.');
  }
  next();
};

// Use after requireAuth. Lets the request through only if the user's role has the permission.
// The permission list is in Config/permission.ts. Example: can('menu:write')
export const can = (permission: string) => (req: Request, res: Response, next: NextFunction) => {
  if (!req.user || !hasPermission(req.user.role, permission)) {
    return sendError(res, 403, 'You do not have permission to do this.');
  }
  next();
};
