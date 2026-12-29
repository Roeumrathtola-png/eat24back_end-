import mongoose, { type PaginateModel, type Types } from 'mongoose';
import mongoosePaginate from 'mongoose-paginate-v2';
import { ROLES } from '../Config/permission.js';
import { isValidEmail } from '../utils/helper.js';

export interface IUser {
  _id: Types.ObjectId;
  name: string;
  email: string;
  // select: false in the schema, so it is only present when a query asks for it
  passwordHash?: string;
  role: string;
  createdAt?: Date;
  updatedAt?: Date;
  __v?: number;
}

const userSchema = new mongoose.Schema<IUser>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      validate: {
        validator: isValidEmail,
        message: 'Email is not valid',
      },
    },
    // Not required: accounts made with a social login (bonus B) have no password
    passwordHash: {
      type: String,
      select: false,
    },
    role: {
      type: String,
      enum: ROLES,
      required: true,
      default: 'customer',
    },
  },
  {
    timestamps: true,
    // The hash must never leave the server, whichever way the user is converted
    toJSON: {
      transform: (doc, ret) => {
        delete ret.passwordHash;
        return ret;
      },
    },
    toObject: {
      transform: (doc, ret) => {
        delete ret.passwordHash;
        return ret;
      },
    },
  },
);
userSchema.plugin(mongoosePaginate);

export const User = mongoose.model<IUser, PaginateModel<IUser>>('User', userSchema);
