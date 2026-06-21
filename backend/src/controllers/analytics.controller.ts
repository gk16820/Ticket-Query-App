import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import { Ticket } from '../models/Ticket.model';
import { User } from '../models/User.model';
import { AuditLog } from '../models/AuditLog.model';
import mongoose from 'mongoose';

export const getOverview = async (req: AuthRequest, res: Response): Promise<void> => {
  const { teamId } = req.query as Record<string, string>;
  const filter: Record<string, unknown> = {};
  
  if (req.user!.role === 'manager') {
    const user = await User.findById(req.user!.userId);
    if (user?.teamId) filter.teamId = user.teamId;
  } else if (teamId && req.user!.role === 'admin') {
    filter.teamId = new mongoose.Types.ObjectId(teamId);
  }

  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const [
    totalTickets,
    byStatus,
    byPriority,
    resolvedTickets,
    slaBreached,
    volumeOverTime,
    topAgents,
  ] = await Promise.all([
    Ticket.countDocuments(filter),
    Ticket.aggregate([{ $match: filter }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    Ticket.aggregate([{ $match: filter }, { $group: { _id: '$priority', count: { $sum: 1 } } }]),
    Ticket.find({ ...filter, status: { $in: ['resolved', 'closed'] }, resolvedAt: { $ne: null } }).select('createdAt resolvedAt'),
    Ticket.countDocuments({ ...filter, slaDeadline: { $lt: new Date() }, status: { $nin: ['resolved', 'closed'] } }),
    Ticket.aggregate([
      { $match: { ...filter, createdAt: { $gte: thirtyDaysAgo } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Ticket.aggregate([
      { $match: { ...filter, assigneeId: { $ne: null }, status: { $in: ['resolved', 'closed'] } } },
      { $group: { _id: '$assigneeId', resolved: { $sum: 1 } } },
      { $sort: { resolved: -1 } },
      { $limit: 5 },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'agent' } },
      { $unwind: '$agent' },
      { $project: { resolved: 1, 'agent.name': 1, 'agent.email': 1, 'agent.avatar': 1 } },
    ]),
  ]);

  const avgResolutionMs = resolvedTickets.length > 0
    ? resolvedTickets.reduce((acc, t) => {
        return acc + (t.resolvedAt!.getTime() - t.createdAt.getTime());
      }, 0) / resolvedTickets.length
    : 0;
  const avgResolutionHours = Math.round(avgResolutionMs / (1000 * 60 * 60));

  const slaCompliance = totalTickets > 0 ? Math.round(((totalTickets - slaBreached) / totalTickets) * 100) : 100;

  res.json({
    success: true,
    data: {
      totalTickets,
      byStatus,
      byPriority,
      avgResolutionHours,
      slaBreached,
      slaCompliance,
      volumeOverTime,
      topAgents,
    },
  });
};

export const getTeamAnalytics = async (req: AuthRequest, res: Response): Promise<void> => {
  const { teamId } = req.params;
  const filter = { teamId: new mongoose.Types.ObjectId(teamId) };

  const [byStatus, byPriority, agents] = await Promise.all([
    Ticket.aggregate([{ $match: filter }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    Ticket.aggregate([{ $match: filter }, { $group: { _id: '$priority', count: { $sum: 1 } } }]),
    Ticket.aggregate([
      { $match: filter },
      { $group: { _id: '$assigneeId', total: { $sum: 1 } } },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'agent' } },
      { $unwind: { path: '$agent', preserveNullAndEmptyArrays: true } },
    ]),
  ]);

  res.json({ success: true, data: { byStatus, byPriority, agents } });
};

export const getAuditLogs = async (req: AuthRequest, res: Response): Promise<void> => {
  const { page = '1', limit = '50', entityType } = req.query as Record<string, string>;
  const skip = (parseInt(page) - 1) * parseInt(limit);

  const filter: Record<string, unknown> = {};
  if (entityType) filter.entityType = entityType;

  const [logs, total] = await Promise.all([
    AuditLog.find(filter)
      .populate('actorId', 'name email role')
      .skip(skip)
      .limit(parseInt(limit))
      .sort({ createdAt: -1 }),
    AuditLog.countDocuments(filter),
  ]);

  res.json({ success: true, data: logs, total, page: parseInt(page) });
};
