import type { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcrypt';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { HydratedDocument, QueryFilter, Types } from 'mongoose';
import { User, type IUser } from '../models/User.js';
import {
  sendError,
  sendDbError,
  findEmptyFields,
  isValidId,
  isValidEmail,
  parsePagination,
  escapeRegex,
} from '../utils/helper.js';
import { ROLES } from '../Config/permission.js';
import { countActivityFor } from './customerController.js';

const INVALID_CREDENTIALS_MESSAGE = 'Invalid email or password.';

// A bcrypt hash of a throwaway string. When the email is unknown we still
// compare against it, so a wrong email takes about as long as a wrong password.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

// Roles that sign-up can create. 'admin' also needs ADMIN_SIGNUP_CODE from .env.
const SIGNUP_ROLES = ['customer', 'staff', 'admin'];

// Compares two secrets in constant time. Hashing both first makes the lengths equal,
// which timingSafeEqual requires.
const secretMatches = (given: unknown, expected: string): boolean => {
  const a = createHash('sha256').update(String(given)).digest();
  const b = createHash('sha256').update(String(expected)).digest();
  return timingSafeEqual(a, b);
};

// The token holds only the user id (sub) and its times.
// The role is not in the token: requireAuth reads it from the database on every request.
function signToken(user: { _id: Types.ObjectId }): string {
  return jwt.sign({ sub: user._id.toString() }, process.env.JWT_SECRET, {
    expiresIn: (process.env.JWT_EXPIRES_IN || '1d') as SignOptions['expiresIn'],
  });
}

// The user as the API sends it: never the password hash, never the version key
const publicUser = (user: HydratedDocument<IUser>) => {
  const { passwordHash: _hash, __v, ...rest } = user.toObject();
  return rest;
};

// sign up
// body: { name, email, password, role?, adminCode? }
//   role: 'customer' (default), 'staff' or 'admin'
//   adminCode: required when role is 'admin'; must match ADMIN_SIGNUP_CODE in .env
// seed/seedUsers.ts still makes the test accounts.
export const createUser = async (req: Request, res: Response, next: NextFunction) => {
  const missingFields = findEmptyFields(req.body, ['name', 'email', 'password']);
  if (missingFields.length > 0) {
    return sendError(res, 400, `Missing required fields: ${missingFields.join(', ')}`);
  }

  // Take the three fields one by one, and only if they are text (stops {"$ne": null} style input)
  const { name, email, password } = req.body;
  if (typeof name !== 'string' || typeof email !== 'string' || typeof password !== 'string') {
    return sendError(res, 400, 'Name, email and password must be text.');
  }
  if (!isValidEmail(email.trim())) {
    return sendError(res, 400, 'Email is not valid.');
  }
  if (password.length < 8) {
    return sendError(res, 400, 'Password must be at least 8 characters.');
  }
  // bcrypt reads only the first 72 bytes, so a longer password would be cut short
  if (Buffer.byteLength(password) > 72) {
    return sendError(res, 400, 'Password must be at most 72 bytes.');
  }

  // Role is optional and defaults to customer. Anything else is refused.
  const role: string = req.body.role ?? 'customer';
  if (!SIGNUP_ROLES.includes(role)) {
    return sendError(res, 400, `Role must be one of: ${SIGNUP_ROLES.join(', ')}`);
  }

  // Admin accounts need the access code. Without ADMIN_SIGNUP_CODE, admin sign-up is off.
  if (role === 'admin') {
    const expectedCode = process.env.ADMIN_SIGNUP_CODE;
    if (!expectedCode) {
      return sendError(res, 403, 'Admin sign-up is turned off.');
    }
    if (typeof req.body.adminCode !== 'string' || !secretMatches(req.body.adminCode, expectedCode)) {
      return sendError(res, 403, 'The admin access code is incorrect.');
    }
  }

  try {
    const passwordHash = await bcrypt.hash(password, 12);

    // Only these fields are saved. The role was checked above.
    const created = await User.create({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      passwordHash,
      role,
    });

    return res.status(201).json({
      success: true,
      data: {
        token: signToken(created),
        user: publicUser(created),
      },
    });
  } catch (err) {
    // errorHandler turns a used email (11000 on email) into 409
    return next(err);
  }
};

// sign in
// body: { email, password }
// A wrong email and a wrong password return the same 401 message.
export const signInUser = async (req: Request, res: Response, next: NextFunction) => {
  const { email, password } = req.body || {};

  const missingFields = findEmptyFields({ email, password }, ['email', 'password']);
  if (missingFields.length > 0) {
    return sendError(res, 400, `Missing required fields: ${missingFields.join(', ')}`);
  }
  if (typeof email !== 'string' || typeof password !== 'string') {
    return sendError(res, 400, 'Email and password must be text.');
  }

  try {
    // passwordHash is select:false in the model, so ask for it explicitly
    const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+passwordHash');

    // Always run bcrypt, even when the user does not exist
    const passwordMatches = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !passwordMatches) {
      return sendError(res, 401, INVALID_CREDENTIALS_MESSAGE);
    }

    return res.status(200).json({
      success: true,
      data: {
        token: signToken(user),
        user: publicUser(user),
      },
    });
  } catch (err) {
    return next(err);
  }
};

