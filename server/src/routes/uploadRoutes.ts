import { Router } from 'express';
import { imageUpload } from '../middleware/imageUpload';
import { uploadImage } from '../controllers/uploadController';
import { authenticateToken } from '../middleware/authMiddleware';

const router = Router();

router.post('/', authenticateToken, imageUpload, uploadImage);

export default router;
