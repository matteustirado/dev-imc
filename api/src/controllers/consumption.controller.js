import { hasActiveBlock, blockFields } from '../services/clientBlockValidity.service.js';
import prisma from '../config/db.js';
import { getUnitBarPresence } from '../services/barPresence.service.js';
import { lockOpenCheckIns } from '../services/financialIntegrity.service.js';
import { formatClientAvatarForStaff } from '../services/clientAvatar.service.js';
import { replaceWristbandTx, TAG_NFC_EVENT, validateTagReplacementOrder } from '../services/wristbandReplacement.service.js';
import { getActiveAutomaticPromotions } from '../services/voucherEngine.service.js';
import {
  reserveOrderItemStockTx,
  confirmOrderItemStockTx
} from '../services/stockLedger.service.js';

const MAX_DISTINCT_ITEMS_PER_ORDER = 50;
const MAX_QTY_PER_ITEM = 50;
const MAX_TOTAL_UNITS_PER_ORDER = 200;
const DIRECT_DELIVERY_ROLES = ['ATTENDANT', 'BARMAN', 'RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER'];

function toCents(value) {
  return Math.round((Number(value) || 0) * 100);
}

function fromCents(cents) {
  return Number((cents / 100).toFixed(2));
}

function canDeliverStation(role, station) {
  if (['SUPERVISOR', 'ADMIN', 'DEVELOPER', 'RECEPTION'].includes(role)) return true;
  if (role === 'ATTENDANT' && station === 'SOFT') return true;
  if (role === 'BARMAN' && station === 'PREP') return true;
  return false;
}

function computeUsedFreeQuotas(orders = []) {
  const usedMap = new Map();
  for (const order of orders) {
    if (order.status === 'CANCELLED') continue;
    for (const item of order.items || []) {
      if (item.voidedAt) continue;
      if (parseFloat(item.unitPrice) === 0 && String(item.note || '').startsWith('Cortesia Voucher')) {
        usedMap.set(item.productId, (usedMap.get(item.productId) || 0) + item.quantity);
      }
    }
  }
  return usedMap;
}

function buildFreeAllowances(checkIn) {
  const coupon = checkIn.coupon;
  if (!coupon || coupon.benefitType !== 'free_item') return [];

  const usedMap = computeUsedFreeQuotas(checkIn.orders || []);
  return (coupon.couponBenefitItemRecords || [])
    .map((bi) => {
      const usedQuota = usedMap.get(bi.productId) || 0;
      const remainingQuota = Math.max(0, bi.quantity - usedQuota);
      return {
        productId: bi.productId,
        productName: bi.product?.name || '',
        totalQuota: bi.quantity,
        usedQuota,
        remainingQuota,
        voucherCode: coupon.code || ''
      };
    })
    .filter((a) => a.remainingQuota > 0);
}

