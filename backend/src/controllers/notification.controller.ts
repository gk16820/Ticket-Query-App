import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import { Notification } from '../models/Notification.model';

export const getNotifications = async (req: AuthRequest, res: Response): Promise<void> => {
  const { page = '1', limit = '20' } = req.query as Record<string, string>;
  const skip = (parseInt(page) - 1) * parseInt(limit);

  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find({ userId: req.user!.userId })
      .populate('ticketId', 'title status')
      .skip(skip)
      .limit(parseInt(limit))
      .sort({ createdAt: -1 }),
    Notification.countDocuments({ userId: req.user!.userId }),
    Notification.countDocuments({ userId: req.user!.userId, isRead: false }),
  ]);

  res.json({ success: true, data: notifications, total, unreadCount, page: parseInt(page) });
};

export const markAsRead = async (req: AuthRequest, res: Response): Promise<void> => {
  await Notification.findOneAndUpdate(
    { _id: req.params.id, userId: req.user!.userId },
    { isRead: true }
  );
  res.json({ success: true, message: 'Marked as read' });
};

export const markAllAsRead = async (req: AuthRequest, res: Response): Promise<void> => {
  await Notification.updateMany({ userId: req.user!.userId, isRead: false }, { isRead: true });
  res.json({ success: true, message: 'All marked as read' });
};
