import { Router } from 'express';
import {
  getProcurementOverview,
  getSuppliers,
  saveSupplier,
  getInventoryItems,
  saveInventoryItem,
  deactivateInventoryItem,
  adjustStockCounts,
  registerStockLoss,
  getStockMovements,
  getPurchaseOrders,
  createPurchaseOrder,
  approvePurchaseOrder,
  recordPurchasePayment,
  cancelPurchaseOrder,
  getStockReceipts,
  createStockReceipt,
  reverseStockReceipt
} from '../controllers/stock.controller.js';
import {
  getRequisitions,
  createRequisition,
  getQuoteRounds,
  createQuoteRound,
  getQuoteRoundDetail,
  saveQuoteOffer,
  deleteQuoteOffer,
  selectQuoteOffer,
  generateOrdersFromQuoteRound
} from '../controllers/procurement.controller.js';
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

// Central acionável de Compras & Estoque
router.get('/overview', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), getProcurementOverview);

// Fornecedores
router.get('/suppliers', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), getSuppliers);
router.post('/suppliers', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), saveSupplier);

// Requisições (Necessidades por setor/evento)
router.get('/requisitions', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), getRequisitions);
router.post('/requisitions', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), createRequisition);

// Rodadas de Cotação & Motor V06
router.get('/quotes', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), getQuoteRounds);
router.post('/quotes', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), createQuoteRound);
router.get('/quotes/:id', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), getQuoteRoundDetail);
router.post('/quotes/:id/offers', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), saveQuoteOffer);
router.delete('/quotes/offers/:offerId', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), deleteQuoteOffer);
router.patch('/quotes/offers/:offerId/select', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), selectQuoteOffer);
router.post('/quotes/:id/generate-orders', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), generateOrdersFromQuoteRound);

// Fichas Técnicas & Produção (Pré-batch)
router.get('/menu-products', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), getMenuProductsForRecipes);
router.get('/recipes', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), getRecipes);
router.post('/recipes', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), saveRecipe);
router.delete('/recipes/:id', requireRole(['ADMIN', 'DEVELOPER']), deactivateRecipe);
router.patch('/recipes/versions/:versionId/freeze', requireRole(['ADMIN', 'DEVELOPER']), freezeRecipeVersion);
router.get('/production/batches', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), getProductionBatches);
router.post('/production/batches', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), produceRecipeBatch);
router.post('/production/plan', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), previewProductionPlan);

// CMV, Engenharia de Preços & Fechamento por Período
router.get('/cmv/engineering', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), getCmvEngineering);
router.get('/cmv/closing', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), getCmvPeriodClosing);

// Controle de Estoque x Validade & Etiquetas (8x5cm)
router.get('/lots', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), getInventoryLots);
router.post('/lots/open', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), openInventoryLot);
router.patch('/lots/:id/printed', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), markLotPrinted);
router.patch('/lots/:id/consume', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), consumeInventoryLot);
router.post('/lots/:id/discard', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), discardInventoryLot);

// Catálogo de Insumos & Estoque (GET liberado para SUPERVISOR por causa do Cardápio PDV)
router.get('/inventory', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), getInventoryItems);
router.post('/inventory', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), saveInventoryItem);
router.delete('/inventory/:id', requireRole(['ADMIN', 'DEVELOPER']), deactivateInventoryItem);

// Contagem física e perdas (Compras não ajusta saldo manualmente)
router.post('/inventory/count', requireRole(['SUPERVISOR', 'ADMIN', 'DEVELOPER']), adjustStockCounts);
router.post('/loss', requireRole(['SUPERVISOR', 'ADMIN', 'DEVELOPER']), registerStockLoss);

// Trilha de movimentos
router.get('/movements', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), getStockMovements);

// Pedidos de Compra
router.get('/purchases', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), getPurchaseOrders);
router.post('/purchases', requireRole(['PROCUREMENT', 'ADMIN', 'DEVELOPER']), createPurchaseOrder);
router.patch('/purchases/:id/approve', requireRole(['ADMIN', 'DEVELOPER']), approvePurchaseOrder);
router.patch('/purchases/:id/payment', requireRole(['ADMIN', 'DEVELOPER']), recordPurchasePayment);
router.patch('/purchases/:id/cancel', requireRole(['ADMIN', 'DEVELOPER']), cancelPurchaseOrder);

// Recebimentos (NF-e) e Estorno Compensatório
router.get('/invoices', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), getStockReceipts);
router.post('/invoices', requireRole(['PROCUREMENT', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), createStockReceipt);
router.post('/invoices/:id/reverse', requireRole(['ADMIN', 'DEVELOPER']), reverseStockReceipt);

export default router;