export const getCustomerTab = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const rawIdentifier = String(req.params.identifier || '').trim();

    if (!rawIdentifier || rawIdentifier.length > 64) {
      return res.status(400).json({ error: 'Informe a pulseira NFC, código da comanda, @username ou número do armário.' });
    }

    const upperIdentifier = rawIdentifier.toUpperCase();
    const normalizedUsername = rawIdentifier.replace(/^@+/, '').toLowerCase();

    const orFilters = [
      { comandaCode: upperIdentifier },
      { wristband: { nfcUid: rawIdentifier } },
      { wristband: { nfcUid: upperIdentifier } },
      { wristband: { number: rawIdentifier } },
      { wristband: { number: upperIdentifier } },
      { locker: { number: rawIdentifier, unitId } },
      { player: { dcode: upperIdentifier } }
    ];

    if (normalizedUsername) {
      orFilters.push({
        clientAccount: {
          is: {
            username: normalizedUsername,
            unitId
          }
        }
      });
    }

    const checkIn = await prisma.checkIn.findFirst({
      where: {
        status: 'OPEN',
        shift: { unitId },
        OR: orFilters
      },
      orderBy: { createdAt: 'desc' },
      include: {
        player: true,
        clientAccount: {
          select: {
            id: true,
            username: true,
            fullName: true,
            avatarUrl: true,
            ...blockFields,
            blockReason: true
          }
        },
        wristband: true,
        checkInEventRecords: {
          where: { kind: 'WRISTBAND_LINKED', note: TAG_NFC_EVENT },
          orderBy: { createdAt: 'desc' }, take: 1, select: { createdAt: true }
        },
        locker: { include: { tier: true } },
        coupon: {
          include: {
            couponBenefitItemRecords: {
              include: {
                product: { select: { id: true, name: true, price: true } }
              }
            }
          }
        },
        orders: {
          where: { status: { not: 'CANCELLED' } },
          orderBy: { createdAt: 'desc' },
          include: {
            items: {
              where: { voidedAt: null },
              include: {
                product: {
                  include: { category: true }
                }
              }
            }
          }
        }
      }
    });

    if (!checkIn) {
      return res.status(404).json({ error: 'Nenhuma comanda ativa encontrada para este identificador ou @username.' });
    }

    const settings = await prisma.unitSettings.findUnique({
      where: { unitId }
    });

    let consumptionCents = 0;
    const history = [];

    for (const order of checkIn.orders) {
      if (order.status !== 'UNPAID') continue;
      for (const item of order.items) {
        const lineCents = toCents(parseFloat(item.totalPrice));
        consumptionCents += lineCents;
        history.push({
          id: item.id,
          orderId: order.id,
          productId: item.productId,
          name: item.labelSnapshot || item.product?.name || 'Item',
          category: item.product?.category?.name || '',
          quantity: item.quantity,
          unitPrice: parseFloat(item.unitPrice),
          totalPrice: fromCents(lineCents),
          note: item.note || '',
          fulfillmentStation: item.fulfillmentStation,
          fulfillmentStatus: item.fulfillmentStatus,
          createdAt: order.createdAt,
          deliveredAt: item.deliveredAt
        });
      }
    }

    const entryNetCents = Math.max(
      0,
      toCents(parseFloat(checkIn.entryPrice)) - toCents(parseFloat(checkIn.entryDiscount || 0))
    );
    const entryNet = fromCents(entryNetCents);
    const roundedConsumption = fromCents(consumptionCents);
    const tabTotal = fromCents(entryNetCents + consumptionCents);

    const limitActive = Boolean(settings?.consumptionLimitActive && settings?.consumptionLimitValue);
    const limitValue = limitActive ? parseFloat(settings.consumptionLimitValue) : null;
    const remainingLimit = limitActive
      ? fromCents(Math.max(0, toCents(limitValue) - consumptionCents))
      : null;

    const freeAllowances = buildFreeAllowances(checkIn);
    const clientAccountBlocked = hasActiveBlock(checkIn.clientAccount);
    const isConsumptionBlocked = Boolean(checkIn.consumptionBlocked || clientAccountBlocked || hasActiveBlock(checkIn.player));

    return res.json({
      checkInId: checkIn.id,
      comandaCode: checkIn.comandaCode,
      isTest: Boolean(checkIn.isTest),
      locale: checkIn.locale || 'pt',
      playerId: checkIn.playerId,
      playerDcode: checkIn.player?.dcode || '',
      guestName: checkIn.player?.nickname || 'Cliente',
      clientUsername: checkIn.clientAccount?.username || null,
      clientAvatarUrl: formatClientAvatarForStaff(checkIn.clientAccount?.avatarUrl, unitId, checkIn.clientAccount?.id),
      clientAccountBlocked,
      clientBlockReason: checkIn.clientAccount?.blockReason || '',
      isVip: checkIn.type === 'VIP',
      checkInType: checkIn.type,
      consumptionBlocked: isConsumptionBlocked,
      wristbandNumber: checkIn.wristband?.number || null,
      wristbandId: checkIn.wristbandId,
      replacementAt: checkIn.checkInEventRecords[0]?.createdAt ?? null,
      lockerNumber: checkIn.locker?.number || null,
      lockerTier: checkIn.locker?.tier?.name || null,
      entryNet,
      consumptionTotal: roundedConsumption,
      tabTotal,
      consumptionLimit: {
        active: limitActive,
        limit: limitValue,
        remaining: remainingLimit
      },
      freeAllowances,
      history
    });
  } catch (error) {
    console.error('Erro ao buscar comanda de consumo:', error);
    return res.status(500).json({ error: 'Erro interno ao consultar comanda do cliente.' });
  }
};

