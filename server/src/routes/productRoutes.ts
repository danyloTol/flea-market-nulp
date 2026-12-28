import { Router } from 'express';
import {
  getProducts,
  getMyProducts,
  getProductById,
  createProduct,
  editProduct,
  updateProductStatus,
  deleteProduct,
} from '../controllers/productController';
import { authenticateToken } from '../middleware/authMiddleware';

const router = Router();

// /mine must precede /:id so it cannot be treated as a product ID.
router.get('/', getProducts);
router.get('/mine', authenticateToken, getMyProducts);
router.get('/:id', getProductById);

router.post('/', authenticateToken, createProduct);
router.patch('/:id', authenticateToken, editProduct);
router.patch('/:id/status', authenticateToken, updateProductStatus);
router.delete('/:id', authenticateToken, deleteProduct);

export default router;
