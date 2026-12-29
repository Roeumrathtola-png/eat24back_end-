// TODO: write the controller functions. See Part 7, endpoints 16-20.
import type { Request, Response } from 'express';
import { Review, type IReview } from '../models/Review.js';
import {
  sendError,
  sendDbError,
  findEmptyFields,
  isValidId,
  isOwner,
  parsePagination,
} from '../utils/helper.js';
import { hasPermission } from '../Config/permission.js';
const NOT_FOUND_MESSAGE = 'Review not found';

// Controller function to get all reviews
export const getAllReviews = async (req: Request, res: Response) => {
  try {
    const { page, limit, error } = parsePagination(req.query);
    if (error) return sendError(res, 400, error);

    const result = await Review.paginate(
      {},
      {
        page,
        limit,
        sort: { _id: -1 },
        lean: true,
        customLabels: {
          docs: 'reviews',
          meta: 'pagination',
        },
      },
    );

    res.status(200).json({ success: true, ...result });
  } catch (error) {
    sendDbError(res, error, 'Error fetching reviews');
  }
};

// Controller function to get a review by ID
export const getReviewById = async (req: Request, res: Response) => {
  if (!isValidId(req.params.id)) return sendError(res, 400, 'Invalid ID');

  try {
    const review = await Review.findById(req.params.id);
    if (!review) return sendError(res, 404, NOT_FOUND_MESSAGE);

    res.status(200).json({ review });
  } catch (error) {
    sendDbError(res, error, 'Error fetching review');
  }
};

// Controller function to create a new review for a restaurant (endpoint 17)
// body: { rating, comment }
// The author and the name are the signed-in account. The body's customerName and user are ignored.
export const createReview = async (req: Request, res: Response) => {
  const restaurantId = req.params.restaurantID;
  if (!isValidId(restaurantId)) return sendError(res, 400, 'Invalid ID');

  const missingFields = findEmptyFields(req.body, ['rating', 'comment']);
  if (missingFields.length > 0) {
    return sendError(res, 400, `Missing required fields: ${missingFields.join(', ')}`);
  }
  const { rating, comment } = req.body;
  if (typeof comment !== 'string') {
    return sendError(res, 400, 'Comment must be text.');
  }

  try {
    // Take the allowed fields one by one. Never save req.body as a whole.
    const savedReview = await new Review({
      restaurant: restaurantId,
      customer: req.user._id,
      customerName: req.user.name,
      rating,
      comment: comment.trim(),
    }).save();
    res.status(201).json({ review: savedReview });
  } catch (error) {
    sendDbError(res, error, 'Error creating review');
  }
};

// Controller function to change a review (endpoint 19)
// Only the writer can change a review, and only its rating and comment.
export const updateReviewById = async (req: Request, res: Response) => {
  if (!isValidId(req.params.id)) return sendError(res, 400, 'Invalid ID');

  try {
    const review = await Review.findById(req.params.id);
    if (!review) return sendError(res, 404, NOT_FOUND_MESSAGE);
    if (!isOwner(review, req.user)) {
      return sendError(res, 403, 'You can only change your own review');
    }

    const { rating, comment } = req.body || {};
    const updates: Partial<Pick<IReview, 'rating' | 'comment'>> = {};
    if (rating !== undefined) updates.rating = rating;
    if (comment !== undefined) {
      if (typeof comment !== 'string') return sendError(res, 400, 'Comment must be text.');
      updates.comment = comment.trim();
    }
    if (Object.keys(updates).length === 0) {
      return sendError(res, 400, 'Send rating or comment to change');
    }

    const updatedReview = await Review.findByIdAndUpdate(
      review._id,
      updates,
      { new: true, runValidators: true },
    );
    res.status(200).json({ review: updatedReview });
  } catch (error) {
    sendDbError(res, error, 'Error updating review');
  }
};

// Controller function to delete a review (endpoint 20)
// The writer can delete their review. Staff and admin (review:moderate) can delete any review.
export const deleteReviewById = async (req: Request, res: Response) => {
  if (!isValidId(req.params.id)) return sendError(res, 400, 'Invalid ID');

  try {
    const review = await Review.findById(req.params.id);
    if (!review) return sendError(res, 404, NOT_FOUND_MESSAGE);

    const canModerate = hasPermission(req.user.role, 'review:moderate');
    if (!isOwner(review, req.user) && !canModerate) {
      return sendError(res, 403, 'You can only delete your own review');
    }

    await Review.deleteOne({ _id: review._id });
    res.status(200).json({ message: 'Review deleted successfully' });
  } catch (error) {
    sendDbError(res, error, 'Error deleting review');
  }
};