export const createConsumptionOrder = async (req, res) => {
  const unitId = req.user.unitId;
  const actorId = req.user.id;
  const actorRole = req.user.role;
  const { checkInId, shiftId, items = [], markDelivered = false, tagReplacement } = req.body || {};

  if (!checkInId || typeof checkInId !== 'string') {
    return res.status(400).json({ error: 'Comanda do cliente não informada.' });
  }

  if (!Array.isArray(items) || items.length === 0 || items.length > MAX_DISTINCT_ITEMS_PER_ORDER) {
    return res.status(400).json({
      error: `Informe entre 1 e ${MAX_DISTINCT_ITEMS_PER_ORDER} itens por pedido.`
    });
  }

  const requestedItems = [];
  let totalRequestedUnits = 0;

  for (const rawItem of items) {
    const productId = String(rawItem?.productId || '').trim();
    const numericQty = Number(rawItem?.quantity);
    if (!productId || !Number.isInteger(numericQty) || numericQty < 1 || numericQty > MAX_QTY_PER_ITEM) {
      return res.status(400).json({
        error: `Quantidade inválida. Cada item deve ter número inteiro entre 1 e ${MAX_QTY_PER_ITEM}.`
      });
    }
    totalRequestedUnits += numericQty;
    requestedItems.push({
      productId,
      quantity: numericQty,
      note: rawItem?.note ? String(rawItem.note).trim().slice(0, 200) : null
    });
  }

  if (totalRequestedUnits > MAX_TOTAL_UNITS_PER_ORDER) {
    return res.status(400).json({
      error: `O pedido excede o limite de ${MAX_TOTAL_UNITS_PER_ORDER} unidades por lançamento.`
    });
  }

  const shouldMarkDelivered = Boolean(markDelivered);
  if (shouldMarkDelivered && !DIRECT_DELIVERY_ROLES.includes(actorRole)) {
    return res.status(403).json({
      error: 'Seu perfil não possui permissão para marcar entrega imediata.'
    });
  }

  try {
    const now = new Date();
    const activeAutoPromos = await getActiveAutomaticPromotions(unitId, now);

    const outcome = await prisma.$transaction(async (tx) => {
      await lockOpenCheckIns(tx, unitId, [checkInId]);
      const checkIn = await tx.checkIn.findFirst({
        where: { id: checkInId, status: 'OPEN', shift: { unitId } },
        include: {
          player: true,
          clientAccount: {
            select: {
              id: true,
              username: true,
              ...blockFields,
              blockReason: true
            }
          },
          coupon: {
            include: {
              couponBenefitItemRecords: true
            }
          },
          orders: {
            where: { status: { not: 'CANCELLED' } },
            include: {
              items: {
                where: { voidedAt: null }
              }
            }
          }
        }
      });

      if (!checkIn) {
        throw { status: 404, message: 'Comanda ativa não encontrada.' };
      }

      if (checkIn.consumptionBlocked || hasActiveBlock(checkIn.clientAccount) || hasActiveBlock(checkIn.player)) {
        throw {
          status: 403,
          message: hasActiveBlock(checkIn.clientAccount)
            ? 'A conta deste cliente está bloqueada. Procure a recepção.'
            : 'O consumo está bloqueado nesta comanda. Procure a recepção.'
        };
      }

      let resolvedShift = shiftId
        ? await tx.shift.findFirst({ where: { id: String(shiftId), unitId, openedById: actorId, status: 'OPEN' } })
        : await tx.shift.findFirst({ where: { unitId, openedById: actorId, status: 'OPEN' }, orderBy: { openedAt: 'desc' } });

      if (!resolvedShift) {
        resolvedShift = await tx.shift.findFirst({
          where: { unitId, status: 'OPEN' },
          orderBy: { openedAt: 'desc' }
        });
      }

      const targetShiftId = resolvedShift?.id || checkIn.shiftId;
      const settings = await tx.unitSettings.findUnique({ where: { unitId } });

      const productIds = [...new Set(requestedItems.map((i) => i.productId))];
      const dbProducts = await tx.product.findMany({
        where: { id: { in: productIds }, unitId, isActive: true },
        include: {
          category: true,
          productStockComponentRecords: true
        }
      });

      const productMap = new Map(dbProducts.map((p) => [p.id, p]));
      const replacement = validateTagReplacementOrder({ actorRole, requestedItems, productMap, tagReplacement });

      const usedFreeMap = computeUsedFreeQuotas(checkIn.orders || []);
      const freeAllowanceMap = new Map();
      if (checkIn.coupon && checkIn.coupon.benefitType === 'free_item') {
        for (const bi of checkIn.coupon.couponBenefitItemRecords || []) {
          const remaining = Math.max(0, bi.quantity - (usedFreeMap.get(bi.productId) || 0));
          if (remaining > 0) {
            freeAllowanceMap.set(bi.productId, remaining);
          }
        }
      }

      const isVip = checkIn.type === 'VIP';
      const orderLines = [];
      const paidByProduct = [];
      let newOrderCents = 0;

      for (const reqItem of requestedItems) {
        const product = productMap.get(reqItem.productId);
        if (!product || !product.isAvailable || product.isDraft || (!product.isFree && product.price === null)) {
          throw { status: 409, message: `O produto "${product?.name || 'selecionado'}" não está disponível no momento.` };
        }

        const qty = reqItem.quantity;
        const unitPriceCents = replacement ? replacement.priceCents : product.isFree
          ? 0
          : toCents(isVip && product.vipPrice !== null ? parseFloat(product.vipPrice) : parseFloat(product.price));

        const station = product.kind === 'ADDITIONAL' ? 'NONE' : (product.fulfillmentStation || 'NONE');
        const canImmediateDeliver = shouldMarkDelivered && (station === 'NONE' || canDeliverStation(actorRole, station));
        const initialStatus = station === 'NONE'
          ? 'NONE'
          : (canImmediateDeliver ? 'DELIVERED' : 'PENDING');

        const freeQuota = replacement ? 0 : (freeAllowanceMap.get(product.id) || 0);
        const freeUnits = Math.min(qty, freeQuota);
        const paidUnits = qty - freeUnits;

        if (freeUnits > 0) {
          freeAllowanceMap.set(product.id, freeQuota - freeUnits);
          orderLines.push({
            productId: product.id,
            product,
            quantity: freeUnits,
            unitPrice: 0,
            totalPrice: 0,
            labelSnapshot: `${product.name} (Voucher ${checkIn.coupon.code})`,
            note: `Cortesia Voucher ${checkIn.coupon.code}`,
            fulfillmentStation: station,
            fulfillmentStatus: initialStatus
          });
        }

        if (paidUnits > 0) {
          const lineCents = unitPriceCents * paidUnits;
          newOrderCents += lineCents;
          if (!replacement) paidByProduct.push({ product, paidUnits, station, initialStatus });

          orderLines.push({
            productId: product.id,
            product,
            quantity: paidUnits,
            unitPrice: fromCents(unitPriceCents),
            totalPrice: fromCents(lineCents),
            labelSnapshot: product.name,
            note: reqItem.note,
            fulfillmentStation: station,
            fulfillmentStatus: initialStatus
          });
        }
      }

      for (const promo of activeAutoPromos) {
        if (promo.benefitType !== 'buy_x_get_y') continue;
        const buyQty = Math.max(1, parseInt(promo.rules?.buyQty, 10) || 1);
        const getQty = Math.max(1, parseInt(promo.rules?.getQty, 10) || 1);
        const scope = promo.targetScope || 'PRODUCTS';
        const allowedProductIds = new Set(promo.productIds || []);
        const allowedCategories = new Set((promo.targetCategories || []).map((c) => c.toLowerCase()));

        for (const entry of paidByProduct) {
          if (entry.paidUnits < buyQty) continue;

          let eligible = false;
          if (scope === 'ALL') eligible = true;
          else if (scope === 'CATEGORIES') {
            eligible = allowedCategories.has(String(entry.product.category?.name || '').toLowerCase());
          } else {
            eligible = allowedProductIds.has(entry.product.id);
          }

          if (eligible) {
            const bonusUnits = Math.floor(entry.paidUnits / buyQty) * getQty;
            if (bonusUnits > 0) {
              orderLines.push({
                productId: entry.product.id,
                product: entry.product,
                quantity: bonusUnits,
                unitPrice: 0,
                totalPrice: 0,
                labelSnapshot: `${entry.product.name} (${promo.name || 'Rodada Dupla'})`,
                note: `Promoção automática: ${promo.name}`,
                fulfillmentStation: entry.station,
                fulfillmentStatus: entry.initialStatus
              });
            }
          }
        }
      }

      if (orderLines.length === 0) {
        throw { status: 400, message: 'Nenhum item válido encontrado para o pedido.' };
      }

      const newOrderTotal = fromCents(newOrderCents);

      if (settings?.consumptionLimitActive && settings?.consumptionLimitValue) {
        let existingCents = 0;
        for (const order of checkIn.orders || []) {
          if (order.status !== 'UNPAID') continue;
          for (const item of order.items || []) {
            existingCents += toCents(parseFloat(item.totalPrice));
          }
        }
        const limitCents = toCents(parseFloat(settings.consumptionLimitValue));
        if (existingCents + newOrderCents > limitCents) {
          throw {
            status: 403,
            message: `Limite de consumo excedido (limite de R$ ${fromCents(limitCents).toFixed(2).replace('.', ',')}). Procure a recepção.`
          };
        }
      }

      const tagLink = replacement ? await replaceWristbandTx(tx, { unitId, actorId, checkInId, ...replacement }) : null;
      const order = await tx.order.create({
        data: {
          checkInId: checkIn.id,
          shiftId: targetShiftId,
          userId: actorId,
          totalAmount: newOrderTotal,
          status: 'UNPAID'
        }
      });

      const createdItems = [];
      const touchedStations = new Set();

      for (const line of orderLines) {
        if (line.fulfillmentStation === 'SOFT' || line.fulfillmentStation === 'PREP') {
          touchedStations.add(line.fulfillmentStation);
        }

        const isDoneNow = line.fulfillmentStatus === 'DELIVERED' || line.fulfillmentStatus === 'NONE';

        const createdItem = await tx.orderItem.create({
          data: {
            orderId: order.id,
            productId: line.productId,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            totalPrice: line.totalPrice,
            labelSnapshot: line.labelSnapshot,
            note: line.note,
            fulfillmentStation: line.fulfillmentStation,
            fulfillmentStatus: line.fulfillmentStatus,
            consumedAt: isDoneNow ? now : null,
            deliveredAt: line.fulfillmentStatus === 'DELIVERED' ? now : null,
            deliveredById: line.fulfillmentStatus === 'DELIVERED' ? actorId : null
          }
        });

        createdItems.push(createdItem);

        if (isDoneNow) {
          await confirmOrderItemStockTx(tx, {
            unitId,
            orderItemId: createdItem.id,
            actorId,
            reason: `Consumo ${checkIn.comandaCode} · ${line.labelSnapshot}`,
            product: line.product,
            soldQuantity: line.quantity,
            now
          });
        } else {
          await reserveOrderItemStockTx(tx, {
            unitId,
            orderItemId: createdItem.id,
            product: line.product,
            soldQuantity: line.quantity,
            now
          });
        }
      }

      return {
        order,
        createdItems,
        touchedStations: Array.from(touchedStations),
        tagLink,
        guestName: checkIn.player?.nickname || 'Cliente',
        comandaCode: checkIn.comandaCode
      };
    }, { isolationLevel: 'ReadCommitted' });

    const io = req.app.get('io');
    if (io) {
      if (outcome.touchedStations.length > 0) {
        io.emit('bar_queue_updated', {
          unitId,
          stations: outcome.touchedStations
        });
      }
      io.emit('consumption_updated', { unitId, checkInId });
      io.emit('stock_updated', { unitId });
    }

    return res.status(201).json({
      success: true,
      orderId: outcome.order.id,
      totalAmount: parseFloat(outcome.order.totalAmount),
      itemsCount: outcome.createdItems.reduce((sum, i) => sum + i.quantity, 0),
      stationsNotified: outcome.touchedStations,
      comandaCode: outcome.comandaCode,
      guestName: outcome.guestName,
      ...(outcome.tagLink ? { tagReplacement: outcome.tagLink } : {})
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    if (tagReplacement && ['P2002', 'P2034'].includes(error.code)) {
      return res.status(409).json({ error: 'A pulseira ou a comanda mudou. Busque a comanda novamente.' });
    }
    if (tagReplacement) console.error('Falha ao trocar TAG NFC:', error.code || error.name);
    else console.error('Erro ao registrar pedido de consumo:', error);
    return res.status(500).json({ error: 'Erro interno ao lançar pedido na comanda.' });
  }
};

export const getBarPresence = async (req, res) => {
  try {
    return res.json(await getUnitBarPresence(prisma, req.user));
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error('Erro ao consultar lotação no tablet:', error);
    return res.status(500).json({ error: 'Erro interno ao consultar lotação.' });
  }
};

export const getBarQueue = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const role = req.user.role;
    const rawStation = String(req.query.station || '').trim().toUpperCase();

    let stationFilter;
    if (role === 'ATTENDANT') {
      stationFilter = 'SOFT';
    } else if (role === 'BARMAN') {
      stationFilter = 'PREP';
    } else {
      stationFilter = rawStation === 'SOFT' || rawStation === 'PREP'
        ? rawStation
        : { in: ['SOFT', 'PREP'] };
    }

    const pendingItems = await prisma.orderItem.findMany({
      where: {
        voidedAt: null,
        fulfillmentStatus: 'PENDING',
        fulfillmentStation: stationFilter,
        order: {
          status: { not: 'CANCELLED' },
          shift: { unitId }
        }
      },
      include: {
        order: {
          include: {
            checkIn: {
              include: {
                player: true,
                clientAccount: { select: { username: true } },
                locker: true
              }
            }
          }
        },
        product: {
          include: {
            category: true,
            ingredients: {
              orderBy: { position: 'asc' }
            },
            productStockComponentRecords: {
              include: { inventoryItem: true }
            }
          }
        }
      },
      orderBy: [
        { order: { createdAt: 'asc' } },
        { id: 'asc' }
      ]
    });

    const formatted = pendingItems.map((item) => ({
      id: item.id,
      orderId: item.orderId,
      productId: item.productId,
      productName: item.labelSnapshot || item.product.name,
      baseProductName: item.product.name,
      category: item.product.category?.name || '',
      quantity: item.quantity,
      note: item.note || '',
      station: item.fulfillmentStation,
      status: item.fulfillmentStatus,
      requestedAt: item.order.createdAt,
      guestName: item.order.checkIn.player?.nickname || 'Cliente',
      clientUsername: item.order.checkIn.clientAccount?.username || null,
      comandaCode: item.order.checkIn.comandaCode,
      playerUuid: item.order.checkIn.playerId,
      playerDcode: item.order.checkIn.player?.dcode || '',
      lockerNumber: item.order.checkIn.locker?.number || null,
      imageBase64: item.product.imageBase64 || null,
      allergyAlert: item.product.allergyAlert || '',
      recipe: {
        preparationMethod: item.product.preparationMethod || '',
        ingredients: (item.product.ingredients || []).map((ing) => ing.name),
        stockComponents: (item.product.productStockComponentRecords || []).map((comp) => ({
          id: comp.id,
          name: comp.inventoryItem?.name || '',
          quantity: parseFloat(comp.quantity),
          unit: comp.inventoryItem?.measureUnit || 'UN'
        }))
      }
    }));

    return res.json(formatted);
  } catch (error) {
    console.error('Erro ao buscar fila do bar:', error);
    return res.status(500).json({ error: 'Erro interno ao carregar fila de pedidos.' });
  }
};

