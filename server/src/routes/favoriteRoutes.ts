import { Router } from 'express';
import { authenticateToken } from '../middleware/authMiddleware';
import { getFavorites, addFavorite, removeFavorite } from '../controllers/favoriteController';

const router = Router();

router.use(authenticateToken);
router.get('/', getFavorites);
router.post('/:productId', addFavorite);
router.delete('/:productId', removeFavorite);

export default router;
