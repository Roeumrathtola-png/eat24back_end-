import { rateLimit } from 'express-rate-limit';

// Allows 10 failed sign-in attempts per IP address in 15 minutes.
// Successful sign-ins are not counted, so a user who signs in normally is never blocked.
export const signInLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many failed sign-in attempts. Try again in 15 minutes.',
  },
});

// Allows 10 failed sign-up attempts per IP address in 15 minutes.
// A wrong admin access code counts as a failure, so the code cannot be guessed quickly.
export const signUpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many failed sign-up attempts. Try again in 15 minutes.',
  },
});
