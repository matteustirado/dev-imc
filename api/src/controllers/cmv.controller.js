import prisma from '../config/db.js';
import {
  roundMoney,
  evaluateQuoteRound
} from '../services/procurementEngine.service.js';
import {
  buildLatestQuotedBaseCostMap,
  buildLatestContractedBaseCostMap,
  buildCmvEngineeringRows,
  buildPeriodClosingReport
} from '../services/cmvEngine.service.js';

function parseDateBoundary(raw, isEnd = false) {
  if (!raw) return null;
  const str = String(raw).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return null;
  const suffix = isEnd ? 'T23:59:59.999Z' : 'T00:00:00.000Z';
  const parsed = new Date(`${str}${suffix}`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export const getCmvEngineering = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [recipes, quoteOffers, poItems, recentSales, openRounds, purchaseOrders, confirmedReceipts] = await Promise.all([
      prisma.recipe.findMany({
        where: { unitId, isActive: true, isDraft: false },
        include: {
          product: {
            include: { category: { select: { name: true } } }
          },
          versions: {
            where: { isCurrent: true },
            include: {
              components: {
                orderBy: { position: 'asc' },
                include: {
                  inventoryItem: true,
                  subRecipe: { select: { id: true, name: true } }
                }
              }
            }
          }
        },
        orderBy: [{ name: 'asc' }]
      }),
      prisma.quoteOffer.findMany({
        where: {
          quoteRound: { unitId, status: { not: 'CANCELLED' } },
          status: 'ACTIVE'
        },
        include: {
          inventoryItem: true,
          supplier: { select: { name: true } }
        },
        orderBy: { createdAt: 'desc' }
      }),
      prisma.purchaseOrderItem.findMany({
        where: {
          purchaseOrder: { unitId, status: { not: 'CANCELLED' } }
        },
        include: {
          inventoryItem: true,
          purchaseOrder: {
            select: {
              id: true,
              status: true,
              createdAt: true,
              supplier: { select: { name: true } }
            }
          }
        },
        orderBy: { purchaseOrder: { createdAt: 'desc' } }
      }),
      prisma.orderItem.findMany({
        where: {
          voidedAt: null,
          order: {
            status: { not: 'CANCELLED' },
            shift: { unitId },
            checkIn: {
              status: 'CLOSED',
              isTest: false,
              checkoutAt: { gte: thirtyDaysAgo }
            }
          }
        },
        select: {
          productId: true,
          quantity: true,
          totalPrice: true
        }
      }),
      prisma.quoteRound.findMany({
        where: { unitId, status: 'OPEN' },
        include: {
          requisition: {
            include: { items: { include: { inventoryItem: true } } }
          },
          offers: {
            include: { supplier: true, inventoryItem: true }
          }
        }
      }),
      prisma.purchaseOrder.findMany({
        where: { unitId, status: { not: 'CANCELLED' } },
        include: {
          purchaseOrderItemRecords: {
            select: { quantity: true, unitCost: true }
          }
        }
      }),
      prisma.stockReceipt.findMany({
        where: { unitId, status: 'CONFIRMED' },
        include: {
          stockReceiptItemRecords: {
            select: { quantity: true, unitCost: true }
          }
        }
      })
    ]);

    const salesByProductId = new Map();
    for (const s of recentSales) {
      const prev = salesByProductId.get(s.productId) || { qty: 0, revenue: 0 };
      prev.qty += Number(s.quantity || 0);
      prev.revenue += parseFloat(s.totalPrice || 0);
      salesByProductId.set(s.productId, prev);
    }

    const quotedCostMap = buildLatestQuotedBaseCostMap(quoteOffers, now);
    const contractedCostMap = buildLatestContractedBaseCostMap(poItems);

    const engineering = buildCmvEngineeringRows({
      recipes,
      quotedCostMap,
      contractedCostMap,
      salesByProductId
    });

    let budgetEstimatedTotal = 0;
    for (const round of openRounds) {
      const ev = evaluateQuoteRound({
        round,
        requisitionItems: round.requisition?.items || [],
        offers: round.offers || [],
        planningMode: 'EXCEL_V06',
        rankingMode: 'EFFECTIVE_COST'
      });
      budgetEstimatedTotal = roundMoney(budgetEstimatedTotal + (ev.summary?.estimatedTotal || 0));
    }

    let committedOrdersTotal = 0;
    let paidTotal = 0;
    for (const po of purchaseOrders) {
      paidTotal = roundMoney(paidTotal + parseFloat(po.paidAmount || 0));
      if (['DRAFT', 'ORDERED', 'PARTIALLY_RECEIVED'].includes(po.status)) {
        const itemsSum = po.purchaseOrderItemRecords.reduce(
          (acc, li) => acc + parseFloat(li.quantity || 0) * parseFloat(li.unitCost || 0),
          0
        );
        const poTotal = Math.max(0, itemsSum + parseFloat(po.freightCost || 0) - parseFloat(po.discountAmount || 0));
        committedOrdersTotal = roundMoney(committedOrdersTotal + poTotal);
      }
    }

    const receivedTotal = roundMoney(
      confirmedReceipts.reduce(
        (sum, rec) =>
          sum +
          rec.stockReceiptItemRecords.reduce(
            (s, ri) => s + parseFloat(ri.quantity || 0) * parseFloat(ri.unitCost || 0),
            0
          ),
        0
      )
    );

    return res.json({
      financialStages: {
        budgetEstimatedTotal,
        committedOrdersTotal,
        receivedTotal,
        paidTotal
      },
      projectedSummary: engineering.projectedSummary,
      rows: engineering.rows
    });
  } catch (error) {
    console.error('Erro ao calcular engenharia de CMV e preços:', error);
    return res.status(500).json({ error: 'Erro interno ao calcular painel de CMV.' });
  }
};

