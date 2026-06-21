import { Router } from 'express';
import { getOverview, getTeamAnalytics, getAuditLogs } from '../controllers/analytics.controller';
import { authenticate, authorize } from '../middleware/auth.middleware';

const router = Router();

router.use(authenticate);

router.get('/overview', authorize('admin', 'manager'), getOverview);
router.get('/team/:teamId', authorize('admin', 'manager'), getTeamAnalytics);
router.get('/audit-logs', authorize('admin'), getAuditLogs);

export default router;
