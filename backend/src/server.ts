import http from 'http';
import app from './app';
import { connectDB } from './config/db';
import { env } from './config/env';
import { initSocket } from './socket/socket';
import { startSLAJob } from './jobs/sla.job';

const main = async () => {
  await connectDB();

  const httpServer = http.createServer(app);
  initSocket(httpServer);
  startSLAJob();

  httpServer.listen(env.PORT, () => {
    console.log(`\n🚀 Server running on http://localhost:${env.PORT}`);
    console.log(`📡 Socket.IO enabled`);
    console.log(`🌍 Environment: ${env.NODE_ENV}`);
    console.log(`🗄️  MongoDB: ${env.MONGODB_URI}\n`);
  });
};

main().catch((err) => {
  console.error('💥 Fatal startup error:', err);
  process.exit(1);
});
