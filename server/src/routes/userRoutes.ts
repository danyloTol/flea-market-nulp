import { Router } from 'express';
import { updateProfile } from '../controllers/userController';
import { authenticateToken } from '../middleware/authMiddleware';

const router = Router();
router.patch('/me', authenticateToken, updateProfile);

export default router;
