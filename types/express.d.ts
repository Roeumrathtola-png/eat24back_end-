import type { HydratedDocument } from 'mongoose';
import type { IUser } from '../models/User.js';

// requireAuth (middleware/auth.ts) puts the signed-in user on req.user.
// Only routes behind requireAuth read it.
declare global {
  namespace Express {
    interface Request {
      user: HydratedDocument<IUser>;
    }
  }
}

export {};
