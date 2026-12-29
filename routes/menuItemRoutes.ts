// TODO: create the router. See Part 5, endpoints 6-10.
import express from 'express';
import {
  getAllMenuItems,
  getMenuItemById,
  createMenuItem,
  updateMenuItemById,
  deleteMenuItemById,
} from '../controllers/menuItemController.js';
import { requireAuth, can } from '../middleware/auth.js';

const menuItemRouter = express.Router();

// Define routes for menu item endpoints
// GET routes are public. Writing needs a sign-in and the menu:write permission.
menuItemRouter.get('/', getAllMenuItems); //http://localhost:3000/api/menu-items
menuItemRouter.get('/:id', getMenuItemById); //http://localhost:3000/api/menu-items/:id
menuItemRouter.post('/', requireAuth, can('menu:write'), createMenuItem); //http://localhost:3000/api/menu-items
menuItemRouter.patch('/:id', requireAuth, can('menu:write'), updateMenuItemById); //http://localhost:3000/api/menu-items/:id
menuItemRouter.delete('/:id', requireAuth, can('menu:write'), deleteMenuItemById); //http://localhost:3000/api/menu-items/:id

export default menuItemRouter;
