import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import { Team } from '../models/Team.model';
import { User } from '../models/User.model';
import { createError } from '../middleware/error.middleware';
import { createAuditLog } from '../utils/auditLog';

export const getTeams = async (_req: AuthRequest, res: Response): Promise<void> => {
  const teams = await Team.find()
    .populate('agents', 'name email avatar role')
    .populate('managerId', 'name email avatar');
  res.json({ success: true, data: teams });
};

export const getTeamById = async (req: AuthRequest, res: Response): Promise<void> => {
  const team = await Team.findById(req.params.id)
    .populate('agents', 'name email avatar role lastSeen')
    .populate('managerId', 'name email avatar');
  if (!team) throw createError('Team not found', 404);
  res.json({ success: true, data: team });
};

export const createTeam = async (req: AuthRequest, res: Response): Promise<void> => {
  const { name, slug, description, managerId } = req.body;

  const existing = await Team.findOne({ slug });
  if (existing) throw createError('Team slug already exists', 409);

  const team = await Team.create({ name, slug, description, managerId });

  if (managerId) {
    await User.findByIdAndUpdate(managerId, { teamId: team._id });
  }

  await createAuditLog(req.user!.userId, 'team_created', 'team', team._id.toString(), undefined, { name, slug });

  res.status(201).json({ success: true, data: team });
};

export const updateTeam = async (req: AuthRequest, res: Response): Promise<void> => {
  const { name, description, managerId, isActive, agents } = req.body;

  const before = await Team.findById(req.params.id).lean();
  if (!before) throw createError('Team not found', 404);

  const targetManagerId = managerId === '' || managerId === null ? undefined : managerId;
  const updateFields: Record<string, any> = { name, description, isActive };
  
  if (req.body.hasOwnProperty('managerId')) {
    updateFields.managerId = targetManagerId;
  }
  if (agents && Array.isArray(agents)) {
    updateFields.agents = agents;
  }

  const updated = await Team.findByIdAndUpdate(
    req.params.id,
    updateFields,
    { new: true, runValidators: true }
  ).populate('agents', 'name email avatar role').populate('managerId', 'name email');

  if (req.body.hasOwnProperty('managerId')) {
    const beforeManagerIdStr = before.managerId?.toString();
    const targetManagerIdStr = targetManagerId?.toString();
    if (targetManagerIdStr !== beforeManagerIdStr) {
      if (targetManagerIdStr) {
        await User.findByIdAndUpdate(targetManagerIdStr, { teamId: req.params.id });
      }
    }
    if (!targetManagerId) {
      await Team.findByIdAndUpdate(req.params.id, { $unset: { managerId: '' } });
    }
  }

  if (agents && Array.isArray(agents)) {
    const beforeAgents = (before.agents || []).map(a => a.toString());
    const targetAgents = agents.map(a => a.toString());
    const removedAgents = beforeAgents.filter(a => !targetAgents.includes(a));
    const addedAgents = targetAgents.filter(a => !beforeAgents.includes(a));

    if (removedAgents.length > 0) {
      await User.updateMany({ _id: { $in: removedAgents } }, { $unset: { teamId: '' } });
    }
    if (addedAgents.length > 0) {
      await User.updateMany({ _id: { $in: addedAgents } }, { teamId: req.params.id });
    }
  }

  await createAuditLog(req.user!.userId, 'team_updated', 'team', req.params.id, before as Record<string, unknown>, updated?.toObject() as unknown as Record<string, unknown>);

  res.json({ success: true, data: updated });
};

export const addAgentToTeam = async (req: AuthRequest, res: Response): Promise<void> => {
  const { agentId } = req.body;
  const team = await Team.findById(req.params.id);
  if (!team) throw createError('Team not found', 404);

  const user = await User.findById(agentId);
  if (!user) throw createError('User not found', 404);

  await Team.findByIdAndUpdate(req.params.id, { $addToSet: { agents: agentId } });
  await User.findByIdAndUpdate(agentId, { teamId: req.params.id });

  res.json({ success: true, message: 'Agent added to team' });
};

export const removeAgentFromTeam = async (req: AuthRequest, res: Response): Promise<void> => {
  const { agentId } = req.params;
  await Team.findByIdAndUpdate(req.params.id, { $pull: { agents: agentId } });
  await User.findByIdAndUpdate(agentId, { $unset: { teamId: '' } });
  res.json({ success: true, message: 'Agent removed from team' });
};

export const deleteTeam = async (req: AuthRequest, res: Response): Promise<void> => {
  const team = await Team.findById(req.params.id);
  if (!team) throw createError('Team not found', 404);
  await team.deleteOne();
  await createAuditLog(req.user!.userId, 'team_deleted', 'team', req.params.id);
  res.json({ success: true, message: 'Team deleted' });
};