export const deliverQueueItem = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const actorRole = req.user.role;
    const { orderItemId } = req.params;

    const now = new Date();

    const result = await prisma.$transaction(async (tx) => {
      const target = await tx.orderItem.findFirst({
        where: { id: orderItemId, order: { shift: { unitId } } },
        select: { order: { select: { checkInId: true } } }
      });
      if (!target) throw { status: 404, message: 'Pedido não encontrado nesta unidade.' };
      await lockOpenCheckIns(tx, unitId, [target.order.checkInId]);
      const existing = await tx.orderItem.findFirst({
        where: {
          id: orderItemId,
          voidedAt: null,
          order: {
            shift: { unitId }
          }
        },
        include: {
          order: {
            select: {
              checkInId: true,
              checkIn: { select: { comandaCode: true } }
            }
          },
          product: {
            include: { productStockComponentRecords: true }
          }
        }
      });

      if (!existing) {
        throw { status: 404, message: 'Pedido não encontrado nesta unidade.' };
      }

      if (!canDeliverStation(actorRole, existing.fulfillmentStation)) {
        throw { status: 403, message: 'Seu perfil não possui permissão para baixar pedidos desta estação.' };
      }

      const updated = await tx.orderItem.updateMany({
        where: {
          id: orderItemId,
          voidedAt: null,
          fulfillmentStatus: 'PENDING'
        },
        data: {
          fulfillmentStatus: 'DELIVERED',
          consumedAt: now,
          deliveredAt: now,
          deliveredById: actorId
        }
      });

      if (updated.count !== 1) {
        throw { status: 409, message: 'Este item já foi marcado como entregue ou cancelado.' };
      }

      await confirmOrderItemStockTx(tx, {
        unitId,
        orderItemId: existing.id,
        actorId,
        reason: `Consumo ${existing.order.checkIn?.comandaCode || ''} · ${existing.labelSnapshot || existing.product?.name || 'Item'}`.trim(),
        product: existing.product,
        soldQuantity: existing.quantity,
        now
      });

      return {
        checkInId: existing.order.checkInId,
        station: existing.fulfillmentStation
      };
    }, { isolationLevel: 'ReadCommitted' });

    const io = req.app.get('io');
    if (io) {
      io.emit('bar_queue_updated', {
        unitId,
        stations: [result.station]
      });
      io.emit('consumption_updated', {
        unitId,
        checkInId: result.checkInId
      });
      io.emit('stock_updated', { unitId });
    }

    return res.json({
      success: true,
      orderItemId,
      station: result.station,
      deliveredAt: now
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('Erro ao confirmar entrega do pedido:', error);
    return res.status(500).json({ error: 'Erro interno ao marcar pedido como entregue.' });
  }
};
