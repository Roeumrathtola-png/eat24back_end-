import mongoose, { type PaginateModel, type Types } from 'mongoose';
import mongoosePaginate from 'mongoose-paginate-v2';

export interface IOrderItem {
  menuItem: Types.ObjectId;
  name: string;
  quantity: number;
  price: number;
}

const orderItemSchema = new mongoose.Schema<IOrderItem>({
  menuItem: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'MenuItem',
    required: true,
  },
  // Copied from the menu item by the server
  name: {
    type: String,
    required: true,
  },
  quantity: {
    type: Number,
    required: true,
    min: 1,
  },
  price: {
    type: Number,
    required: true,
    min: 0,
  },
},{ timestamps: true },);

orderItemSchema.plugin(mongoosePaginate);

export const OrderItem = mongoose.model<IOrderItem, PaginateModel<IOrderItem>>('OrderItem', orderItemSchema);
