import { Router } from 'express';
import { authenticateToken, requireModerator } from '../middleware/authMiddleware';
import { getUsers, setUserBan, deleteUser } from '../controllers/moderationController';

const router = Router();

router.use(authenticateToken, requireModerator);

router.get('/users', getUsers);
router.patch('/users/:id/ban', setUserBan);
router.delete('/users/:id', deleteUser);

export default router;