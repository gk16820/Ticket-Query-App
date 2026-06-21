import { Router } from 'express';
import {
  getTickets, getTicketById, createTicket, updateTicket,
  addInternalNote, deleteTicket, getTicketStats, getTicketActivity
} from '../controllers/ticket.controller';
import { getMessages, sendMessage } from '../controllers/message.controller';
import { authenticate, authorize } from '../middleware/auth.middleware';

const router = Router();

router.use(authenticate);

router.get('/stats', getTicketStats);
router.get('/', getTickets);
router.post('/', createTicket);
router.get('/:id', getTicketById);
router.patch('/:id', updateTicket);

router.post('/:id/notes', authorize('agent', 'manager', 'admin'), addInternalNote);
router.delete('/:id', authorize('admin'), deleteTicket);

// Messages & Activity (nested under tickets)
router.get('/:id/activity', getTicketActivity);
router.get('/:ticketId/messages', getMessages);
router.post('/:ticketId/messages', sendMessage);

export default router;
