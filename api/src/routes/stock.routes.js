import { Router } from 'express';
import { staffSearchLimiter, staffUploadLimiter } from '../middlewares/rateLimitMiddleware.js';
import { getProcurementOverview } from '../controllers/stock/overview.controller.js';
import {
  getSuppliers,
  saveSupplier
} from '../controllers/stock/suppliers.controller.js';
import {
  searchInventoryCandidates,
  getInventoryItems,
  getInventoryItemLinks,
  saveInventoryItem,
  addInventoryPack,
  addInventoryPending,
  updateInventoryPending,
  deactivateInventoryItem,
  reactivateInventoryItem
} from '../controllers/stock/inventory.controller.js';
import {
  adjustStockCounts,
  registerStockLoss,
  getStockMovements
} from '../controllers/stock/operations.controller.js';
import {
  getPurchaseOrders,
  createPurchaseOrder,
  approvePurchaseOrder,
  recordPurchasePayment,
  cancelPurchaseOrder
} from '../controllers/stock/orders.controller.js';
import {
  getStockReceipts,
  createStockReceipt,
  reverseStockReceipt
} from '../controllers/stock/receipts.controller.js';
import {
  getRequisitions,
  createRequisition
} from '../controllers/stock/requisitions.controller.js';
import {
  getQuoteRounds,
  createQuoteRound,
  getQuoteRoundDetail,
  cancelQuoteRound,
  saveQuoteOffer,
  deleteQuoteOffer,
  selectQuoteOffer,
  generateOrdersFromQuoteRound
} from '../controllers/stock/quotes.controller.js';
import {
  getMenuProductsForRecipes,
  getRecipes,
  saveRecipe,
  deactivateRecipe,
  produceRecipeBatch,
  previewProductionPlan,
  getProductionBatches,
  getInventoryLots,
  openInventoryLot,
  markLotPrinted,
  consumeInventoryLot,
  discardInventoryLot
} from '../controllers/recipes.controller.js';
import {
  getCmvEngineering,
  getCmvPeriodClosing,
  freezeRecipeVersion
} from '../controllers/cmv.controller.js';
import { requireAuth, requireRole } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/overview', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), getProcurementOverview);

router.get('/suppliers', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), getSuppliers);
router.post('/suppliers', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), saveSupplier);

router.get('/requisitions', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), getRequisitions);
router.post('/requisitions', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), createRequisition);

router.get('/quotes', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), getQuoteRounds);
router.post('/quotes', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), createQuoteRound);
router.get('/quotes/:id', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), getQuoteRoundDetail);
router.patch('/quotes/:id/cancel', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), cancelQuoteRound);
router.post('/quotes/:id/offers', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), saveQuoteOffer);
router.delete('/quotes/offers/:offerId', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), deleteQuoteOffer);
router.patch('/quotes/offers/:offerId/select', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), selectQuoteOffer);
router.post('/quotes/:id/generate-orders', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), generateOrdersFromQuoteRound);

router.get('/menu-products', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), getMenuProductsForRecipes);
router.get('/recipes', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), getRecipes);
router.post('/recipes', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), saveRecipe);
router.delete('/recipes/:id', requireRole(['ADMIN', 'DEVELOPER']), deactivateRecipe);
router.patch('/recipes/versions/:versionId/freeze', requireRole(['ADMIN', 'DEVELOPER']), freezeRecipeVersion);
router.get('/production/batches', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), getProductionBatches);
router.post('/production/batches', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), produceRecipeBatch);
router.post('/production/plan', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), previewProductionPlan);

router.get('/cmv/engineering', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), getCmvEngineering);
router.get('/cmv/closing', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), getCmvPeriodClosing);

router.get('/lots', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), getInventoryLots);
router.post('/lots/open', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), openInventoryLot);
router.patch('/lots/:id/printed', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), markLotPrinted);
router.patch('/lots/:id/consume', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), consumeInventoryLot);
router.post('/lots/:id/discard', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), discardInventoryLot);

router.get('/inventory/search', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), staffSearchLimiter, searchInventoryCandidates);
router.get('/inventory', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), getInventoryItems);
router.post('/inventory', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), staffUploadLimiter, saveInventoryItem);
router.get('/inventory/:id/links', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), getInventoryItemLinks);
router.post('/inventory/:id/packs', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), addInventoryPack);
router.post('/inventory/:id/pendings', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), addInventoryPending);
router.patch('/inventory/:id/pendings/:pendingId', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), updateInventoryPending);
router.patch('/inventory/:id/reactivate', requireRole(['ADMIN', 'DEVELOPER']), reactivateInventoryItem);
router.delete('/inventory/:id', requireRole(['ADMIN', 'DEVELOPER']), deactivateInventoryItem);

router.post('/inventory/count', requireRole(['SUPERVISOR', 'ADMIN', 'DEVELOPER']), adjustStockCounts);
router.post('/loss', requireRole(['SUPERVISOR', 'ADMIN', 'DEVELOPER']), registerStockLoss);

router.get('/movements', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), getStockMovements);

router.get('/purchases', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), getPurchaseOrders);
router.post('/purchases', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), createPurchaseOrder);
router.patch('/purchases/:id/approve', requireRole(['ADMIN', 'DEVELOPER']), approvePurchaseOrder);
router.patch('/purchases/:id/payment', requireRole(['ADMIN', 'DEVELOPER']), recordPurchasePayment);
router.patch('/purchases/:id/cancel', requireRole(['ADMIN', 'DEVELOPER']), cancelPurchaseOrder);

router.get('/invoices', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), getStockReceipts);
router.post('/invoices', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), createStockReceipt);
router.post('/invoices/:id/reverse', requireRole(['ADMIN', 'DEVELOPER']), reverseStockReceipt);

export default router;
