import { hasActiveBlock, blockFields } from '../services/clientBlockValidity.service.js';
import { claimAvailableLocker } from '../services/admissionClaims.service.js';
import prisma from '../config/db.js';
import { claimWristbandTx, isNfcTagProduct } from '../services/wristbandReplacement.service.js';
import { isQaUnit, isQaShift, resolveQaClientCode } from '../services/qaShift.service.js';
import {
  checkVoucherEligibility,
  evaluateClientCriteria,
  calculateVoucherEffect,
  findEligibleAutoVouchersForClient
} from '../services/voucherEngine.service.js';
import { claimGroupStep, createNextGroupStep, isGroupStep, lockCouponForCheckIn, runGroupBatch } from '../services/groupAdmission.service.js';
import { resolveAdmissionPricing } from '../services/pricing.service.js';
import { invalidatePublicSiteCache } from './publicSite.controller.js';

const MONTH_LETTERS = ['J', 'F', 'R', 'B', 'M', 'U', 'L', 'A', 'S', 'O', 'N', 'D'];
const MASK_PRIME = 67349;
const PERMUTATION_MODULO = 100000;
const ALLOWED_CLIENT_LOCALES = new Set(['pt', 'en', 'es']);

function normalizeClientLocale(raw) {
  const clean = String(raw || '').trim().toLowerCase().slice(0, 2);
  return ALLOWED_CLIENT_LOCALES.has(clean) ? clean : 'pt';
}

function isAdditionalProduct(product) {
  if (!product) return false;
  return (
    product.kind === 'ADDITIONAL' ||
    product.category?.group === 'Adicionais' ||
    product.category?.group === 'Serviços'
  );
}

function getZonedMonthYear(date = new Date(), timeZone = 'America/Sao_Paulo') {
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: timeZone || 'America/Sao_Paulo',
      year: 'numeric',
      month: 'numeric'
    });
    const parts = Object.fromEntries(formatter.formatToParts(date).map((p) => [p.type, p.value]));
    return {
      year: Number(parts.year),
      month: Number(parts.month)
    };
  } catch {
    return {
      year: date.getFullYear(),
      month: date.getMonth() + 1
    };
  }
}

function buildClientCode(sequence, monthLetter, yearStr) {
  const permuted = ((sequence * MASK_PRIME) % PERMUTATION_MODULO)
    .toString()
    .padStart(5, '0');
  return `${monthLetter}${permuted}${yearStr}`;
}

async function resolveNextClientCode(unitId, now = new Date(), txClient = prisma) {
  const unit = await txClient.unit.findUnique({
    where: { id: unitId },
    select: { timezone: true }
  });

  const { year, month } = getZonedMonthYear(now, unit?.timezone || 'America/Sao_Paulo');
  const monthLetter = MONTH_LETTERS[month - 1] || 'J';
  const yearStr = String(year).slice(-2).padStart(2, '0');

  const agg = await txClient.player.aggregate({
    where: {
      dcode: {
        startsWith: monthLetter,
        endsWith: yearStr
      }
    },
    _max: { monthSequence: true }
  });

  let sequence = (agg._max.monthSequence || 0) + 1;

  for (let attempt = 0; attempt < 200; attempt++) {
    const code = buildClientCode(sequence, monthLetter, yearStr);
    const [existingCheckIn, existingPlayer] = await Promise.all([
      txClient.checkIn.findUnique({ where: { comandaCode: code }, select: { id: true } }),
      txClient.player.findUnique({ where: { dcode: code }, select: { id: true } })
    ]);

    if (!existingCheckIn && !existingPlayer) {
      return { code, monthSequence: sequence };
    }
    sequence += 1;
  }

  throw new Error('Não foi possível gerar um código de cliente único.');
}

function isClientCodeCollision(error) {
  if (error?.code !== 'P2002') return false;
  const target = Array.isArray(error.meta?.target)
    ? error.meta.target.join(',')
    : String(error.meta?.target || '');
  return target.includes('comandaCode') || target.includes('dcode');
}

