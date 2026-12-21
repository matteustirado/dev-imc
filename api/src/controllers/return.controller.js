import { hasActiveBlock, noActiveBlockWhere, blockFields } from '../services/clientBlockValidity.service.js';
import { claimAvailableLocker, claimCheckInReturn } from '../services/admissionClaims.service.js';
import prisma from '../config/db.js';
import { claimWristbandTx, isNfcTagProduct } from '../services/wristbandReplacement.service.js';
import {
  checkVoucherEligibility,
  calculateVoucherEffect
} from '../services/voucherEngine.service.js';

const DEFAULT_RETURN_LIMIT_MINUTES = 1440;

function isAdditionalProduct(product) {
  if (!product) return false;
  return (
    product.kind === 'ADDITIONAL' ||
    product.category?.group === 'Adicionais' ||
    product.category?.group === 'Serviços'
  );
}

async function getUnitReturnSettings(unitId, txClient = prisma) {
  const settings = await txClient.unitSettings.findUnique({
    where: { unitId }
  });

  const returnsEnabled = settings ? Boolean(settings.returnsEnabled) : true;
  const rawLimit = Number(settings?.returnTimeLimit);
  const returnTimeLimit =
    Number.isFinite(rawLimit) && rawLimit > 0 ? rawLimit : DEFAULT_RETURN_LIMIT_MINUTES;
  const nfcEnabled = settings ? Boolean(settings.nfcEnabled) : true;
  const wristbandDeposit = nfcEnabled && settings?.lostCardFeeActive
    ? parseFloat(settings.lostCardFeeValue || 0)
    : 0;

  return {
    returnsEnabled,
    returnTimeLimit,
    nfcEnabled,
    wristbandDeposit
  };
}

export const getEligibleReturns = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const now = new Date();
    const config = await getUnitReturnSettings(unitId);

    if (!config.returnsEnabled) {
      return res.json({
        ...config,
        items: []
      });
    }

    const closedCheckIns = await prisma.checkIn.findMany({
      where: {
        status: 'CLOSED',
        returnUntil: { gt: now },
        shift: { unitId },
        player: noActiveBlockWhere(now),
        OR: [{ clientAccountId: null }, { clientAccount: noActiveBlockWhere(now) }]
      },
      include: {
        player: true,
        locker: {
          include: { tier: true }
        }
      },
      orderBy: { checkoutAt: 'desc' }
    });

    const items = closedCheckIns.map((ci) => ({
      id: ci.id,
      comandaCode: ci.comandaCode,
      locale: ci.locale || 'pt',
      guestName: ci.player?.nickname || 'Cliente',
      playerDcode: ci.player?.dcode || '',
      oldLockerId: ci.lockerId,
      oldLockerNumber: ci.locker?.number || null,
      oldLockerTierId: ci.locker?.tierId || null,
      oldLockerTierName: ci.locker?.tier?.name || '?',
      oldLockerPrice: ci.locker?.tier ? parseFloat(ci.locker.tier.price) : 0,
      checkoutAt: ci.checkoutAt,
      returnUntil: ci.returnUntil
    }));

    return res.json({
      ...config,
      items
    });
  } catch (error) {
    console.error('Erro ao buscar retornos elegíveis:', error);
    return res.status(500).json({ error: 'Erro interno ao buscar comandas elegíveis para retorno.' });
  }
};

