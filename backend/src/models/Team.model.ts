import mongoose, { Document, Schema } from 'mongoose';

export interface ITeam extends Document {
  name: string;
  slug: string;
  description: string;
  agents: mongoose.Types.ObjectId[];
  managerId?: mongoose.Types.ObjectId;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const TeamSchema = new Schema<ITeam>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, default: '' },
    agents: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    managerId: { type: Schema.Types.ObjectId, ref: 'User' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);


export const Team = mongoose.model<ITeam>('Team', TeamSchema);
