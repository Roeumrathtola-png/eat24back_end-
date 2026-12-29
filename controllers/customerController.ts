// Admin tools for customers: their activity (orders and reviews), and deleting their account.
// Every route that uses these functions sits behind requireAuth + requireRole('admin') (see routes/AuthRoutes.ts).
import type { Request, Response } from 'express';
import type { Types } from 'mongoose';
import { User } from '../models/User.js';
import { Order, type OrderStatus } from '../models/Order.js';
import { Review } from '../models/Review.js';
import { Driver } from '../models/Driver.js';
import { sendError, sendDbError, isValidId } from '../utils/helper.js';

// Orders in these statuses are finished, so their driver is already free
const FINISHED_STATUSES: OrderStatus[] = ['completed', 'cancelled'];

// What countActivityFor returns for one user
export interface Activity {
  orders: number;
  totalSpent: number;
  reviews: number;
  averageRating: number | null;
}

// Activity numbers for a user who has no orders or reviews
const EMPTY_ACTIVITY: Activity = { orders: 0, totalSpent: 0, reviews: 0, averageRating: null };

// Orders and reviews have no createdAt field. A Mongo _id starts with the creation time,
// so the time is read from the _id. This also works for records saved before this change.
const placedAt = (doc: { _id: Types.ObjectId }): Date => doc._id.getTimestamp();

// Counts activity for many users at once (two aggregations, not one query per user).
// Returns a Map from the user id (as a string) to { orders, totalSpent, reviews, averageRating }.
// Cancelled orders count as orders but add nothing to totalSpent.
export const countActivityFor = async (userIds: Types.ObjectId[]): Promise<Map<string, Activity>> => {
  const [orderStats, reviewStats] = await Promise.all([
    Order.aggregate<{ _id: Types.ObjectId; orders: number; totalSpent: number }>([
      { $match: { customer: { $in: userIds } } },
      {
        $group: {
          _id: '$customer',
          orders: { $sum: 1 },
          totalSpent: {
            $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 0, '$total'] },
          },
        },
      },
    ]),
    Review.aggregate<{ _id: Types.ObjectId; reviews: number; averageRating: number }>([
      { $match: { customer: { $in: userIds } } },
      {
        $group: {
          _id: '$customer',
          reviews: { $sum: 1 },
          averageRating: { $avg: '$rating' },
        },
      },
    ]),
  ]);

  const byUser = new Map<string, Activity>();
  for (const row of orderStats) {
    byUser.set(String(row._id), {
      ...EMPTY_ACTIVITY,
      orders: row.orders,
      totalSpent: Math.round(row.totalSpent * 100) / 100,
    });
  }
  for (const row of reviewStats) {
    const key = String(row._id);
    byUser.set(key, {
      ...(byUser.get(key) ?? EMPTY_ACTIVITY),
      reviews: row.reviews,
      averageRating: Math.round(row.averageRating * 10) / 10,
    });
  }
  return byUser;
};

// GET /api/users/:id/activity
// Everything one user has done: the account, totals, every order and every review (newest first).
export const getUserActivity = async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!isValidId(id)) return sendError(res, 400, 'Invalid ID');

  try {
    // passwordHash is select:false, so it is never loaded here
    const user = await User.findById(id).select('-__v').lean();
    if (!user) return sendError(res, 404, 'User not found');

    const [orders, reviews] = await Promise.all([
      Order.find({ customer: user._id })
        .sort({ _id: -1 })
        .populate('restaurant', 'name')
        .populate('driver', 'name phone')
        .lean(),
      Review.find({ customer: user._id })
        .sort({ _id: -1 })
        .populate('restaurant', 'name')
        .lean(),
    ]);

    const activity = (await countActivityFor([user._id])).get(String(user._id)) ?? EMPTY_ACTIVITY;

    // The latest order or review time, or null when the user has done nothing yet
    const times = [...orders, ...reviews].map((doc) => placedAt(doc).getTime());
    const lastActivityAt = times.length > 0 ? new Date(Math.max(...times)) : null;

    res.status(200).json({
      success: true,
      data: {
        user,
        summary: { ...activity, lastActivityAt },
        orders: orders.map((order) => ({ ...order, placedAt: placedAt(order) })),
        reviews: reviews.map((review) => ({ ...review, placedAt: placedAt(review) })),
      },
    });
  } catch (error) {
    sendDbError(res, error, 'Error fetching user activity');
  }
};

// DELETE /api/users/:id
// Query: ?deleteActivity=true also deletes the user's orders and reviews.
// Without it, the orders and reviews stay (restaurants and drivers still need them),
// and only the link to the account is removed. The customerName on each one stays.
// The activity is handled first and the account last, so a failure part-way can be retried.
export const deleteUser = async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!isValidId(id)) return sendError(res, 400, 'Invalid ID');

  // Stops an admin from locking themselves out by deleting their own account
  if (id === req.user._id.toString()) {
    return sendError(res, 400, 'You cannot delete your own account.');
  }

  const deleteActivity = req.query.deleteActivity === 'true';

  try {
    const user = await User.findById(id).select('_id');
    if (!user) return sendError(res, 404, 'User not found');

    const result = {
      deletedUserId: user._id,
      deleteActivity,
      ordersDeleted: 0,
      reviewsDeleted: 0,
      ordersUnlinked: 0,
      reviewsUnlinked: 0,
      driversReleased: 0,
    };

    if (deleteActivity) {
      // Drivers still on this user's unfinished orders must become free again
      const activeOrders = await Order.find({
        customer: user._id,
        driver: { $ne: null },
        status: { $nin: FINISHED_STATUSES },
      })
        .select('driver')
        .lean();
      const driverIds = [...new Set(activeOrders.map((order) => String(order.driver)))];

      const deletedOrders = await Order.deleteMany({ customer: user._id });
      result.ordersDeleted = deletedOrders.deletedCount;

      for (const driverId of driverIds) {
        // Free the driver only if no other unfinished order still uses them
        const stillBusy = await Order.exists({
          driver: driverId,
          status: { $nin: FINISHED_STATUSES },
        });
        if (!stillBusy) {
          await Driver.updateOne({ _id: driverId }, { isAvailable: true });
          result.driversReleased += 1;
        }
      }

      const deletedReviews = await Review.deleteMany({ customer: user._id });
      result.reviewsDeleted = deletedReviews.deletedCount;
    } else {
      const unlinkedOrders = await Order.updateMany(
        { customer: user._id },
        { $unset: { customer: '' } },
      );
      result.ordersUnlinked = unlinkedOrders.modifiedCount;

      const unlinkedReviews = await Review.updateMany(
        { customer: user._id },
        { $unset: { customer: '' } },
      );
      result.reviewsUnlinked = unlinkedReviews.modifiedCount;
    }

    await User.deleteOne({ _id: user._id });

    res.status(200).json({
      success: true,
      message: 'User deleted',
      data: result,
    });
  } catch (error) {
    sendDbError(res, error, 'Error deleting user');
  }
};