export const prepareCheckIn = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const now = new Date();

    const [pricing, nextClient] = await Promise.all([
      resolveAdmissionPricing(unitId, now),
      isQaUnit(prisma, unitId).then((qa) => qa ? resolveQaClientCode(prisma) : resolveNextClientCode(unitId, now))
    ]);

    return res.json({
      comandaCode: nextClient.code,
      entryPrice: pricing.entryPrice,
      baseEntryPrice: pricing.baseEntryPrice,
      priceRuleLabel: pricing.priceRuleLabel,
      nfcEnabled: pricing.nfcEnabled,
      wristbandDeposit: pricing.wristbandDeposit
    });
  } catch (error) {
    console.error('Erro ao preparar check-in:', error);
    return res.status(500).json({ error: 'Erro interno ao preparar sessão de check-in.' });
  }
};

export const checkWristbandAvailability = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const rawHash = String(req.params.hash || '').trim();

    if (!rawHash) {
      return res.status(400).json({ available: false, error: 'Hash ou código da pulseira inválido.' });
    }

    const wristband = await prisma.wristband.findFirst({
      where: {
        OR: [{ nfcUid: rawHash }, { number: rawHash }]
      },
      include: {
        checkIns: {
          where: { status: 'OPEN' },
          take: 1,
          select: {
            id: true,
            comandaCode: true,
            player: { select: { nickname: true, dcode: true } }
          }
        }
      }
    });

    if (wristband) {
      if (wristband.unitId && wristband.unitId !== unitId) {
        return res.status(409).json({
          available: false,
          error: 'Esta pulseira pertence a outra unidade.'
        });
      }

      if (wristband.status === 'IN_USE' || wristband.checkIns.length > 0) {
        const active = wristband.checkIns[0];
        return res.status(409).json({
          available: false,
          error: active
            ? `Pulseira já vinculada à comanda ${active.comandaCode} (${active.player?.nickname || 'Cliente'}).`
            : 'Esta pulseira já está em uso.',
          activeCheckIn: active || null
        });
      }

      if (wristband.status === 'LOST' || wristband.status === 'MAINTENANCE') {
        return res.status(409).json({
          available: false,
          error: 'Esta pulseira está bloqueada ou marcada como perdida/manutenção.'
        });
      }
    }

    return res.json({
      available: true,
      hash: rawHash,
      wristband: wristband
        ? { id: wristband.id, number: wristband.number, nfcUid: wristband.nfcUid }
        : null
    });
  } catch (error) {
    console.error('Erro ao verificar pulseira:', error);
    return res.status(500).json({ available: false, error: 'Erro interno ao validar pulseira.' });
  }
};

export const lookupActiveCheckIn = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const rawQuery = String(req.query.q || '').trim();

    if (!rawQuery) {
      return res.status(400).json({ error: 'Informe a hash NFC, código da comanda ou número do armário.' });
    }

    const upperQuery = rawQuery.toUpperCase();

    const checkIn = await prisma.checkIn.findFirst({
      where: {
        status: 'OPEN',
        shift: { unitId },
        OR: [
          { comandaCode: upperQuery },
          { wristband: { nfcUid: rawQuery } },
          { wristband: { number: rawQuery } },
          { locker: { number: rawQuery, unitId } },
          { player: { dcode: upperQuery } }
        ]
      },
      include: {
        player: true,
        wristband: true,
        locker: { include: { tier: true } },
        orders: {
          include: {
            items: {
              where: { voidedAt: null },
              include: { product: true }
            }
          }
        }
      }
    });

    if (!checkIn) {
      return res.status(404).json({ error: 'Nenhuma comanda aberta encontrada para este identificador.' });
    }

    return res.json({ checkIn });
  } catch (error) {
    console.error('Erro ao localizar check-in:', error);
    return res.status(500).json({ error: 'Erro interno ao localizar cliente.' });
  }
};

export const getActiveCheckIns = async (req, res) => {
  try {
    const unitId = req.user.unitId;

    const checkIns = await prisma.checkIn.findMany({
      where: {
        status: 'OPEN',
        shift: { unitId }
      },
      include: {
        player: true,
        wristband: true,
        locker: { include: { tier: true } }
      },
      orderBy: { createdAt: 'desc' }
    });

    return res.json(checkIns);
  } catch (error) {
    console.error('Erro ao listar check-ins ativos:', error);
    return res.status(500).json({ error: 'Erro interno ao listar check-ins ativos.' });
  }
};

