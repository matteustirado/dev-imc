import { Router } from 'express';
import { openShift, getCurrentShift } from '../controllers/shift.controller.js';
import { requireAuth } from '../middlewares/authMiddleware.js';

const router = Router();

// Todas as rotas de turno exigem que o usuário esteja logado (cookie válido)
router.post('/open', requireAuth, openShift);
router.get('/current', requireAuth, getCurrentShift);

export default router;