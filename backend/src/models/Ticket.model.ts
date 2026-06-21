import mongoose, { Document, Schema } from 'mongoose';

export type TicketStatus = 'open' | 'in_progress' | 'pending' | 'resolved' | 'closed';
export type TicketPriority = 'low' | 'medium' | 'high' | 'critical';

export interface IAttachment {
  url: string;
  name: string;
  size: number;
  mimeType: string;
}

export interface IInternalNote {
  authorId: mongoose.Types.ObjectId;
  body: string;
  createdAt: Date;
}

export interface ITicket extends Document {
  ticketNumber: string;
  title: string;
  description: string;
  status: TicketStatus;
  priority: TicketPriority;
  category: string;
  customerId: mongoose.Types.ObjectId;
  assigneeId?: mongoose.Types.ObjectId;
  teamId?: mongoose.Types.ObjectId;
  tags: string[];
  attachments: IAttachment[];
  internalNotes: IInternalNote[];
  slaDeadline?: Date;
  escalatedAt?: Date;
  resolvedAt?: Date;
  closedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const AttachmentSchema = new Schema<IAttachment>({
  url: { type: String, required: true },
  name: { type: String, required: true },
  size: { type: Number, default: 0 },
  mimeType: { type: String, default: 'application/octet-stream' },
});

const InternalNoteSchema = new Schema<IInternalNote>({
  authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  body: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
});

const TicketSchema = new Schema<ITicket>(
  {
    ticketNumber: { type: String, unique: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    status: {
      type: String,
      enum: ['open', 'in_progress', 'pending', 'resolved', 'closed'],
      default: 'open',
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium',
    },
    category: { type: String, default: 'general' },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    assigneeId: { type: Schema.Types.ObjectId, ref: 'User' },
    teamId: { type: Schema.Types.ObjectId, ref: 'Team' },
    tags: [{ type: String }],
    attachments: [AttachmentSchema],
    internalNotes: [InternalNoteSchema],
    slaDeadline: { type: Date },
    escalatedAt: { type: Date },
    resolvedAt: { type: Date },
    closedAt: { type: Date },
  },
  { timestamps: true }
);

TicketSchema.index({ customerId: 1 });
TicketSchema.index({ assigneeId: 1 });
TicketSchema.index({ teamId: 1 });
TicketSchema.index({ status: 1 });
TicketSchema.index({ priority: 1 });
TicketSchema.index({ createdAt: -1 });

export const Ticket = mongoose.model<ITicket>('Ticket', TicketSchema);