async function registerCheckIn(tx, { unitId, actorId, now, groupBatch = false, continuationId = '', payload }) {
  const {
    guestName,
    locale,
    nfcHash,
    lockerId,
    lockerTierId,
    lockerDraftId,
    shiftId,
    voucherCode,
    voucherId,
    clientAccountId: requestedClientAccountId,
    items = []
  } = payload;

  const cleanGuestName = String(guestName || '').trim();
  const clientLocale = normalizeClientLocale(locale);

  if (!cleanGuestName) {
    throw { status: 400, message: 'O nome do cliente é obrigatório.' };
  }

  if (!lockerId && !lockerTierId) {
    throw { status: 400, message: 'Selecione um armário ou tamanho de armário obrigatório.' };
  }

  const activeShift = shiftId
    ? await tx.shift.findFirst({ where: { id: shiftId, unitId, openedById: actorId, status: 'OPEN' } })
    : await tx.shift.findFirst({ where: { unitId, openedById: actorId, status: 'OPEN' }, orderBy: { openedAt: 'desc' } });

  if (!activeShift) {
    throw { status: 400, message: 'Você precisa abrir o seu caixa antes de registrar um check-in.' };
  }

  const pricing = await resolveAdmissionPricing(unitId, now, tx);

  let wristband = null;
  if (pricing.nfcEnabled) {
    const cleanHash = String(nfcHash || '').trim();
    if (!cleanHash) {
      throw { status: 400, message: 'A leitura e vinculação da pulseira NFC são obrigatórias.' };
    }

    const existingWristband = await tx.wristband.findFirst({
      where: { OR: [{ nfcUid: cleanHash }, { number: cleanHash }] },
      include: {
        checkIns: { where: { status: 'OPEN' }, take: 1 }
      }
    });

    if (existingWristband) {
      if (existingWristband.unitId && existingWristband.unitId !== unitId) {
        throw { status: 409, message: 'Esta pulseira pertence a outra unidade.' };
      }
      if (existingWristband.status === 'IN_USE' || existingWristband.checkIns.length > 0) {
        throw { status: 409, message: 'Esta pulseira NFC já está vinculada a uma comanda aberta.' };
      }
      if (existingWristband.status === 'LOST' || existingWristband.status === 'MAINTENANCE') {
        throw { status: 409, message: 'Esta pulseira está indisponível para uso.' };
      }

      wristband = await claimWristbandTx(tx, existingWristband, { unitId, uid: cleanHash });
    } else {
      wristband = await tx.wristband.create({
        data: {
          number: cleanHash,
          nfcUid: cleanHash,
          status: 'IN_USE',
          unitId
        }
      });
    }
  }

  let locker = null;
  let lockerCandidates = [];
  if (lockerId) {
    locker = await tx.locker.findFirst({
      where: { id: lockerId, unitId },
      include: { tier: true }
    });
    if (!locker) {
      throw { status: 404, message: 'Armário selecionado não encontrado.' };
    }
    if (locker.status !== 'AVAILABLE') {
      throw { status: 409, message: `O armário #${locker.number} já foi ocupado ou está indisponível.` };
    }
  } else {
    const availableLockers = await tx.locker.findMany({
      where: { unitId, tierId: lockerTierId, status: 'AVAILABLE' },
      include: { tier: true },
      orderBy: [{ positionX: 'asc' }, { number: 'asc' }]
    });

    if (availableLockers.length === 0) {
      throw { status: 409, message: 'Não há armários disponíveis neste tamanho no momento.' };
    }

    availableLockers.sort((a, b) => {
      const posA = a.positionX ?? Number.MAX_SAFE_INTEGER;
      const posB = b.positionX ?? Number.MAX_SAFE_INTEGER;
      if (posA !== posB) return posA - posB;
      return (parseInt(a.number, 10) || 0) - (parseInt(b.number, 10) || 0);
    });

    lockerCandidates = availableLockers;
  }

  locker = await claimAvailableLocker(tx, {
    unitId,
    actorId,
    draftId: lockerDraftId,
    candidates: locker ? [locker] : lockerCandidates
  });

  const lockerPrice = locker.tier ? parseFloat(locker.tier.price) : 0;

  const requestedItems = Array.isArray(items)
    ? items.filter((i) => i && i.productId && parseInt(i.quantity, 10) > 0)
    : [];

  const productIds = [...new Set(requestedItems.map((i) => i.productId))];
  const dbProducts = productIds.length > 0
    ? await tx.product.findMany({
        where: { id: { in: productIds }, unitId, isActive: true },
        include: {
          category: true,
          productStockComponentRecords: true
        }
      })
    : [];

  if (dbProducts.some((product) => isNfcTagProduct(product.name))) {
      throw { status: 400, message: 'Lance a TAG NFC na opção Consumo de uma comanda aberta.' };
    }
    const productMap = new Map(dbProducts.map((p) => [p.id, p]));

  let appliedVoucher = null;
  let matchedClientClaim = null;
  let resolvedClientAccountId = requestedClientAccountId ? String(requestedClientAccountId).trim() : null;
  let resolvedClientRecord = null;
  let voucherEffect = null;
  let entryDiscount = 0;
  let checkInType = 'STANDARD';
  const freeAllowanceMap = new Map();

  if (resolvedClientAccountId) {
    resolvedClientRecord = await tx.clientAccount.findFirst({
      where: { id: resolvedClientAccountId, unitId },
      select: {
        id: true,
        fullName: true,
        username: true,
        birthDate: true,
        createdAt: true,
        ...blockFields
      }
    });
    if (!resolvedClientRecord) {
      resolvedClientAccountId = null;
    } else if (hasActiveBlock(resolvedClientRecord)) {
      throw { status: 403, message: 'Esta conta de cliente está bloqueada.' };
    }
  }

  const cleanVoucherCode = String(voucherCode || '').trim().toUpperCase();
  if (continuationId && (voucherId || voucherCode)) {
    throw { status: 400, message: 'Não combine outro cupom com a sequência do grupo.' };
  }
  const cleanVoucherId = continuationId || String(voucherId || '').trim();

  if (cleanVoucherId || cleanVoucherCode) {
    await lockCouponForCheckIn(tx, { unitId, id: cleanVoucherId, code: cleanVoucherCode });
    const voucher = await tx.coupon.findFirst({
      where: cleanVoucherId
        ? { unitId, id: cleanVoucherId }
        : { unitId, code: cleanVoucherCode },
      include: {
        weekDays: true,
        couponBenefitItemRecords: {
          include: {
            product: true
          }
        },
        issuedClientClaim: {
          include: {
            client: {
              select: {
                id: true,
                fullName: true,
                username: true,
                birthDate: true,
                createdAt: true,
                ...blockFields
              }
            }
          }
        },
        _count: {
          select: { couponRedemptionRecords: true }
        }
      }
    });

    const groupStep = isGroupStep(voucher);
    if (voucher?.benefitType === 'companion_entry' && !groupBatch) {
      throw { status: 400, message: 'Preencha todas as pessoas e confirme o grupo junto.' };
    }
    if (continuationId && !groupStep) {
      throw { status: 404, message: 'Etapa do grupo não encontrada neste caixa.' };
    }
    const eligibility = await checkVoucherEligibility(voucher, now, tx, {
      allowGroup: true,
      allowGroupStep: Boolean(continuationId)
    });
    if (!eligibility.valid) {
      throw { status: 400, message: eligibility.reason };
    }

    if (voucher.issuedClientClaim) {
      if (voucher.issuedClientClaim.status !== 'ACTIVE') {
        throw { status: 400, message: 'Este cupom nominal já foi utilizado ou cancelado.' };
      }
      if (hasActiveBlock(voucher.issuedClientClaim.client)) {
        throw { status: 403, message: 'A conta de cliente vinculada a este cupom está bloqueada.' };
      }
      matchedClientClaim = voucher.issuedClientClaim;
      resolvedClientAccountId = voucher.issuedClientClaim.clientId;
      resolvedClientRecord = voucher.issuedClientClaim.client;
    }

    const clientCriteria = await evaluateClientCriteria(voucher, resolvedClientRecord, now, tx);
    if (!clientCriteria.eligible) {
      throw { status: 400, message: clientCriteria.reason };
    }

    if (groupStep) {
      await claimGroupStep(tx, voucher, {
        unitId, actorId, shiftId: activeShift.id, now, clientAccountId: resolvedClientAccountId
      });
    }

    if (voucher.benefitType === 'free_item') {
      for (const bi of voucher.couponBenefitItemRecords) {
        freeAllowanceMap.set(bi.productId, bi.quantity);
      }
    }

    appliedVoucher = voucher;
  }

  const orderLines = [];
  let additionalsSubtotal = 0;

  for (const reqItem of requestedItems) {
    const product = productMap.get(reqItem.productId);
    if (!product || !product.isAvailable || !isAdditionalProduct(product)) continue;

    const qty = parseInt(reqItem.quantity, 10);
    const unitPrice = product.isFree ? 0 : parseFloat(product.price);
    const freeQuota = freeAllowanceMap.get(product.id) || 0;
    const freeUnits = Math.min(qty, freeQuota);
    const paidUnits = qty - freeUnits;

    if (freeUnits > 0) {
      freeAllowanceMap.set(product.id, freeQuota - freeUnits);
      const voucherLabel = appliedVoucher.code || appliedVoucher.name || 'Voucher';
      orderLines.push({
        productId: product.id,
        product,
        quantity: freeUnits,
        unitPrice: 0,
        totalPrice: 0,
        labelSnapshot: `${product.name} (Voucher ${voucherLabel})`,
        note: `Cortesia Voucher ${voucherLabel}`
      });
    }

    if (paidUnits > 0) {
      const lineTotal = Number((unitPrice * paidUnits).toFixed(2));
      additionalsSubtotal += lineTotal;
      orderLines.push({
        productId: product.id,
        product,
        quantity: paidUnits,
        unitPrice,
        totalPrice: lineTotal,
        labelSnapshot: product.name,
        note: null
      });
    }
  }

  if (appliedVoucher) {
    voucherEffect = calculateVoucherEffect(appliedVoucher, {
      entryPrice: pricing.entryPrice,
      lockerPrice,
      consumptionSubtotal: additionalsSubtotal,
      items: orderLines.map((l) => ({
        productId: l.productId,
        name: l.product.name,
        category: l.product.category?.name || '',
        quantity: l.quantity,
        unitPrice: l.unitPrice
      }))
    });

    entryDiscount = voucherEffect.discountAmount;
    checkInType = appliedVoucher.benefitType === 'vip' ? 'VIP' : 'COUPON';
  }

  const isTest = await isQaShift(tx, unitId, activeShift.id);
  if (isTest && resolvedClientAccountId) {
    throw { status: 400, message: 'Use um cliente avulso fictício no caixa de homologação.' };
  }
  const { code: clientCode, monthSequence } = isTest
    ? await resolveQaClientCode(tx)
    : await resolveNextClientCode(unitId, now, tx);

  const player = await tx.player.create({
    data: {
      nickname: cleanGuestName,
      dcode: clientCode,
      monthSequence,
      isTest,
      isBlocked: false
    }
  });

  const totalEntryCharge = Number((pricing.entryPrice + lockerPrice).toFixed(2));

  const checkIn = await tx.checkIn.create({
    data: {
      comandaCode: clientCode,
      playerId: player.id,
      clientAccountId: resolvedClientAccountId,
      wristbandId: wristband?.id || null,
      lockerId: locker.id,
      shiftId: activeShift.id,
      isTest,
      couponId: appliedVoucher?.id || null,
      type: checkInType,
      status: 'OPEN',
      locale: clientLocale,
      entryPrice: totalEntryCharge,
      entryDiscount: entryDiscount > 0 ? entryDiscount : null
    },
    include: {
      player: true,
      wristband: true,
      locker: { include: { tier: true } }
    }
  });

  await tx.checkInEvent.create({
    data: {
      checkInId: checkIn.id,
      shiftId: activeShift.id,
      actorId,
      wristbandId: wristband?.id || null,
      lockerId: locker.id,
      kind: 'OPENED',
      note: pricing.priceRuleLabel
    }
  });

  if (wristband) {
    await tx.checkInEvent.create({
      data: {
        checkInId: checkIn.id,
        shiftId: activeShift.id,
        actorId,
        wristbandId: wristband.id,
        kind: 'WRISTBAND_LINKED',
        note: `Hash ${wristband.nfcUid || wristband.number}`
      }
    });
  }

  await tx.checkInEvent.create({
    data: {
      checkInId: checkIn.id,
      shiftId: activeShift.id,
      actorId,
      lockerId: locker.id,
      kind: 'LOCKER_ASSIGNED',
      note: `Armário #${locker.number} (${locker.tier?.name || '?'})`
    }
  });

  let groupContinuation = null;
  if (appliedVoucher) {
    await tx.couponRedemption.create({
      data: {
        couponId: appliedVoucher.id,
        checkInId: checkIn.id,
        discount: entryDiscount
      }
    });

    if (appliedVoucher.validityType === 'individual' && !isGroupStep(appliedVoucher)) {
      await tx.coupon.update({
        where: { id: appliedVoucher.id },
        data: { isUsed: true }
      });
    }

    if (matchedClientClaim) {
      await tx.clientVoucherClaim.update({
        where: { id: matchedClientClaim.id },
        data: { status: 'USED', usedAt: now }
      });
    }

    groupContinuation = await createNextGroupStep(tx, {
      voucher: appliedVoucher, checkInId: checkIn.id, unitId, actorId,
      shiftId: activeShift.id, now, clientAccountId: resolvedClientAccountId
    });
  }

  if (orderLines.length > 0) {
    const orderTotal = Number(
      orderLines.reduce((sum, line) => sum + line.totalPrice, 0).toFixed(2)
    );

    const order = await tx.order.create({
      data: {
        checkInId: checkIn.id,
        shiftId: activeShift.id,
        userId: actorId,
        totalAmount: orderTotal,
        status: 'UNPAID'
      }
    });

    for (const line of orderLines) {
      const createdItem = await tx.orderItem.create({
        data: {
          orderId: order.id,
          productId: line.productId,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          totalPrice: line.totalPrice,
          labelSnapshot: line.labelSnapshot,
          note: line.note
        }
      });

      const components = line.product?.productStockComponentRecords || [];
      for (const comp of components) {
        const deductQty = parseFloat(comp.quantity) * line.quantity;
        if (deductQty <= 0) continue;

        await tx.inventoryItem.update({
          where: { id: comp.inventoryItemId },
          data: {
            currentStock: {
              decrement: deductQty
            }
          }
        });

        await tx.stockMovement.create({
          data: {
            inventoryItemId: comp.inventoryItemId,
            actorId,
            orderItemId: createdItem.id,
            kind: 'CONSUMPTION',
            quantity: deductQty,
            reason: `Check-in ${checkIn.comandaCode} · ${line.labelSnapshot}`
          }
        });
      }
    }
  }

  const grandTotal = Number(
    Math.max(
      0,
      pricing.entryPrice + lockerPrice + pricing.wristbandDeposit + additionalsSubtotal - entryDiscount
    ).toFixed(2)
  );

  return {
    checkIn,
    groupContinuation,
    hasOrderLines: orderLines.length > 0,
    summary: {
      guestName: cleanGuestName,
      locale: checkIn.locale,
      comandaCode: checkIn.comandaCode,
      lockerNumber: locker.number,
      lockerLabel: locker.tier ? `Tamanho ${locker.tier.name}` : 'Armário',
      totalAmount: grandTotal,
      nfcLinked: Boolean(wristband),
      wristbandHash: wristband?.nfcUid || wristband?.number || null
    }
  };
}

