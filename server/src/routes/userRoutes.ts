import { Router } from 'express';
import { updateProfile } from '../controllers/userController';
import { authenticateToken } from '../middleware/authMiddleware';
import { imageUpload } from '../middleware/imageUpload';
import { changeAvatar } from '../controllers/avatarController';

const router = Router();
router.patch('/me', authenticateToken, updateProfile);
router.put('/me/avatar', authenticateToken, imageUpload, changeAvatar);
router.delete('/me/avatar', authenticateToken, changeAvatar);

export default router;
