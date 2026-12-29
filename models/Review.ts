// TODO: write the schema and model for Review.
// See Part 2 (Data models) on the assignment page.
import mongoose, { type PaginateModel, type Types } from 'mongoose';
import mongoosePaginate from 'mongoose-paginate-v2';

export interface IReview {
  _id: Types.ObjectId;
  customerName: string;
  // Set from the token; missing on reviews created before this field existed
  customer?: Types.ObjectId;
  rating: number;
  comment: string;
  restaurant: Types.ObjectId;
}

const reviewSchema = new mongoose.Schema<IReview>({
  customerName: {
    type: String,
    required: true,
  },
  // The signed-in account that wrote the review. Set by the server from the token.
  // Reviews created before this field existed have no value.
  customer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    index: true,
  },
  rating: {
    type: Number,
    min: 1,
    max: 5,
    required: true,
  },
  comment: {
    type: String,
    required: true,
  },
  restaurant: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Restaurant',
    required: true,
  },
},{ timestamps: true },);
reviewSchema.plugin(mongoosePaginate);

export const Review = mongoose.model<IReview, PaginateModel<IReview>>('Review', reviewSchema);
