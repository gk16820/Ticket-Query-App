import mongoose, { Document, Schema } from 'mongoose';

export type UserRole = 'customer' | 'agent' | 'manager' | 'admin' | 'general_manager';

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  phone?: string;
  dob?: Date;
  staffCode?: string;
  teamId?: mongoose.Types.ObjectId;
  avatar?: string;
  isActive: boolean;
  lastSeen: Date;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: {
      type: String,
      enum: ['customer', 'agent', 'manager', 'admin', 'general_manager'],
      default: 'customer',
    },
    phone: { type: String, trim: true },
    dob: { type: Date },
    staffCode: { type: String, trim: true },
    teamId: { type: Schema.Types.ObjectId, ref: 'Team' },
    avatar: { type: String },
    isActive: { type: Boolean, default: true },
    lastSeen: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

UserSchema.index({ role: 1 });
UserSchema.index({ teamId: 1 });

export const User = mongoose.model<IUser>('User', UserSchema);
