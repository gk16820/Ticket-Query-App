import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import { Ticket, TicketStatus } from '../models/Ticket.model';
import { Notification } from '../models/Notification.model';
import { User } from '../models/User.model';
import { Counter } from '../models/Counter.model';
import { AuditLog } from '../models/AuditLog.model';
import { Message } from '../models/Message.model';
import { createError } from '../middleware/error.middleware';
import { createAuditLog } from '../utils/auditLog';
import { getIO } from '../socket/socket';
import { sendEmail, getTicketCreatedTemplate, getTicketAssignedTemplate, getStatusChangeTemplate } from '../utils/email.service';
import mongoose from 'mongoose';

// SLA deadline in hours by priority
const SLA_HOURS: Record<string, number> = {
  low: 72,
  medium: 24,
  high: 8,
  critical: 2,
};

const pushNotification = async (
  userId: string,
  type: string,
  title: string,
  body: string,
  ticketId: string
) => {
  const notif = await Notification.create({ userId, type, title, body, ticketId });
  const io = getIO();
  io.to(`user:${userId}`).emit('notification:new', notif);
};

export const getTickets = async (req: AuthRequest, res: Response): Promise<void> => {
  const { status, priority, teamId, assigneeId, search, page = '1', limit = '20' } = req.query as Record<string, string>;
  const skip = (parseInt(page) - 1) * parseInt(limit);

  const filter: Record<string, unknown> = {};

  // Role-based filtering
  if (req.user!.role === 'customer') {
    filter.customerId = new mongoose.Types.ObjectId(req.user!.userId);
  } else if (req.user!.role === 'agent') {
    const userDoc = await User.findById(req.user!.userId);
    filter.$or = [
      { assigneeId: new mongoose.Types.ObjectId(req.user!.userId) },
      ...(userDoc?.teamId ? [{ teamId: userDoc.teamId }] : [])
    ];
  } else if (req.user!.role === 'manager') {
    const userDoc = await User.findById(req.user!.userId);
    if (userDoc?.teamId) {
      filter.teamId = userDoc.teamId;
    } else {
      filter.teamId = new mongoose.Types.ObjectId();
    }
  }

  if (status) filter.status = status;
  if (priority) filter.priority = priority;
  if (teamId && req.user!.role !== 'agent' && req.user!.role !== 'manager') {
    filter.teamId = new mongoose.Types.ObjectId(teamId);
  }
  
  if (assigneeId === 'unassigned') {
    filter.assigneeId = null;
  } else if (assigneeId === 'assigned') {
    filter.assigneeId = { $ne: null };
  } else if (assigneeId) {
    filter.assigneeId = new mongoose.Types.ObjectId(assigneeId);
  }

  if (search) filter.title = { $regex: search, $options: 'i' };

  const [tickets, total] = await Promise.all([
    Ticket.find(filter)
      .populate('customerId', 'name email avatar')
      .populate('assigneeId', 'name email avatar')
      .populate('teamId', 'name slug')
      .skip(skip)
      .limit(parseInt(limit))
      .sort({ createdAt: -1 }),
    Ticket.countDocuments(filter),
  ]);

  res.json({ success: true, data: tickets, total, page: parseInt(page), limit: parseInt(limit) });
};

export const getTicketById = async (req: AuthRequest, res: Response): Promise<void> => {
  const ticket = await Ticket.findById(req.params.id)
    .populate('customerId', 'name email avatar')
    .populate('assigneeId', 'name email avatar')
    .populate('teamId', 'name slug')
    .populate('internalNotes.authorId', 'name email avatar role');

  if (!ticket) throw createError('Ticket not found', 404);

  // Customers can only view their own tickets
  if (req.user!.role === 'customer' && ticket.customerId._id.toString() !== req.user!.userId) {
    throw createError('Forbidden', 403);
  }

  res.json({ success: true, data: ticket });
};

