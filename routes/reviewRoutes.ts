// TODO: create the router. See Part 7, endpoints 16-20.
import express from 'express';
import {
  getAllReviews,
  getReviewById,
  createReview,
  updateReviewById,
  deleteReviewById,
} from '../controllers/reviewController.js';
import { requireAuth } from '../middleware/auth.js';

// Reviews of one restaurant. Mounted at /api/restaurants in server.ts.
// GET is public. Posting needs a sign-in.
export const restaurantReviewRouter = express.Router();
restaurantReviewRouter.get('/:restaurantID/reviews', getAllReviews); //http://localhost:3000/api/restaurants/:restaurantID/reviews
restaurantReviewRouter.post('/:restaurantID/reviews', requireAuth, createReview); //http://localhost:3000/api/restaurants/:restaurantID/reviews

// One review. Mounted at /api/reviews in server.ts.
// Changing a review needs to be the writer. Deleting needs to be the writer, or staff/admin.
// The controllers check these rules.
const reviewRouter = express.Router();
reviewRouter.get('/:id', getReviewById); //http://localhost:3000/api/reviews/:id
reviewRouter.put('/:id', requireAuth, updateReviewById); //http://localhost:3000/api/reviews/:id
reviewRouter.delete('/:id', requireAuth, deleteReviewById); //http://localhost:3000/api/reviews/:id

export default reviewRouter;