export const getCmvPeriodClosing = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const now = new Date();
    const defaultStart = new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000);
    defaultStart.setUTCHours(0, 0, 0, 0);

    const startDate = parseDateBoundary(req.query.startDate, false) || defaultStart;
    const endDate = parseDateBoundary(req.query.endDate, true) || now;

    if (startDate > endDate) {
      return res.status(400).json({ error: 'A data inicial deve ser menor ou igual à data final.' });
    }

    const [inventoryItems, allMovements, soldOrderItems, openTabOrderItems, recipes] = await Promise.all([
      prisma.inventoryItem.findMany({
        where: { unitId, isActive: true }
      }),
      prisma.stockMovement.findMany({
        where: {
          inventoryItem: { unitId }
        },
        include: {
          receiptItem: {
            select: {
              receipt: {
                select: {
                  status: true,
                  reversedAt: true
                }
              }
            }
          },
          orderItem: {
            select: {
              order: {
                select: {
                  checkIn: { select: { isTest: true } }
                }
              }
            }
          }
        },
        orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }]
      }),
      prisma.orderItem.findMany({
        where: {
          voidedAt: null,
          order: {
            status: { not: 'CANCELLED' },
            shift: { unitId },
            checkIn: {
              status: 'CLOSED',
              isTest: false,
              checkoutAt: { gte: startDate, lte: endDate }
            }
          }
        },
        include: {
          recipeVersionSnapshot: {
            select: { id: true, versionNumber: true }
          },
          stockMovementRecords: {
            select: {
              kind: true,
              quantity: true,
              unitCost: true,
              inventoryItemId: true
            }
          },
          product: {
            include: {
              category: { select: { name: true } },
              productStockComponentRecords: {
                include: { inventoryItem: true }
              }
            }
          }
        }
      }),
      prisma.orderItem.findMany({
        where: {
          voidedAt: null,
          order: {
            status: { not: 'CANCELLED' },
            createdAt: { gte: startDate, lte: endDate },
            shift: { unitId },
            checkIn: {
              status: 'OPEN',
              isTest: false
            }
          }
        },
        select: {
          totalPrice: true,
          order: { select: { checkInId: true } }
        }
      }),
      prisma.recipe.findMany({
        where: { unitId, isActive: true, isDraft: false },
        include: {
          versions: {
            where: { isCurrent: true },
            include: {
              components: {
                include: { inventoryItem: true }
              }
            }
          }
        }
      })
    ]);

    const openCheckInIds = new Set();
    let openTabsRevenueBrl = 0;
    for (const oi of openTabOrderItems) {
      if (oi.order?.checkInId) openCheckInIds.add(oi.order.checkInId);
      openTabsRevenueBrl += parseFloat(oi.totalPrice || 0);
    }

    const report = buildPeriodClosingReport({
      inventoryItems,
      allMovements,
      soldOrderItems,
      recipes,
      startDate,
      endDate,
      openTabsExcluded: {
        count: openCheckInIds.size,
        revenueBrl: roundMoney(openTabsRevenueBrl)
      }
    });

    return res.json(report);
  } catch (error) {
    console.error('Erro ao gerar fechamento de CMV por período:', error);
    return res.status(500).json({ error: 'Erro interno ao gerar fechamento de CMV.' });
  }
};

export const freezeRecipeVersion = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const { versionId } = req.params;

    const version = await prisma.recipeVersion.findFirst({
      where: {
        id: versionId,
        recipe: { unitId }
      },
      include: {
        recipe: { select: { id: true, name: true } }
      }
    });

    if (!version) {
      return res.status(404).json({ error: 'Versão de ficha técnica não encontrada nesta unidade.' });
    }

    const nextFrozen = !version.isFrozen;

    await prisma.$transaction(async (tx) => {
      await tx.recipeVersion.update({
        where: { id: version.id },
        data: { isFrozen: nextFrozen }
      });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: nextFrozen ? 'RECIPE_VERSION_FROZEN' : 'RECIPE_VERSION_UNFROZEN',
          entityType: 'RecipeVersion',
          entityId: version.id,
          details: {
            recipeName: version.recipe?.name || '',
            versionNumber: version.versionNumber
          }
        }
      });
    });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.json({ success: true, isFrozen: nextFrozen });
  } catch (error) {
    console.error('Erro ao congelar versão da ficha técnica:', error);
    return res.status(500).json({ error: 'Erro interno ao atualizar congelamento da ficha.' });
  }
};