export const createTicket = async (req: AuthRequest, res: Response): Promise<void> => {
  const { title, description, priority, category, tags, teamId } = req.body;

  const slaDeadline = new Date();
  slaDeadline.setHours(slaDeadline.getHours() + (SLA_HOURS[priority] || 24));

  const counter = await Counter.findByIdAndUpdate(
    'tickets',
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  const ticketNumber = 'T' + counter.seq.toString().padStart(4, '0');

  let targetTeamId = teamId;
  if (category) {
    const CATEGORY_TEAM_MAPPING: Record<string, string> = {
      'Sales': 'sales',
      'Tech support': 'technical',
      'Onboarding': 'onboarding',
      'Refund': 'refund',
      'Grievance': 'escalation',
      'Others': 'technical-support'
    };
    const slug = CATEGORY_TEAM_MAPPING[category];
    if (slug) {
      const Team = mongoose.model('Team');
      const team = await Team.findOne({ slug });
      if (team) {
        targetTeamId = team._id;
      } else {
        const teamByName = await Team.findOne({ name: { $regex: new RegExp(slug, 'i') } });
        if (teamByName) {
          targetTeamId = teamByName._id;
        }
      }
    }
  }

  const ticket = await Ticket.create({
    ticketNumber,
    title,
    description,
    priority: priority || 'medium',
    category: category || 'general',
    tags: tags || [],
    teamId: targetTeamId,
    customerId: req.user!.userId,
    slaDeadline,
  });

  const populated = await Ticket.findById(ticket._id)
    .populate('customerId', 'name email avatar')
    .populate('teamId', 'name slug');

  // Notify team managers if team assigned
  if (teamId) {
    const managers = await User.find({ teamId, role: { $in: ['manager', 'admin'] } });
    for (const m of managers) {
      await pushNotification(
        m._id.toString(),
        'ticket_created',
        'New Ticket',
        `New ticket: "${title}" has been submitted.`,
        ticket._id.toString()
      );
      await sendEmail(m.email, 'New Ticket Submitted', getTicketCreatedTemplate(title, ticketNumber));
    }
  }

  const io = getIO();
  io.emit('ticket:created', populated);

  await createAuditLog(req.user!.userId, 'ticket_created', 'ticket', ticket._id.toString(), undefined, { title, priority });

  res.status(201).json({ success: true, data: populated });
};

export const updateTicket = async (req: AuthRequest, res: Response): Promise<void> => {
  const { status, priority, assigneeId, teamId, tags, category } = req.body;

  const ticket = await Ticket.findById(req.params.id);
  if (!ticket) throw createError('Ticket not found', 404);

  // Customers can only close their own tickets
  if (req.user!.role === 'customer') {
    if (ticket.customerId.toString() !== req.user!.userId) throw createError('Forbidden', 403);
    if (status && !['closed'].includes(status)) throw createError('Customers can only close tickets', 403);
  }

  const before = ticket.toObject();
  const updates: Record<string, unknown> = {};

  if (status) {
    updates.status = status;
    if (status === 'resolved') updates.resolvedAt = new Date();
    if (status === 'closed') updates.closedAt = new Date();
  }
  if (priority) updates.priority = priority;

  if (assigneeId !== undefined) {
    if (req.user!.role === 'agent') {
      if (assigneeId && assigneeId !== req.user!.userId) {
        throw createError('Agents can only assign tickets to themselves', 403);
      }
      if (!assigneeId && ticket.assigneeId?.toString() !== req.user!.userId) {
        throw createError('Agents can only drop tickets assigned to themselves', 403);
      }
    }
    updates.assigneeId = assigneeId || null;
  }

  if (teamId !== undefined) updates.teamId = teamId || null;
  if (tags) updates.tags = tags;
  if (category) updates.category = category;

  const updated = await Ticket.findByIdAndUpdate(req.params.id, updates, { new: true })
    .populate('customerId', 'name email avatar')
    .populate('assigneeId', 'name email avatar')
    .populate('teamId', 'name slug');

  // Notify if assigned
  if (assigneeId !== undefined && assigneeId !== before.assigneeId?.toString()) {
    if (assigneeId) {
      const assigneeData = await User.findById(assigneeId);
      if (assigneeData) {
        // Notify the new assignee
        await pushNotification(
          assigneeId,
          'ticket_assigned',
          'Ticket Assigned',
          `You have been assigned ticket: "${ticket.title}"`,
          ticket._id.toString()
        );
        await sendEmail(assigneeData.email, 'Ticket Assigned', getTicketAssignedTemplate(ticket.title, ticket.ticketNumber));
        
        // Notify the customer that their ticket was picked/reassigned
        await pushNotification(
          ticket.customerId.toString(),
          'ticket_updated',
          'Agent Assigned',
          `Your ticket "${ticket.title}" is now being handled by ${assigneeData.name}.`,
          ticket._id.toString()
        );
        const customerData = await User.findById(ticket.customerId);
        if (customerData) {
           await sendEmail(customerData.email, 'Agent Assigned', getStatusChangeTemplate(ticket.title, ticket.ticketNumber, `Assigned to ${assigneeData.name}`));
        }
      }
    } else {
      // Notify customer if ticket is dropped (optional but good for completeness if they care)
      await pushNotification(
        ticket.customerId.toString(),
        'ticket_updated',
        'Agent Unassigned',
        `Your ticket "${ticket.title}" is currently unassigned and waiting for an agent.`,
        ticket._id.toString()
      );
    }
  }

  // Notify customer on status change
  if (status && status !== before.status) {
    const customer = await User.findById(ticket.customerId);
    if (customer) {
      await pushNotification(
        ticket.customerId.toString(),
        'ticket_updated',
        'Ticket Updated',
        `Your ticket "${ticket.title}" status changed to ${status}.`,
        ticket._id.toString()
      );
      await sendEmail(customer.email, 'Ticket Status Updated', getStatusChangeTemplate(ticket.title, ticket.ticketNumber, status));
    }
  }

  const io = getIO();
  io.to(`ticket:${req.params.id}`).emit('ticket:updated', updated);

  await createAuditLog(
    req.user!.userId,
    'ticket_updated',
    'ticket',
    req.params.id,
    before as unknown as Record<string, unknown>,
    updates
  );

  res.json({ success: true, data: updated });
};

export const addInternalNote = async (req: AuthRequest, res: Response): Promise<void> => {
  if (req.user!.role === 'admin') {
    throw createError('Admins cannot add internal notes', 403);
  }

  const { body } = req.body;
  const ticket = await Ticket.findById(req.params.id);
  if (!ticket) throw createError('Ticket not found', 404);

  ticket.internalNotes.push({
    authorId: new mongoose.Types.ObjectId(req.user!.userId),
    body,
    createdAt: new Date(),
  });
  await ticket.save();

  const io = getIO();
  io.to(`ticket:${req.params.id}`).emit('ticket:note', {
    ticketId: req.params.id,
    note: ticket.internalNotes[ticket.internalNotes.length - 1],
  });

  res.json({ success: true, data: ticket.internalNotes });
};

export const deleteTicket = async (req: AuthRequest, res: Response): Promise<void> => {
  const ticket = await Ticket.findById(req.params.id);
  if (!ticket) throw createError('Ticket not found', 404);
  await ticket.deleteOne();
  await createAuditLog(req.user!.userId, 'ticket_deleted', 'ticket', req.params.id);
  res.json({ success: true, message: 'Ticket deleted' });
};

export const getTicketStats = async (req: AuthRequest, res: Response): Promise<void> => {
  const { teamId } = req.query as Record<string, string>;
  const filter: Record<string, unknown> = {};
  
  if (req.user!.role === 'customer') {
    filter.customerId = new mongoose.Types.ObjectId(req.user!.userId);
  } else if (teamId && req.user!.role === 'admin') {
    filter.teamId = new mongoose.Types.ObjectId(teamId);
  }

  const [byStatus, byPriority, byTeam] = await Promise.all([
    Ticket.aggregate([{ $match: filter }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    Ticket.aggregate([{ $match: filter }, { $group: { _id: '$priority', count: { $sum: 1 } } }]),
    Ticket.aggregate([
      { $match: filter },
      { $group: { _id: '$teamId', count: { $sum: 1 } } },
      { $lookup: { from: 'teams', localField: '_id', foreignField: '_id', as: 'team' } },
    ]),
  ]);

  res.json({ success: true, data: { byStatus, byPriority, byTeam } });
};

export const getTicketActivity = async (req: AuthRequest, res: Response): Promise<void> => {
  const ticketId = new mongoose.Types.ObjectId(req.params.id);
  
  // Get messages
  const messages = await Message.find({ ticketId }).populate('senderId', 'name email avatar role').lean();
  
  // Get audit logs
  const auditLogs = await AuditLog.find({ entityId: ticketId, entityType: 'ticket' })
    .populate('actorId', 'name email avatar role').lean();
    
  // Get ticket for internal notes
  const ticket = await Ticket.findById(ticketId).populate('internalNotes.authorId', 'name email avatar role').lean();
  let internalNotes = ticket?.internalNotes || [];
    
  // Filter out internal items if user is customer
  let finalMessages = messages;
  if (req.user!.role === 'customer') {
    finalMessages = messages.filter(m => !m.isInternal);
    internalNotes = []; // Customers don't see internal notes
  }

  // Interleave and sort by createdAt
  const activity = [
    ...finalMessages.map(m => ({ ...m, type: 'message' })),
    ...auditLogs.map(a => ({ ...a, type: 'audit' })),
    ...internalNotes.map(n => ({ ...n, type: 'internal_note' }))
  ].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  
  res.json({ success: true, data: activity });
};