// get my account (any signed-in user)
// header: Authorization: Bearer <token>
// requireAuth in middleware/auth.ts has already loaded the user into req.user
export const getMe = (req: Request, res: Response) => {
  return res.status(200).json({
    success: true,
    data: { user: publicUser(req.user) },
  });
};

// list users (admin only)
// query: ?page=1&limit=10&search=sok (matches name or email)&role=customer
// Each user also gets an `activity` object: { orders, totalSpent, reviews, averageRating }
export const getAllUsers = async (req: Request, res: Response) => {
  const { page, limit, error } = parsePagination(req.query);
  if (error) return sendError(res, 400, error);

  const filter: QueryFilter<IUser> = {};
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  if (search) {
    const pattern = { $regex: escapeRegex(search), $options: 'i' };
    filter.$or = [{ name: pattern }, { email: pattern }];
  }
  if (req.query.role) {
    if (typeof req.query.role !== 'string' || !ROLES.includes(req.query.role)) {
      return sendError(res, 400, `Role must be one of: ${ROLES.join(', ')}`);
    }
    filter.role = req.query.role;
  }

  try {
    // passwordHash is select:false in the model, so it is never returned here
    const result = await User.paginate(
      filter,
      {
        page,
        limit,
        sort: { _id: -1 },
        select: '-__v',
        lean: true,
        customLabels: {
          docs: 'users',
          meta: 'pagination',
        },
      },
    );

    // customLabels renames `docs` to `users` in the response, so read it under that name
    const { users: pageUsers } = result as unknown as { users: IUser[] };
    const activityByUser = await countActivityFor(pageUsers.map((user) => user._id));
    const users = pageUsers.map((user) => ({
      ...user,
      activity: activityByUser.get(String(user._id)) ?? {
        orders: 0,
        totalSpent: 0,
        reviews: 0,
        averageRating: null,
      },
    }));

    return res.status(200).json({ success: true, ...result, users });
  } catch (err) {
    return sendDbError(res, err, 'Error fetching users');
  }
};

// change a user's role (admin only)
// body: { role }   role must be one of ROLES in Config/permission.ts
export const updateUserRole = async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!isValidId(id)) return sendError(res, 400, 'Invalid ID');

  const { role } = req.body || {};
  if (typeof role !== 'string' || !ROLES.includes(role)) {
    return sendError(res, 400, `Role must be one of: ${ROLES.join(', ')}`);
  }

  // Stops an admin from removing their own admin role by accident
  if (id === req.user._id.toString() && role !== 'admin') {
    return sendError(res, 400, 'You cannot remove your own admin role.');
  }

  try {
    const updatedUser = await User.findByIdAndUpdate(
      id,
      { role },
      { new: true, runValidators: true },
    );
    if (!updatedUser) return sendError(res, 404, 'User not found');

    return res.status(200).json({
      success: true,
      data: { user: publicUser(updatedUser) },
    });
  } catch (err) {
    return sendDbError(res, err, 'Error changing role');
  }
};
