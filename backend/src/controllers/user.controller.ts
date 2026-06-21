import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import { User } from '../models/User.model';
import { Team } from '../models/Team.model';
import { createError } from '../middleware/error.middleware';
import bcrypt from 'bcryptjs';
import { createAuditLog } from '../utils/auditLog';

export const getUsers = async (req: AuthRequest, res: Response): Promise<void> => {
  const { role, teamId, page = '1', limit = '20', search, excludeCustomers, sort, order } = req.query as Record<string, string>;
  const skip = (parseInt(page) - 1) * parseInt(limit);

  const filter: Record<string, unknown> = {};
  if (role) {
    filter.role = role;
  } else if (excludeCustomers === 'true') {
    filter.role = { $ne: 'customer' };
  }
  
  if (teamId) filter.teamId = teamId;
  if (search) filter.name = { $regex: search, $options: 'i' };

  let sortObj: Record<string, any> = { createdAt: -1 };
  if (sort) {
    sortObj = { [sort]: order === 'desc' ? -1 : 1 };
  }

  const [users, total] = await Promise.all([
    User.find(filter)
      .select('-passwordHash')
      .populate('teamId', 'name slug')
      .skip(skip)
      .limit(parseInt(limit))
      .sort(sortObj),
    User.countDocuments(filter),
  ]);

  res.json({ success: true, data: users, total, page: parseInt(page), limit: parseInt(limit) });
};

export const getUserById = async (req: AuthRequest, res: Response): Promise<void> => {
  const user = await User.findById(req.params.id).select('-passwordHash').populate('teamId', 'name slug');
  if (!user) throw createError('User not found', 404);
  res.json({ success: true, data: user });
};

export const createUser = async (req: AuthRequest, res: Response): Promise<void> => {
  const { name, email, password, role, teamId, phone, dob, staffCode } = req.body;

  const existing = await User.findOne({ email });
  if (existing) throw createError('Email already registered', 409);

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await User.create({ name, email, passwordHash, role, teamId: teamId || undefined, phone, dob, staffCode });

  if (teamId) {
    await Team.findByIdAndUpdate(teamId, { $addToSet: { agents: user._id } });
  }

  await createAuditLog(req.user!.userId, 'user_created', 'user', user._id.toString(), undefined, { name, email, role });

  res.status(201).json({ success: true, data: { ...user.toObject(), passwordHash: undefined } });
};

export const updateUser = async (req: AuthRequest, res: Response): Promise<void> => {
  const { name, role, teamId, isActive, avatar, phone, dob, staffCode } = req.body;

  const before = await User.findById(req.params.id).select('-passwordHash').lean();
  if (!before) throw createError('User not found', 404);

  const targetTeamId = teamId === '' || teamId === null ? undefined : teamId;

  const updated = await User.findByIdAndUpdate(
    req.params.id,
    { name, role, teamId: targetTeamId, isActive, avatar, phone, dob, staffCode },
    { new: true, runValidators: true }
  ).select('-passwordHash');

  if (!targetTeamId) {
    await User.findByIdAndUpdate(req.params.id, { $unset: { teamId: '' } });
  }

  // sync team membership
  const beforeTeamIdStr = before.teamId?.toString();
  const targetTeamIdStr = targetTeamId?.toString();

  if (targetTeamIdStr !== beforeTeamIdStr) {
    if (beforeTeamIdStr) {
      await Team.findByIdAndUpdate(beforeTeamIdStr, { $pull: { agents: req.params.id } });
    }
    if (targetTeamIdStr) {
      await Team.findByIdAndUpdate(targetTeamIdStr, { $addToSet: { agents: req.params.id } });
    }
  }

  // If role is no longer manager or team changed, remove from managerId in teams
  if (before.role === 'manager' && (role !== 'manager' || targetTeamIdStr !== beforeTeamIdStr)) {
    await Team.updateMany({ managerId: req.params.id }, { $unset: { managerId: '' } });
  }

  await createAuditLog(req.user!.userId, 'user_updated', 'user', req.params.id, before as unknown as Record<string, unknown>, updated?.toObject() as unknown as Record<string, unknown>);

  res.json({ success: true, data: updated });
};

export const updateMe = async (req: AuthRequest, res: Response): Promise<void> => {
  const { name, phone, avatar } = req.body;
  
  const before = await User.findById(req.user!.userId).select('-passwordHash').lean();
  if (!before) throw createError('User not found', 404);

  const updated = await User.findByIdAndUpdate(
    req.user!.userId,
    { name, phone, avatar },
    { new: true, runValidators: true }
  ).select('-passwordHash');

  await createAuditLog(req.user!.userId, 'user_updated', 'user', req.user!.userId, before as unknown as Record<string, unknown>, updated?.toObject() as unknown as Record<string, unknown>);

  res.json({ success: true, data: updated });
};

export const deleteUser = async (req: AuthRequest, res: Response): Promise<void> => {
  const user = await User.findById(req.params.id);
  if (!user) throw createError('User not found', 404);
  await user.deleteOne();
  await createAuditLog(req.user!.userId, 'user_deleted', 'user', req.params.id);
  res.json({ success: true, message: 'User deleted' });
};
