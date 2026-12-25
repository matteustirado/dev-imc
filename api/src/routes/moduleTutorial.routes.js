import { Router } from 'express';
import prisma from '../config/db.js';
import { sensitiveLookupLimiter } from '../middlewares/rateLimitMiddleware.js';
import { createTutorialService } from '../services/moduleTutorial.service.js';

const router = Router();
router.use(sensitiveLookupLimiter);
const tutorial = () => createTutorialService(prisma);

function action(handler, bodyKeys = []) {
  return async (req, res, next) => {
    try {
      if (Object.keys(req.body || {}).some(key => !bodyKeys.includes(key))) return res.status(400).json({ error: 'Parâmetros inválidos.' });
      // The expected account is a race guard, never the authority for querying another account.
      const expected = req.get('X-Vortice-Tutorial-Account');
      if (expected && expected !== req.user.id) return res.status(409).json({ error: 'A sessão mudou.' });
      res.json(await handler(tutorial(), req));
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      next(error);
    }
  };
}

router.get('/', action((service, req) => service.list(req.user)));
router.post('/:moduleKey/start', action((service, req) => service.claim(req.user, req.params.moduleKey)));
router.post('/:moduleKey/finish', action((service, req) => service.finish(req.user, req.params.moduleKey, req.body?.disposition), ['disposition']));
router.post('/:moduleKey/replay', action((service, req) => service.replay(req.user, req.params.moduleKey)));
export default router;
