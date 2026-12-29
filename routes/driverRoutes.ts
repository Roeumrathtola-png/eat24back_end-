// TODO: create the router. See Part 8, endpoints 21-25.
import express from 'express';
import {
  getAllDrivers,
  getDriverById,
  createDriver,
  updateDriverById,
  deleteDriverById,
} from '../controllers/driverController.js';
import { requireAuth, can } from '../middleware/auth.js';

const router = express.Router();

// Define routes for driver endpoints
// GET routes are public. Writing needs a sign-in and the driver:manage permission.
router.get('/', getAllDrivers);//http://localhost:3000/api/drivers
router.get('/:id', getDriverById);//http://localhost:3000/api/drivers/:id
router.post('/', requireAuth, can('driver:manage'), createDriver);//http://localhost:3000/api/drivers
router.put('/:id', requireAuth, can('driver:manage'), updateDriverById);//http://localhost:3000/api/drivers/:id
router.delete('/:id', requireAuth, can('driver:manage'), deleteDriverById);//http://localhost:3000/api/drivers/:id

export default router;
