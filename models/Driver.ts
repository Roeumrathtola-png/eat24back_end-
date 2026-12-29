// TODO: write the schema and model for Driver.
// See Part 2 (Data models) on the assignment page.
import mongoose, { type PaginateModel, type Types } from 'mongoose';
import mongoosePaginate from 'mongoose-paginate-v2';
import { timeStamp } from 'node:console';

export interface IDriver {
  _id: Types.ObjectId;
  name: string;
  phone: string;
  vehicle: string;
  // Missing on drivers saved before this field existed (treated as available)
  isAvailable?: boolean;
}

const driverSchema = new mongoose.Schema<IDriver>(
  {
    name: {
      type: String,
      required: true,
    },
    phone: {
      type: String,
      required: true,
    },
    vehicle: {
      type: String,
      required: true,
    },
    // Set to false when the driver is given an order (PATCH /api/orders/:id/driver)
    isAvailable: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true },
);

driverSchema.plugin(mongoosePaginate);

export const Driver = mongoose.model<IDriver, PaginateModel<IDriver>>(
  'Driver',
  driverSchema,
);
