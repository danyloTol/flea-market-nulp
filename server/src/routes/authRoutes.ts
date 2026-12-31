import { Router } from 'express';
import { forgotPassword, resetPassword } from '../controllers/recoveryController';
import { register, login, getMe, refresh, logout } from '../controllers/authController';
import { authenticateToken } from '../middleware/authMiddleware';

const router = Router();

router.post('/register', register);
router.post('/login', login);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);
router.post('/refresh', refresh);
router.post('/logout', logout);

router.get('/me', authenticateToken, getMe);

export default router;
