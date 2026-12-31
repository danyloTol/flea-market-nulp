import { getSeller } from '../controllers/sellerController';
import { Router } from 'express';
import { updateProfile } from '../controllers/userController';
import { authenticateToken } from '../middleware/authMiddleware';
import { imageUpload } from '../middleware/imageUpload';
import { changeAvatar } from '../controllers/avatarController';
import { changePassword, deleteAccount } from '../controllers/accountController';

const router = Router();
router.patch('/me', authenticateToken, updateProfile);
router.delete('/me', authenticateToken, deleteAccount);
router.patch('/me/password', authenticateToken, changePassword);
router.put('/me/avatar', authenticateToken, imageUpload, changeAvatar);
router.delete('/me/avatar', authenticateToken, changeAvatar);

router.get('/:id', getSeller);
export default router;
