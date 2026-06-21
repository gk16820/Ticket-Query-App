import { Router } from 'express';
import {
  getTeams, getTeamById, createTeam, updateTeam,
  addAgentToTeam, removeAgentFromTeam, deleteTeam
} from '../controllers/team.controller';
import { authenticate, authorize } from '../middleware/auth.middleware';

const router = Router();

router.use(authenticate);

router.get('/', getTeams);
router.get('/:id', getTeamById);
router.post('/', authorize('admin'), createTeam);
router.patch('/:id', authorize('admin', 'manager'), updateTeam);
router.post('/:id/agents', authorize('admin', 'manager'), addAgentToTeam);
router.delete('/:id/agents/:agentId', authorize('admin', 'manager'), removeAgentFromTeam);
router.delete('/:id', authorize('admin'), deleteTeam);

export default router;
