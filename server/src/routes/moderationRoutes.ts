import { reportProduct, listReports, resolveReport } from '../controllers/reportController';
import { Router } from 'express';
import { authenticateToken, requireModerator } from '../middleware/authMiddleware';
import { getUsers, setUserBan, deleteUser } from '../controllers/moderationController';

const router = Router();

router.use(authenticateToken);
router.post('/reports', reportProduct);
router.use(requireModerator);
router.get('/reports', listReports);
router.patch('/reports/:id', resolveReport);

router.get('/users', getUsers);
router.patch('/users/:id/ban', setUserBan);
router.delete('/users/:id', deleteUser);

export default router;