export const createCheckin = async (req, res) => {
  const unitId = req.user.unitId;
  const actorId = req.user.id;
  const body = req.body || {};
  const group = Array.isArray(body.members);
  const executeTransaction = () => {
    const now = new Date();
    return prisma.$transaction(async (tx) => {
      const context = { unitId, actorId, now };
      if (group) {
        return runGroupBatch(tx, context, body, (payload, continuationId) =>
          registerCheckIn(tx, { ...context, payload, continuationId, groupBatch: true })
        );
      }
      const outcome = await registerCheckIn(tx, { ...context, payload: body });
      return [outcome];
    }, (group || body.voucherId || body.voucherCode)
      ? { isolationLevel: 'ReadCommitted', ...(group ? { timeout: 15000 } : {}) }
      : undefined);
  };

  try {
    let outcome;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        outcome = await executeTransaction();
        break;
      } catch (err) {
        if ((isClientCodeCollision(err) || err.code === 'P2034') && attempt < 2) {
          continue;
        }
        throw err;
      }
    }

    invalidatePublicSiteCache();

    const io = req.app.get('io');
    if (io) {
      for (const entry of outcome) io.emit('new_checkin', { unitId, checkInId: entry.checkIn.id });
      io.emit('lockers_updated', { unitId });
      if (group || body.voucherCode || body.voucherId) io.emit('vouchers_updated', { unitId });
      if (outcome.some((entry) => entry.hasOrderLines)) io.emit('stock_updated', { unitId });
    }

    return res.status(201).json({
      success: true,
      checkIn: outcome[0].checkIn,
      summary: outcome[0].summary,
      ...(group ? { group: outcome.map(({ checkIn, summary }) => ({ id: checkIn.id, ...summary })) } : {})
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'Recurso já está em uso (Pulseira, Armário ou Comanda).' });
    }
    console.error('Erro no Check-in:', error);
    return res.status(500).json({ error: 'Erro interno ao processar o check-in.' });
  }
};

