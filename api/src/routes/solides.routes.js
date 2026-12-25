import { Router } from 'express';
import { requireAuth, requireRole, noStoreCache } from '../middlewares/authMiddleware.js';
import { createOperationLimiter } from '../middlewares/rateLimitMiddleware.js';
import {
  solidesWebPunchState, solidesWebPunchSubmit, solidesWebPunchForget, solidesStatus, mySolidesStatus, solidesMyProfiler, solidesMySchedule, solidesMyScheduleChanges, solidesManagedSchedule, solidesJourneyReport, solidesMyHistory, solidesMyBalance, solidesMyAdjustments, solidesMyRequestReasons, solidesMyRequestSubmit, solidesAdjustmentTargets, solidesManagedHistory, solidesManagedBalance, solidesManagedAdjustments, solidesGestaoConnection, solidesDPConnection,
  solidesCollaborators, solidesDPLinkPreview, solidesDPLinkApprove, solidesDPLinkRevoke, solidesDPDirectory, solidesDPCatalog, solidesListLinks, solidesApproveLink, solidesRevokeLink,
  solidesGestaoCatalog, solidesGestaoProfile, solidesGestaoProfileApprove, solidesGestaoInsights, solidesCatalogReview, solidesCatalogCreate, solidesCatalogEdit, solidesPeopleRecords, solidesGestaoCatalogWages
} from '../controllers/solides.controller.js';

const router = Router();

router.use(noStoreCache, requireAuth);
router.get('/me', (req, res, next) => {
  if (!req.user?.unitId || ['SYSTEM', 'CLIENT'].includes(req.user.effectiveRole)) {
    return res.status(403).json({ error: 'Permissão negada.' });
  }
  next();
}, mySolidesStatus);

router.get('/me/profiler',createOperationLimiter({limit:20}),solidesMyProfiler);
router.get('/me/schedule',createOperationLimiter({limit:8}),solidesMySchedule);
router.get('/me/schedule-changes',createOperationLimiter({limit:8}),solidesMyScheduleChanges);
router.get('/me/history',createOperationLimiter({limit:8}),solidesMyHistory);
router.get('/me/balance',createOperationLimiter({limit:8}),solidesMyBalance);
router.get('/me/adjustments',createOperationLimiter({limit:8}),solidesMyAdjustments);
router.get('/me/request-reasons',createOperationLimiter({limit:8}),solidesMyRequestReasons);
router.get('/me/web-punch',createOperationLimiter({limit:8}),solidesWebPunchState);
router.post('/me/web-punch',createOperationLimiter({limit:5,windowMs:900000,keyGenerator:req=>'punch:'+req.user.id}),solidesWebPunchSubmit);
router.delete('/me/web-punch/credentials',createOperationLimiter({limit:3}),solidesWebPunchForget);
router.post('/me/requests',createOperationLimiter({limit:3}),solidesMyRequestSubmit);
router.use(requireRole(['ADMIN', 'DEVELOPER']));
router.get('/status', solidesStatus);
router.use(createOperationLimiter({ limit: 30 }));
router.use(createOperationLimiter({
  limit: 100,
  keyGenerator: req => 'solides-unit:' + (req.user?.unitId || 'none')
}));
router.get('/links', solidesListLinks);
router.post('/links', requireRole('ADMIN'), solidesApproveLink);
router.delete('/links/:id', requireRole('ADMIN'), solidesRevokeLink);
router.get('/gestao/connection', solidesGestaoConnection);
router.get('/gestao/collaborators', solidesCollaborators);
router.get('/gestao/insights', solidesGestaoInsights);
router.get('/gestao/catalog-wages',requireRole('ADMIN'),solidesGestaoCatalogWages);
router.get('/gestao/records/:kind(incidents|feedback|reviews|profiler)',requireRole('ADMIN'),solidesPeopleRecords);
router.get('/gestao/links/:id/profile', requireRole('ADMIN'), solidesGestaoProfile);
router.patch('/gestao/links/:id/profile', requireRole('ADMIN'), solidesGestaoProfileApprove);
router.get('/gestao/:catalog(cargos|departamentos)', solidesGestaoCatalog);
router.get('/gestao/:catalog(cargos|departamentos)/:id/review',requireRole('ADMIN'),solidesCatalogReview);
router.post('/gestao/:catalog(cargos|departamentos)',requireRole('ADMIN'),solidesCatalogCreate);
router.patch('/gestao/:catalog(cargos|departamentos)/:id',requireRole('ADMIN'),solidesCatalogEdit);
router.get('/dp/connection', solidesDPConnection);
router.get('/dp/collaborators', createOperationLimiter({ limit: 5 }), solidesDPDirectory);
router.get('/dp/links',createOperationLimiter({limit:5}),solidesDPLinkPreview);
router.get('/dp/adjustment-targets',createOperationLimiter({limit:10}),solidesAdjustmentTargets);
router.get('/dp/journey-report',createOperationLimiter({limit:12}),solidesJourneyReport);
router.get('/dp/schedule/:linkId',createOperationLimiter({limit:8}),solidesManagedSchedule);
router.get('/dp/history/:linkId',createOperationLimiter({limit:8}),solidesManagedHistory);
router.get('/dp/balance/:linkId',createOperationLimiter({limit:8}),solidesManagedBalance);
router.get('/dp/adjustments/:linkId',createOperationLimiter({limit:8}),solidesManagedAdjustments);
router.post('/dp/links',requireRole(['ADMIN','DEVELOPER']),createOperationLimiter({limit:3}),solidesDPLinkApprove);
router.delete('/dp/links/:id',requireRole(['ADMIN','DEVELOPER']),solidesDPLinkRevoke);
router.get('/dp/:catalog', solidesDPCatalog);

export default router;
