import express from 'express';
import {
  createUser,
  signInUser,
  getMe,
  getAllUsers,
  updateUserRole,
} from '../controllers/Auth.js';
import { getUserActivity, deleteUser } from '../controllers/customerController.js';
import { signInLimiter, signUpLimiter } from '../middleware/loginLimiter.js';
import { requireAuth, can } from '../middleware/auth.js';

// Mounted at /api/auth in server.ts
const authRouter = express.Router();
authRouter.post('/sign-up', signUpLimiter, createUser); //http://localhost:3000/api/auth/sign-up
//body: { name, email, password, role?, adminCode? }
authRouter.post('/sign-in', signInLimiter, signInUser); //http://localhost:3000/api/auth/sign-in
//body: { email, password }
authRouter.get('/me', requireAuth, getMe); //http://localhost:3000/api/auth/me

// Mounted at /api/users in server.ts. Needs the user:manage permission (admin only).
export const usersRouter = express.Router();
usersRouter.use(requireAuth, can('user:manage'));
usersRouter.get('/', getAllUsers); //http://localhost:3000/api/users?search=&role=
usersRouter.get('/:id/activity', getUserActivity); //http://localhost:3000/api/users/:id/activity
usersRouter.patch('/:id/role', updateUserRole); //http://localhost:3000/api/users/:id/role
//body: { role }
usersRouter.delete('/:id', deleteUser); //http://localhost:3000/api/users/:id?deleteActivity=true

export default authRouter;