export const lookupClientByUsername = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const rawUsername = String(req.params.username || '')
      .trim()
      .replace(/^@+/, '')
      .toLowerCase();

    if (!rawUsername) {
      return res.status(400).json({ error: 'Informe um @username para buscar.' });
    }

    const client = await prisma.clientAccount.findFirst({
      where: {
        unitId,
        username: rawUsername
      },
      select: {
        id: true,
        fullName: true,
        username: true,
        avatarUrl: true,
        birthDate: true,
        createdAt: true,
        ...blockFields,
        blockReason: true,
        _count: {
          select: {
            checkIns: true
          }
        }
      }
    });

    if (!client) {
      return res.status(404).json({ error: `Cliente @${rawUsername} não encontrado.` });
    }

    const now = new Date();
    const todayRio = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo'
    }).format(now);
    const todayStartUtc = new Date(`${todayRio}T00:00:00.000Z`);

    let isBirthday = false;
    if (client.birthDate) {
      const birthIso = new Date(client.birthDate).toISOString().slice(0, 10);
      isBirthday = birthIso.slice(5, 10) === todayRio.slice(5, 10);
    }

    const pricing = await resolveAdmissionPricing(unitId, now);

    const eligibleVouchers = [];

    const activeClaims = await prisma.clientVoucherClaim.findMany({
      where: {
        unitId,
        clientId: client.id,
        status: 'ACTIVE',
        eventDate: todayStartUtc
      },
      include: {
        issuedCoupon: {
          include: {
            weekDays: true,
            couponBenefitItemRecords: {
              include: {
                product: { select: { id: true, name: true, price: true } }
              }
            },
            _count: { select: { couponRedemptionRecords: true } }
          }
        }
      },
      orderBy: { issuedAt: 'desc' }
    });

    for (const claim of activeClaims) {
      const coupon = claim.issuedCoupon;
      if (!coupon) continue;
      const baseCheck = await checkVoucherEligibility(coupon, now);
      if (!baseCheck.valid) continue;

      const effect = calculateVoucherEffect(coupon, { entryPrice: pricing.entryPrice });
      const rules = coupon.rules || {};
      eligibleVouchers.push({
        id: coupon.id,
        code: coupon.code,
        name: coupon.name || claim.code,
        badgeLabel: effect.badgeLabel,
        description: String(rules.description || '').trim(),
        discountAmount: effect.discountAmount,
        isVip: coupon.benefitType === 'vip',
        source: 'client_claim',
        criteriaType: 'CLAIM',
        criteriaLabel: 'Cupom do Site'
      });
    }

    const autoMatches = await findEligibleAutoVouchersForClient({
      unitId,
      client,
      entryPrice: pricing.entryPrice,
      now
    });

    for (const match of autoMatches) {
      eligibleVouchers.push({
        id: match.voucher.id,
        code: match.voucher.code || null,
        name: match.voucher.name || 'Benefício Automático',
        badgeLabel: match.effect.badgeLabel,
        description: match.description,
        discountAmount: match.effect.discountAmount,
        isVip: match.voucher.benefitType === 'vip',
        source: 'auto_criteria',
        criteriaType: match.criteriaType,
        criteriaLabel: match.criteriaLabel
      });
    }

    eligibleVouchers.sort((a, b) => {
      if (a.isVip !== b.isVip) return b.isVip ? 1 : -1;
      if (b.discountAmount !== a.discountAmount) return b.discountAmount - a.discountAmount;
      if (a.source !== b.source) return a.source === 'auto_criteria' ? -1 : 1;
      return 0;
    });

    const primaryVoucher = eligibleVouchers[0] || null;

    return res.json({
      client: {
        id: client.id,
        fullName: client.fullName,
        username: client.username,
        avatarUrl: client.avatarUrl || null,
        isBlocked: hasActiveBlock(client),
        blockReason: client.blockReason || '',
        visitsCount: client._count?.checkIns || 0,
        isBirthday
      },
      autoVoucher: primaryVoucher,
      eligibleVouchers,
      autoVoucherCode: primaryVoucher?.code || null,
      autoVoucherId: primaryVoucher?.id || null,
      autoVoucherReason: primaryVoucher?.source || null
    });
  } catch (error) {
    console.error('[CheckIn Client Lookup Error]', error);
    return res.status(500).json({ error: 'Erro ao buscar cliente por @username.' });
  }
};
