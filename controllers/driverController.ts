// TODO: write the controller functions. See Part 8, endpoints 21-25.
import type { Request, Response } from 'express';
import type { Types } from 'mongoose';
import { Driver } from '../models/Driver.js';
import {
  sendError,
  sendDbError,
  isValidId,
  parsePagination,
} from '../utils/helper.js';
const NOT_FOUND_MESSAGE = 'Driver not found';

// Controller function to get all drivers
export const getAllDrivers = async (req: Request, res: Response) => {
  try {
    const { page, limit, error } = parsePagination(req.query);
    if (error) return sendError(res, 400, error);

    const result = await Driver.paginate(
      {},
      {
        page,
        limit,
        sort: { _id: -1 },
        lean: true,
        customLabels: {
          docs: 'drivers',
          meta: 'pagination',
        },
      },
    );

    res.status(200).json({ success: true, ...result });
  } catch (err) {
    sendDbError(res, err, 'Error fetching drivers');
  }
};

// Controller function to get a driver by ID
export const getDriverById = async (req: Request, res: Response) => {
  if (!isValidId(req.params.id)) return sendError(res, 400, 'Invalid ID');

  try {
    const driver = await Driver.findById(req.params.id);
    if (!driver) return sendError(res, 404, NOT_FOUND_MESSAGE);

    res.status(200).json({ driver });
  } catch (err) {
    sendDbError(res, err, 'Error fetching driver');
  }
};

// Controller function to create a new driver
export const createDriver = async (req: Request, res: Response) => {
  try {
    const savedDriver = await new Driver(req.body).save();
    res.status(201).json({ driver: savedDriver });
  } catch (err) {
    sendDbError(res, err, 'Error creating driver');
  }
};

// Controller function to update a driver by ID
export const updateDriverById = async (req: Request, res: Response) => {
  if (!isValidId(req.params.id)) return sendError(res, 400, 'Invalid ID');

  try {
    const updatedDriver = await Driver.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true },
    );
    if (!updatedDriver) return sendError(res, 404, NOT_FOUND_MESSAGE);

    res.status(200).json({ driver: updatedDriver });
  } catch (err) {
    sendDbError(res, err, 'Error updating driver');
  }
};

// Controller function to delete a driver by ID
export const deleteDriverById = async (req: Request, res: Response) => {
  if (!isValidId(req.params.id)) return sendError(res, 400, 'Invalid ID');

  try {
    const deletedDriver = await Driver.findByIdAndDelete(req.params.id);
    if (!deletedDriver) return sendError(res, 404, NOT_FOUND_MESSAGE);

    res.status(200).json({ message: 'Driver deleted successfully' });
  } catch (err) {
    sendDbError(res, err, 'Error deleting driver');
  }
};

// Controller function to give an order to a driver
// Not routed: the driver schema has no `orders` field, so the push below throws at runtime.
// PATCH /api/orders/:id/driver (assignDriverToOrder in orderController) is the working version.
export const assignOrderToDriver = async (req: Request, res: Response) => {
  if (!isValidId(req.params.id)) return sendError(res, 400, 'Invalid ID');

  try {
    if (!isValidId(req.body?.orderId)) {
      return sendError(res, 400, 'Invalid order ID');
    }

    const driver = await Driver.findById(req.params.id);
    if (!driver) return sendError(res, 404, NOT_FOUND_MESSAGE);

    (driver as unknown as { orders: Types.ObjectId[] }).orders.push(req.body.orderId);
    await driver.save();
    res.status(200).json({ driver });
  } catch (error) {
    sendDbError(res, error, 'Error assigning order to driver');
  }
};
