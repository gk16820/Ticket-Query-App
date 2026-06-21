import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import { Message } from '../models/Message.model';
import { Ticket } from '../models/Ticket.model';
import { Notification } from '../models/Notification.model';
import { createError } from '../middleware/error.middleware';
import { getIO } from '../socket/socket';

export const getMessages = async (req: AuthRequest, res: Response): Promise<void> => {
  const ticket = await Ticket.findById(req.params.ticketId);
  if (!ticket) throw createError('Ticket not found', 404);

  // Customers can only view their own ticket messages
  if (req.user!.role === 'customer' && ticket.customerId.toString() !== req.user!.userId) {
    throw createError('Forbidden', 403);
  }

  // Internal messages hidden from customers
  const filter: Record<string, unknown> = { ticketId: req.params.ticketId };
  if (req.user!.role === 'customer') filter.isInternal = false;

  const messages = await Message.find(filter)
    .populate('senderId', 'name email avatar role')
    .sort({ createdAt: 1 });

  // Mark as read
  await Message.updateMany(
    { ticketId: req.params.ticketId, readBy: { $ne: req.user!.userId } },
    { $addToSet: { readBy: req.user!.userId } }
  );

  res.json({ success: true, data: messages });
};

export const sendMessage = async (req: AuthRequest, res: Response): Promise<void> => {
  const { body, isInternal } = req.body;
  
  if (req.user!.role === 'admin') {
    throw createError('Admins cannot send messages or chat with customers', 403);
  }

  const ticket = await Ticket.findById(req.params.ticketId);
  if (!ticket) throw createError('Ticket not found', 404);

  // Customers can only message on their own tickets and cannot send internal notes
  if (req.user!.role === 'customer') {
    if (ticket.customerId.toString() !== req.user!.userId) throw createError('Forbidden', 403);
    if (isInternal) throw createError('Customers cannot send internal messages', 403);
  }

  // Auto-update ticket status to in_progress when agent replies
  if (req.user!.role !== 'customer' && ticket.status === 'open') {
    await Ticket.findByIdAndUpdate(req.params.ticketId, { status: 'in_progress' });
  }

  const message = await Message.create({
    ticketId: req.params.ticketId,
    senderId: req.user!.userId,
    body,
    isInternal: isInternal || false,
    readBy: [req.user!.userId],
  });

  const populated = await Message.findById(message._id).populate('senderId', 'name email avatar role');

  // Notify the other party
  const io = getIO();
  io.to(`ticket:${req.params.ticketId}`).emit('ticket:message', populated);

  // Notify customer of agent reply
  if (req.user!.role !== 'customer' && !isInternal) {
    const notif = await Notification.create({
      userId: ticket.customerId,
      type: 'message_received',
      title: 'New Reply',
      body: `A support agent replied to your ticket "${ticket.title}".`,
      ticketId: ticket._id,
    });
    io.to(`user:${ticket.customerId.toString()}`).emit('notification:new', notif);
  }

  // Notify agent of customer reply
  if (req.user!.role === 'customer' && ticket.assigneeId) {
    const notif = await Notification.create({
      userId: ticket.assigneeId,
      type: 'message_received',
      title: 'Customer Replied',
      body: `Customer replied on ticket "${ticket.title}".`,
      ticketId: ticket._id,
    });
    io.to(`user:${ticket.assigneeId.toString()}`).emit('notification:new', notif);
  }

  res.status(201).json({ success: true, data: populated });
};
