import { Router } from 'express';
import { updateProfile } from '../controllers/userController';
import { authenticateToken } from '../middleware/authMiddleware';
import { imageUpload } from '../middleware/imageUpload';
import { changeAvatar } from '../controllers/avatarController';
import { changePassword } from '../controllers/accountController';

const router = Router();
router.patch('/me', authenticateToken, updateProfile);
router.patch('/me/password', authenticateToken, changePassword);
router.put('/me/avatar', authenticateToken, imageUpload, changeAvatar);
router.delete('/me/avatar', authenticateToken, changeAvatar);

export default router;
