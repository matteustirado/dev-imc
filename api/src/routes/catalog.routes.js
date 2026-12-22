import { Router } from 'express';
import { staffUploadLimiter } from '../middlewares/rateLimitMiddleware.js';
import {
  getCatalog,
  listCatalogCategories,
  saveProduct,
  toggleProductAvailability,
  deactivateProduct
} from '../controllers/catalog.controller.js';
import { requireAuth, requireRole } from '../middlewares/authMiddleware.js';

const router = Router();

const MANAGE_CATALOG_ROLES = ['SUPERVISOR', 'ADMIN', 'DEVELOPER'];

router.use(requireAuth);

router.get('/', getCatalog);
router.get('/categories', listCatalogCategories);
router.post('/', requireRole(MANAGE_CATALOG_ROLES), staffUploadLimiter, saveProduct);
router.patch('/:id/availability', requireRole(MANAGE_CATALOG_ROLES), toggleProductAvailability);
router.delete('/:id', requireRole(MANAGE_CATALOG_ROLES), deactivateProduct);

export default router;