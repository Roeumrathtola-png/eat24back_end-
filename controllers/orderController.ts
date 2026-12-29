// TODO: write the controller functions. See Part 6, endpoints 11-15.

import type { Request, Response } from 'express';
import { Types, type QueryFilter, type UpdateQuery } from 'mongoose';
import { Order, ORDER_STATUSES, type IOrder, type OrderStatus } from '../models/Order.js';
import { Restaurant } from '../models/Restaurant.js';
import { MenuItem } from '../models/MenuItem.js';
import { Driver } from '../models/Driver.js';
import {
  sendError,
  sendDbError,
  findEmptyFields,
  isValidId,
  isOwner,
  parsePagination,
} from '../utils/helper.js';
import { hasPermission } from '../Config/permission.js';
const NOT_FOUND_MESSAGE = 'Order not found';

// Staff and admin (order:manage) see and change every order. Customers see only their own.
const canManageOrders = (req: Request) => hasPermission(req.user.role, 'order:manage');

// Controller function to get all orders
// Customers get only their own orders. Staff and admin get all of them.
export const getAllOrders = async (req: Request, res: Response) => {
  try {
    const { page, limit, error } = parsePagination(req.query);
    if (error) return sendError(res, 400, error);

    const filter: QueryFilter<IOrder> = {};
    // Set after the query is read, so the client cannot change it
    if (!canManageOrders(req)) filter.customer = req.user._id;

    // Order has no createdAt field, so newest-first is approximated by _id
    const result = await Order.paginate(
      filter,
      {
        page,
        limit,
        sort: { _id: -1 },
        lean: true,
        customLabels: {
          docs: 'orders',
          meta: 'pagination',
        },
      },
    );

    res.status(200).json({ success: true, ...result });
  } catch (error) {
    sendDbError(res, error, 'Error fetching orders');
  }
};

// Controller function to get an order by ID
export const getOrderById = async (req: Request, res: Response) => {
  if (!isValidId(req.params.id)) return sendError(res, 400, 'Invalid ID');

  try {
    // Include the driver's name and phone so the tracking page can show them
    const order = await Order.findById(req.params.id).populate('driver', 'name phone');
    // A customer who asks for someone else's order gets the same 404 as a missing order
    if (!order || (!canManageOrders(req) && !isOwner(order, req.user))) {
      return sendError(res, 404, NOT_FOUND_MESSAGE);
    }

    res.status(200).json({ order });
  } catch (error) {
    sendDbError(res, error, 'Error fetching order');
  }
};

// Controller function to create a new order
export const createOrder = async (req: Request, res: Response) => {
  // Validate BEFORE saving so bad data never reaches the database
  const requiredFields = [
    'customerName',
    'customerPhone',
    'restaurant',
    'items',
  ];
  const missingFields = findEmptyFields(req.body, requiredFields);
  if (missingFields.length > 0) {
    return sendError(
      res,
      400,
      `Missing required fields: ${missingFields.join(', ')}`,
    );
  }

  // The name and phone say who gets the food, so they must be text
  const { customerName, customerPhone, restaurant, items } = req.body;
  if (typeof customerName !== 'string' || typeof customerPhone !== 'string') {
    return sendError(res, 400, 'Name and phone must be text.');
  }
  if (!isValidId(restaurant)) {
    return sendError(res, 400, 'Invalid restaurant ID');
  }
  if (
    !Array.isArray(items) ||
    items.length === 0 ||
    items.some((item) => !item || typeof item !== 'object' || !isValidId(item.menuItem))
  ) {
    return sendError(res, 400, 'Items must be a non-empty list of menu items');
  }

  // quantity must be a whole number, 1 or more (0, -1 and 1.5 are rejected)
  const badQuantity = items.some(
    (item) => !Number.isInteger(item.quantity) || item.quantity < 1,
  );
  if (badQuantity) {
    return sendError(res, 400, 'Quantity must be a whole number, 1 or more');
  }

  try {
    const restaurantDoc = await Restaurant.findById(restaurant);
    if (!restaurantDoc) return sendError(res, 400, 'Restaurant not found');
    if (!restaurantDoc.isOpen) {
      return sendError(res, 400, 'Restaurant is closed');
    }

    // Prices and names come from the menu, never from the client
    const menuItems = await Promise.all(
      items.map((item) => MenuItem.findById(item.menuItem)),
    );
    const unavailableIndex = menuItems.findIndex(
      (menuItem) =>
        !menuItem ||
        !menuItem.available ||
        menuItem.restaurant.toString() !== restaurant,
    );
    if (unavailableIndex !== -1) {
      return sendError(
        res,
        400,
        `Menu item is not available from this restaurant: ${items[unavailableIndex].menuItem}`,
      );
    }

    const orderItems = items.map((item, index) => {
      // Every entry was found and checked as available above
      const menuItem = menuItems[index]!;
      return {
        menuItem: item.menuItem,
        name: menuItem.name,
        quantity: item.quantity,
        price: menuItem.price,
      };
    });

    // Round to cents to avoid floating-point noise such as 9.600000000000001
    const total =
      Math.round(
        orderItems.reduce(
          (sum, item) => sum + item.price * item.quantity,
          0,
        ) * 100,
      ) / 100;

    // Pick the fields explicitly so the client cannot set total, status or driver.
    // A new order is always pending; a driver is given only by endpoint 25.
    const savedOrder = await new Order({
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      // requireAuth on the order routes has already set req.user
      customer: req.user._id,
      restaurant,
      items: orderItems,
      total,
      status: 'pending',
    }).save();
    res.status(201).json({ order: savedOrder });
  } catch (error) {
    sendDbError(res, error, 'Error creating order');
  }
};

