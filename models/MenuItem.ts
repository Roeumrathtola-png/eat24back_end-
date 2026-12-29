// TODO: write the schema and model for MenuItem.
// See Part 2 (Data models) on the assignment page.
import mongoose, { type PaginateModel, type Types } from 'mongoose';
import mongoosePaginate from 'mongoose-paginate-v2';

export interface IMenuItem {
  _id: Types.ObjectId;
  name: string;
  description: string;
  price: number;
  available?: boolean;
  restaurant: Types.ObjectId;
}

const menuItemSchema = new mongoose.Schema<IMenuItem>({
  name: {
    type: String,
    required: true,
  },
  description: {
    type: String,
    required: true,
  },
  price: {
    type: Number,
    required: true,
  },
  available: {
    type: Boolean,
    default: true,
  },
  restaurant: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Restaurant',
    required: true,
  },
},{ timestamps: true },);

menuItemSchema.plugin(mongoosePaginate);

export const MenuItem = mongoose.model<IMenuItem, PaginateModel<IMenuItem>>('MenuItem', menuItemSchema);
