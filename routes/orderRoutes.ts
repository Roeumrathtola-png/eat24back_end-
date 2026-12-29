// TODO: create the router. See Part 6, endpoints 11-15
import express from 'express';
import {
  getAllOrders,
  getOrderById,
  createOrder,
  updateOrderById,
  deleteOrderById,
  assignDriverToOrder,
} from '../controllers/orderController.js';
import { requireAuth, can } from '../middleware/auth.js';

const orderRouter = express.Router();

// All order routes need a sign-in. The controllers decide what each account may see or change.
orderRouter.use(requireAuth);

// Define routes for order endpoints
orderRouter.get('/', getAllOrders); //http://localhost:3000/api/orders (customers: their own; staff: all)
orderRouter.get('/:id', getOrderById); //http://localhost:3000/api/orders/:id
orderRouter.post('/', createOrder); //http://localhost:3000/api/orders
orderRouter.put('/:id', updateOrderById); //http://localhost:3000/api/orders/:id (body: { status })
orderRouter.delete('/:id', can('order:manage'), deleteOrderById); //http://localhost:3000/api/orders/:id
orderRouter.patch('/:id/driver', can('order:manage'), assignDriverToOrder); //http://localhost:3000/api/orders/:id/driver

export default orderRouter;