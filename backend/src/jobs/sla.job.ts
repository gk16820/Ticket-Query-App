import cron from 'node-cron';
import { Ticket } from '../models/Ticket.model';
import { Notification } from '../models/Notification.model';
import { User } from '../models/User.model';
import { getIO } from '../socket/socket';
import { sendEmail, getSlaBreachTemplate } from '../utils/email.service';

// Run every hour — escalate SLA-breached tickets
export const startSLAJob = (): void => {
  cron.schedule('0 * * * *', async () => {
    console.log('⏰ [SLA Job] Checking for SLA breaches...');

    try {
      const breachedTickets = await Ticket.find({
        status: { $nin: ['resolved', 'closed', 'escalated'] },
        slaDeadline: { $lt: new Date() },
      }).populate('customerId', 'name').populate('teamId', 'name');

      for (const ticket of breachedTickets) {
        await Ticket.findByIdAndUpdate(ticket._id, {
          status: 'escalated',
          escalatedAt: new Date(),
        });

        // Notify admins and managers
        const admins = await User.find({ role: { $in: ['admin', 'manager'] } });
        for (const admin of admins) {
          const notif = await Notification.create({
            userId: admin._id,
            type: 'ticket_escalated',
            title: '⚠️ SLA Breach — Auto Escalated',
            body: `Ticket "${ticket.title}" has breached its SLA and has been auto-escalated.`,
            ticketId: ticket._id,
          });

          try {
            const io = getIO();
            io.to(`user:${admin._id.toString()}`).emit('notification:new', notif);
            io.emit('ticket:updated', { _id: ticket._id, status: 'escalated' });
          } catch { /* Socket may not be initialized yet */ }
          
          await sendEmail(admin.email, 'SLA Breach Alert', getSlaBreachTemplate(ticket.title, ticket.ticketNumber));
        }

        console.log(`⚠️ [SLA Job] Auto-escalated ticket: ${ticket.title}`);
      }

      console.log(`✅ [SLA Job] Processed ${breachedTickets.length} SLA breach(es)`);
    } catch (err) {
      console.error('[SLA Job] Error:', err);
    }
  });

  console.log('✅ SLA cron job started (runs every hour)');
};
