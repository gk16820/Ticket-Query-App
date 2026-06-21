import { AuditLog } from '../models/AuditLog.model';
import mongoose from 'mongoose';

export const createAuditLog = async (
  actorId: string,
  action: string,
  entityType: 'ticket' | 'user' | 'team' | 'message',
  entityId: string,
  before?: Record<string, unknown>,
  after?: Record<string, unknown>
): Promise<void> => {
  try {
    const user = await mongoose.model('User').findById(actorId).select('role');
    if (user && user.role === 'customer') {
      return;
    }

    await AuditLog.create({
      actorId: new mongoose.Types.ObjectId(actorId),
      action,
      entityType,
      entityId: new mongoose.Types.ObjectId(entityId),
      before,
      after,
    });
  } catch (err) {
    console.error('AuditLog creation failed:', err);
  }
};
