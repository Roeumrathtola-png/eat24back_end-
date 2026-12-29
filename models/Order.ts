// TODO: write the schema and model for Order (and the embedded OrderItem).
// See Part 2 (Data models) on the assignment page.
import mongoose, { type PaginateModel, type Types } from 'mongoose';
import mongoosePaginate from 'mongoose-paginate-v2';
import { OrderItem, type IOrderItem } from './OrderItem.js';

export const ORDER_STATUSES = [
  'pending',
  'accepted',
  'in-progress',
  'out-for-delivery',
  'completed',
  'cancelled',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export interface IOrder {
  _id: Types.ObjectId;
  customerName: string;
  customerPhone: string;
  // Set from the token; missing on orders created before this field existed
  customer?: Types.ObjectId;
  restaurant: Types.ObjectId;
  items: IOrderItem[];
  // Assigned after the order is created
  driver?: Types.ObjectId;
  status: OrderStatus;
  total: number;
}

const orderSchema = new mongoose.Schema<IOrder>({
  customerName: {
    type: String,
    required: true,
  },
  customerPhone: {
    type: String,
    required: true,
  },
  // The signed-in account that placed the order. The server sets it from the token,
  // never from the request body. Orders created before this field existed have no value.
  customer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    index: true,
  },
  restaurant: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Restaurant',
    required: true,
  },
  items: {
    type: [OrderItem.schema],
    validate: [
      (items: IOrderItem[]) => items.length > 0,
      'Order must have at least one item',
    ],
  },
  // Not required: a driver is assigned after the order is created
  driver: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Driver',
  },
  status: {
    type: String,
    enum: ORDER_STATUSES,
    default: 'pending',
  },
  // Calculated by the server from the menu prices when the order is created
  total: {
    type: Number,
    required: true,
    min: 0,
  },
},{ timestamps: true },);
orderSchema.plugin(mongoosePaginate);

export const Order = mongoose.model<IOrder, PaginateModel<IOrder>>('Order', orderSchema);
