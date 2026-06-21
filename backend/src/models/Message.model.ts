import mongoose, { Document, Schema } from 'mongoose';

export interface IMessage extends Document {
  ticketId: mongoose.Types.ObjectId;
  senderId: mongoose.Types.ObjectId;
  body: string;
  isInternal: boolean;
  attachments: { url: string; name: string }[];
  readBy: mongoose.Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const MessageSchema = new Schema<IMessage>(
  {
    ticketId: { type: Schema.Types.ObjectId, ref: 'Ticket', required: true },
    senderId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    body: { type: String, required: true },
    isInternal: { type: Boolean, default: false },
    attachments: [
      {
        url: { type: String },
        name: { type: String },
      },
    ],
    readBy: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true }
);

MessageSchema.index({ ticketId: 1, createdAt: 1 });

export const Message = mongoose.model<IMessage>('Message', MessageSchema);