export const reopenCheckIn = async (req, res) => {
  const unitId = req.user.unitId;
  const actorId = req.user.id;
  const {
    checkInId,
    shiftId,
    nfcHash,
    lockerId,
    lockerTierId,
    lockerDraftId,
    voucherCode,
    items = []
  } = req.body;

  if (!checkInId) {
    return res.status(400).json({ error: 'Selecione a comanda para reabertura.' });
  }

  if (!lockerId && !lockerTierId) {
    return res.status(400).json({ error: 'Selecione um armário ou tamanho de armário obrigatório.' });
  }

  try {
    const now = new Date();

    const outcome = await prisma.$transaction(async (tx) => {
      const config = await getUnitReturnSettings(unitId, tx);

      if (!config.returnsEnabled) {
        throw { status: 403, message: 'Os retornos estão desativados nas configurações do sistema.' };
      }

      const activeShift = shiftId
        ? await tx.shift.findFirst({ where: { id: shiftId, unitId, openedById: actorId, status: 'OPEN' } })
        : await tx.shift.findFirst({ where: { unitId, openedById: actorId, status: 'OPEN' }, orderBy: { openedAt: 'desc' } });

      if (!activeShift) {
        throw { status: 400, message: 'Você precisa abrir o seu caixa antes de processar um retorno.' };
      }

      const originalCheckIn = await tx.checkIn.findFirst({
        where: { id: checkInId, shift: { unitId } },
        include: {
          player: true,
          clientAccount: { select: { ...blockFields } },
          locker: { include: { tier: true } }
        }
      });

      if (!originalCheckIn) {
        throw { status: 404, message: 'Comanda não encontrada nesta unidade.' };
      }

      if (originalCheckIn.status !== 'CLOSED') {
        throw { status: 409, message: 'Esta comanda não está encerrada para reabertura.' };
      }

      if (!originalCheckIn.returnUntil || new Date(originalCheckIn.returnUntil) <= now) {
        throw { status: 400, message: 'O prazo de retorno desta comanda já expirou.' };
      }

      if (hasActiveBlock(originalCheckIn.player) || hasActiveBlock(originalCheckIn.clientAccount)) {
        throw { status: 403, message: 'Este cliente possui bloqueio ativo e não pode retornar.' };
      }

      let wristband = null;
      if (config.nfcEnabled) {
        const cleanHash = String(nfcHash || '').trim();
        if (!cleanHash) {
          throw { status: 400, message: 'A leitura e vinculação da nova pulseira NFC são obrigatórias.' };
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

      let newLocker = null;
      let lockerCandidates = [];
      if (lockerId) {
        newLocker = await tx.locker.findFirst({
          where: { id: lockerId, unitId },
          include: { tier: true }
        });
        if (!newLocker) {
          throw { status: 404, message: 'Armário selecionado não encontrado.' };
        }
        if (newLocker.status !== 'AVAILABLE') {
          throw { status: 409, message: `O armário #${newLocker.number} já foi ocupado ou está indisponível.` };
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

      newLocker = await claimAvailableLocker(tx, {
        unitId,
        actorId,
        draftId: lockerDraftId,
        candidates: newLocker ? [newLocker] : lockerCandidates
      });

      const oldLockerPrice = originalCheckIn.locker?.tier ? parseFloat(originalCheckIn.locker.tier.price) : 0;
      const newLockerPrice = newLocker.tier ? parseFloat(newLocker.tier.price) : 0;
      const lockerDiff = Math.max(0, Number((newLockerPrice - oldLockerPrice).toFixed(2)));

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
      let discountAmount = 0;
      const freeAllowanceMap = new Map();

      const cleanVoucherCode = String(voucherCode || '').trim().toUpperCase();
      if (cleanVoucherCode) {
        const voucher = await tx.coupon.findFirst({
          where: { unitId, code: cleanVoucherCode },
          include: {
            weekDays: true,
            couponBenefitItemRecords: {
              include: {
                product: true
              }
            },
            _count: {
              select: { couponRedemptionRecords: true }
            }
          }
        });

        const eligibility = await checkVoucherEligibility(voucher, now, tx);
        if (!eligibility.valid) {
          throw { status: 400, message: eligibility.reason };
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
          orderLines.push({
            productId: product.id,
            product,
            quantity: freeUnits,
            unitPrice: 0,
            totalPrice: 0,
            labelSnapshot: `${product.name} (Voucher ${appliedVoucher.code})`,
            note: `Cortesia Voucher ${appliedVoucher.code}`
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
        const effect = calculateVoucherEffect(appliedVoucher, {
          entryPrice: 0,
          lockerPrice: lockerDiff,
          consumptionSubtotal: additionalsSubtotal,
          items: orderLines.map((l) => ({
            productId: l.productId,
            name: l.product.name,
            category: l.product.category?.name || '',
            quantity: l.quantity,
            unitPrice: l.unitPrice
          }))
        });

        discountAmount = effect.discountAmount;
      }

      await claimCheckInReturn(tx, {
        checkIn: originalCheckIn,
        now: new Date(),
        data: {
          status: 'OPEN',
          shiftId: activeShift.id,
          wristbandId: wristband?.id || null,
          lockerId: newLocker.id,
          couponId: appliedVoucher?.id || originalCheckIn.couponId,
          entryPrice: lockerDiff,
          entryDiscount: discountAmount > 0 ? discountAmount : null,
          checkoutAt: null,
          returnUntil: null
        }
      });

      const reopenedCheckIn = await tx.checkIn.findUniqueOrThrow({
        where: { id: originalCheckIn.id },
        include: {
          player: true,
          wristband: true,
          locker: { include: { tier: true } }
        }
      });

      await tx.checkInEvent.create({
        data: {
          checkInId: reopenedCheckIn.id,
          shiftId: activeShift.id,
          actorId,
          wristbandId: wristband?.id || null,
          lockerId: newLocker.id,
          kind: 'REOPENED',
          note: lockerDiff > 0
            ? `Retorno com upgrade de armário (+R$ ${lockerDiff.toFixed(2)})`
            : 'Retorno dentro do prazo'
        }
      });

      if (wristband) {
        await tx.checkInEvent.create({
          data: {
            checkInId: reopenedCheckIn.id,
            shiftId: activeShift.id,
            actorId,
            wristbandId: wristband.id,
            kind: 'WRISTBAND_LINKED',
            note: `Nova pulseira ${wristband.nfcUid || wristband.number}`
          }
        });
      }

      await tx.checkInEvent.create({
        data: {
          checkInId: reopenedCheckIn.id,
          shiftId: activeShift.id,
          actorId,
          lockerId: newLocker.id,
          kind: 'LOCKER_ASSIGNED',
          note: `Armário #${newLocker.number} (${newLocker.tier?.name || '?'})`
        }
      });

      if (appliedVoucher) {
        await tx.couponRedemption.create({
          data: {
            couponId: appliedVoucher.id,
            checkInId: reopenedCheckIn.id,
            discount: discountAmount
          }
        });

        if (appliedVoucher.validityType === 'individual') {
          await tx.coupon.update({
            where: { id: appliedVoucher.id },
            data: { isUsed: true }
          });
        }
      }

      if (orderLines.length > 0) {
        const orderTotal = Number(
          orderLines.reduce((sum, line) => sum + line.totalPrice, 0).toFixed(2)
        );

        const order = await tx.order.create({
          data: {
            checkInId: reopenedCheckIn.id,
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
                reason: `Retorno ${reopenedCheckIn.comandaCode} · ${line.labelSnapshot}`
              }
            });
          }
        }
      }

      const grandTotal = Number(
        Math.max(0, lockerDiff + config.wristbandDeposit + additionalsSubtotal - discountAmount).toFixed(2)
      );

      return {
        checkIn: reopenedCheckIn,
        hasOrderLines: orderLines.length > 0,
        summary: {
          guestName: reopenedCheckIn.player?.nickname || 'Cliente',
          locale: reopenedCheckIn.locale || 'pt',
          comandaCode: reopenedCheckIn.comandaCode,
          lockerNumber: newLocker.number,
          lockerLabel: newLocker.tier ? `Tamanho ${newLocker.tier.name}` : 'Armário',
          totalAmount: grandTotal,
          nfcLinked: Boolean(wristband)
        }
      };
    });

    const io = req.app.get('io');
    if (io) {
      io.emit('return_reopened', { unitId, checkInId: outcome.checkIn.id });
      io.emit('lockers_updated', { unitId });
      if (voucherCode) io.emit('vouchers_updated', { unitId });
      if (outcome.hasOrderLines) io.emit('stock_updated', { unitId });
    }

    return res.status(200).json({
      success: true,
      checkIn: outcome.checkIn,
      summary: outcome.summary
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('Erro ao processar retorno:', error);
    return res.status(500).json({ error: 'Erro interno ao reabrir comanda.' });
  }
};

export const blockReturns = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const { checkInId } = req.body || {};

    if (checkInId) {
      const target = await prisma.checkIn.findFirst({
        where: { id: checkInId, shift: { unitId }, status: 'CLOSED' }
      });

      if (!target) {
        return res.status(404).json({ error: 'Comanda encerrada não encontrada.' });
      }

      await prisma.$transaction(async (tx) => {
        await tx.checkIn.update({
          where: { id: checkInId },
          data: { returnUntil: null }
        });

        await tx.auditEvent.create({
          data: {
            unitId,
            actorId,
            action: 'RETURN_BLOCKED_SINGLE',
            entityType: 'CheckIn',
            entityId: target.id,
            details: { comandaCode: target.comandaCode }
          }
        });
      });

      const io = req.app.get('io');
      if (io) io.emit('returns_updated', { unitId });

      return res.json({ success: true, blockedCount: 1 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const resUpdate = await tx.checkIn.updateMany({
        where: {
          status: 'CLOSED',
          returnUntil: { gt: new Date() },
          shift: { unitId }
        },
        data: { returnUntil: null }
      });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: 'RETURNS_BLOCKED_ALL',
          entityType: 'Unit',
          entityId: unitId,
          details: { blockedCount: resUpdate.count }
        }
      });

      return resUpdate;
    });

    const io = req.app.get('io');
    if (io) io.emit('returns_updated', { unitId });

    return res.json({ success: true, blockedCount: updated.count });
  } catch (error) {
    console.error('Erro ao bloquear retornos:', error);
    return res.status(500).json({ error: 'Erro interno ao bloquear retornos.' });
  }
};
