import { Response } from 'express';
import { Request } from 'express';
import bcrypt from 'bcryptjs';
import { User } from '../models/User.model';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../utils/jwt';
import { createError } from '../middleware/error.middleware';
import { z } from 'zod';

const registerSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Invalid email format'),
  password: z.string(),
    // .min(6, 'Password must be at least 6 characters')
    // .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    // .regex(/[0-9]/, 'Password must contain at least one number'),
  role: z.enum(['customer', 'agent', 'manager', 'admin']).default('customer')
});

export const register = async (req: Request, res: Response): Promise<void> => {
  const { name, email, password, role } = registerSchema.parse(req.body);

  const existing = await User.findOne({ email });
  if (existing) throw createError('Email already registered', 409);

  const userRole = role;

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await User.create({ name, email, passwordHash, role: userRole });

  const accessToken = signAccessToken({ userId: user._id.toString(), role: user.role });
  const refreshToken = signRefreshToken({ userId: user._id.toString(), role: user.role });

  res.status(201).json({
    success: true,
    data: {
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        avatar: user.avatar,
        teamId: user.teamId,
      },
      accessToken,
      refreshToken,
    },
  });
};

export const login = async (req: Request, res: Response): Promise<void> => {
  const { email, password } = req.body;

  const user = await User.findOne({ email });
  if (!user) throw createError('Invalid credentials', 401);
  if (!user.isActive) throw createError('Account is deactivated', 403);

  const isMatch = await bcrypt.compare(password, user.passwordHash);
  if (!isMatch) throw createError('Invalid credentials', 401);

  await User.findByIdAndUpdate(user._id, { lastSeen: new Date() });

  const accessToken = signAccessToken({ userId: user._id.toString(), role: user.role });
  const refreshToken = signRefreshToken({ userId: user._id.toString(), role: user.role });

  res.json({
    success: true,
    data: {
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        avatar: user.avatar,
        teamId: user.teamId,
      },
      accessToken,
      refreshToken,
    },
  });
};

export const refresh = async (req: Request, res: Response): Promise<void> => {
  const { refreshToken } = req.body;
  if (!refreshToken) throw createError('Refresh token required', 400);

  const payload = verifyRefreshToken(refreshToken);
  const user = await User.findById(payload.userId);
  if (!user || !user.isActive) throw createError('User not found', 401);

  const newAccessToken = signAccessToken({ userId: user._id.toString(), role: user.role });
  const newRefreshToken = signRefreshToken({ userId: user._id.toString(), role: user.role });

  res.json({ success: true, data: { accessToken: newAccessToken, refreshToken: newRefreshToken } });
};

export const getMe = async (req: Request & { user?: { userId: string; role: string } }, res: Response): Promise<void> => {
  const user = await User.findById(req.user?.userId).select('-passwordHash').populate('teamId', 'name slug');
  if (!user) throw createError('User not found', 404);
  res.json({ success: true, data: user });
};

export const logout = async (_req: Request, res: Response): Promise<void> => {
  res.json({ success: true, message: 'Logged out successfully' });
};
