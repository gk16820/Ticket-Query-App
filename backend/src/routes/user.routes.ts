import { Router } from 'express';
import { getUsers, getUserById, createUser, updateUser, deleteUser, updateMe } from '../controllers/user.controller';
import { authenticate, authorize } from '../middleware/auth.middleware';

const router = Router();

router.use(authenticate);

router.get('/', authorize('admin', 'manager'), getUsers);
router.patch('/me', updateMe);
router.get('/:id', getUserById);
router.post('/', authorize('admin'), createUser);
router.patch('/:id', authorize('admin'), updateUser);
router.delete('/:id', authorize('admin'), deleteUser);

export default router;
