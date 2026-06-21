import { Server, Socket } from 'socket.io';
import { Server as HttpServer } from 'http';
import { verifyAccessToken } from '../utils/jwt';
import { User } from '../models/User.model';
import { env } from '../config/env';

let io: Server;

export const initSocket = (httpServer: HttpServer): Server => {
  io = new Server(httpServer, {
    cors: {
      origin: [env.CLIENT_URL, /^http:\/\/localhost:\d+$/],
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    const token = socket.handshake.auth.token;
    if (!token) return next(new Error('Authentication required'));

    try {
      const payload = verifyAccessToken(token);
      const user = await User.findById(payload.userId).select('_id name role avatar');
      if (!user) return next(new Error('User not found'));

      (socket as Socket & { user: typeof user }).user = user;
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket: Socket & { user?: { _id: { toString(): string }; name: string; role: string; avatar?: string } }) => {
    if (!socket.user) return;

    const userId = socket.user._id.toString();
    console.log(`🔌 Socket connected: ${socket.user.name} (${socket.user.role})`);

    // Join personal room for targeted notifications
    socket.join(`user:${userId}`);

    // Update lastSeen
    User.findByIdAndUpdate(userId, { lastSeen: new Date() }).exec();

    // Join a ticket room
    socket.on('ticket:join', (ticketId: string) => {
      socket.join(`ticket:${ticketId}`);
      socket.to(`ticket:${ticketId}`).emit('presence:join', {
        userId,
        name: socket.user!.name,
        avatar: socket.user!.avatar,
      });
    });

    // Leave a ticket room
    socket.on('ticket:leave', (ticketId: string) => {
      socket.leave(`ticket:${ticketId}`);
      socket.to(`ticket:${ticketId}`).emit('presence:leave', { userId });
    });

    // Typing indicators
    socket.on('typing:start', (ticketId: string) => {
      socket.to(`ticket:${ticketId}`).emit('typing:start', {
        userId,
        name: socket.user!.name,
      });
    });

    socket.on('typing:stop', (ticketId: string) => {
      socket.to(`ticket:${ticketId}`).emit('typing:stop', { userId });
    });

    socket.on('disconnect', () => {
      console.log(`🔌 Socket disconnected: ${socket.user?.name}`);
      User.findByIdAndUpdate(userId, { lastSeen: new Date() }).exec();
    });
  });

  return io;
};

export const getIO = (): Server => {
  if (!io) throw new Error('Socket.IO not initialized');
  return io;
};
