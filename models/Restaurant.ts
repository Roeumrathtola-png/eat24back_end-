// TODO: write the schema and model for Restaurant.
// See Part 2 (Data models) on the assignment page.
import mongoose, { type PaginateModel, type Types } from 'mongoose';
import mongoosePaginate from 'mongoose-paginate-v2';

export interface IRestaurant {
  _id: Types.ObjectId;
  name: string;
  address: string;
  phone: string;
  category: string;
  rating?: number;
  isOpen?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

const restaurantSchema = new mongoose.Schema<IRestaurant>(
  {
    name: {
      type: String,
      required: true,
    },
    address: {
      type: String,
      required: true,
    },
    phone: {
      type: String,
      required: true,
    },
    category: {
      type: String,
      required: true,
    },
    rating: {
      type: Number,
      min: 0,
      max: 5,
      default: 0,
    },
    isOpen: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true },
);
restaurantSchema.plugin(mongoosePaginate);

export const Restaurant = mongoose.model<IRestaurant, PaginateModel<IRestaurant>>('Restaurant', restaurantSchema);