// Controller function to change an order's status (endpoint 14)
// Only the status is changed. The body is never saved as a whole, so the client cannot set total, customer or driver.
// A customer may only cancel their own order. Staff and admin may set any status.
export const updateOrderById = async (req: Request, res: Response) => {
  if (!isValidId(req.params.id)) return sendError(res, 400, 'Invalid ID');

  const status = req.body?.status;
  if (typeof status !== 'string' || !ORDER_STATUSES.includes(status as OrderStatus)) {
    return sendError(res, 400, `Status must be one of: ${ORDER_STATUSES.join(', ')}`);
  }

  // Checked before the order is loaded: token, then permission, then the data
  const canManage = canManageOrders(req);
  if (!canManage && status !== 'cancelled') {
    return sendError(res, 403, 'You can only cancel your order');
  }

  try {
    const order = await Order.findById(req.params.id);
    // Someone else's order gets the same 404 as a missing one
    if (!order || (!canManage && !isOwner(order, req.user))) {
      return sendError(res, 404, NOT_FOUND_MESSAGE);
    }

    // An order can go out for delivery only once a driver has been assigned
    if (status === 'out-for-delivery' && !order.driver) {
      return sendError(
        res,
        400,
        'Assign a driver before the order goes out for delivery',
      );
    }

    // runValidators checks the status against the Order model's allowed values
    const updatedOrder = await Order.findByIdAndUpdate(
      order._id,
      { status },
      { new: true, runValidators: true },
    );
    if (!updatedOrder) return sendError(res, 404, NOT_FOUND_MESSAGE);

    // A finished or cancelled order frees its driver for the next order
    if (
      ['completed', 'cancelled'].includes(updatedOrder.status) &&
      updatedOrder.driver
    ) {
      await Driver.updateOne({ _id: updatedOrder.driver }, { isAvailable: true });
    }

    res.status(200).json({ order: updatedOrder });
  } catch (error) {
    sendDbError(res, error, 'Error updating order');
  }
};

// Controller function to delete an order by ID
export const deleteOrderById = async (req: Request, res: Response) => {
  if (!isValidId(req.params.id)) return sendError(res, 400, 'Invalid ID');

  try {
    const deletedOrder = await Order.findByIdAndDelete(req.params.id);
    if (!deletedOrder) return sendError(res, 404, NOT_FOUND_MESSAGE);

    res.status(200).json({ message: 'Order deleted successfully' });
  } catch (error) {
    sendDbError(res, error, 'Error deleting order');
  }
};

// Only orders in these statuses can be given a driver (before they go out for delivery)
const ASSIGNABLE_STATUSES: OrderStatus[] = ['pending', 'accepted', 'in-progress'];

// Controller function to give an order to a driver (PATCH /api/orders/:id/driver)
// This endpoint's contract uses { success, data } and { success: false, error }
export const assignDriverToOrder = async (req: Request, res: Response) => {
  const fail = (status: number, error: string) =>
    res.status(status).json({ success: false, error });

  if (!isValidId(req.params.id)) return fail(400, 'Invalid ID');
  if (findEmptyFields(req.body, ['driver']).length > 0) {
    return fail(400, 'Driver is required');
  }
  const driverId: string = req.body.driver;
  if (!isValidId(driverId)) return fail(400, 'Invalid ID');

  try {
    const order = await Order.findById(req.params.id);
    if (!order) return fail(404, NOT_FOUND_MESSAGE);

    // An order gets one driver only, and it cannot be changed later
    if (order.driver) return fail(400, 'This order already has a driver.');
    if (!ASSIGNABLE_STATUSES.includes(order.status)) {
      return fail(400, 'Order must be pending, accepted or in progress');
    }

    const driver = await Driver.findById(driverId);
    if (!driver) return fail(404, 'Driver not found');
    if (!driver.isAvailable) return fail(400, 'Driver is not available');

    // Claim the driver in one atomic update, so two orders cannot take the same driver.
    // Drivers saved before isAvailable existed have no value, so "not false" counts as available.
    const claimedDriver = await Driver.findOneAndUpdate(
      { _id: driverId, isAvailable: { $ne: false } },
      { isAvailable: false },
    );
    if (!claimedDriver) return fail(400, 'Driver is not available');

    // Set the driver on the order only if it still has none and is still assignable
    const updatedOrder = await Order.findOneAndUpdate(
      {
        _id: order._id,
        driver: { $exists: false },
        status: { $in: ASSIGNABLE_STATUSES },
      },
      { driver: new Types.ObjectId(driverId) } as UpdateQuery<IOrder>,
      { returnDocument: 'after' },
    );
    if (!updatedOrder) {
      // The order changed under us, so release the driver we claimed
      await Driver.updateOne({ _id: driverId }, { isAvailable: true });
      return fail(400, 'Order can no longer be given a driver');
    }

    await updatedOrder.populate('driver', 'name phone');
    res.status(200).json({ success: true, data: updatedOrder });
  } catch (error: any) {
    if (error.name === 'CastError') return fail(400, 'Invalid ID');
    fail(500, 'Error assigning driver to order');
  }
};
