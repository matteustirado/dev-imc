import { Router } from 'express';
import {
  listSuggestions,
  updateSuggestion,
  deleteSuggestion
} from '../../controllers/dj/suggestions.controller.js';
import { requireRole } from '../../middlewares/authMiddleware.js';

const router = Router();

router.use(requireRole(['DJ', 'ADMIN', 'DEVELOPER']));

router.get('/', listSuggestions);
router.patch('/:id', updateSuggestion);
router.delete('/:id', deleteSuggestion);

export default router;
