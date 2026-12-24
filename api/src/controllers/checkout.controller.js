import prisma from '../config/db.js';
import { snapshotCardFee } from '../services/financeSettings.service.js';
import { syncCashLimitAlert } from '../services/cashLimitAlert.service.js';
import { hasActiveBlock, blockFields } from '../services/clientBlockValidity.service.js';
import { lockCouponForCheckIn } from '../services/groupAdmission.service.js';
import {
  readMoney, settleCheckoutPayments, distributeCheckoutDiscount,
  resolveVoucherClient, lockOpenCheckIns
} from '../services/financialIntegrity.service.js';
import {
  checkVoucherEligibility,
  calculateVoucherEffect, evaluateClientCriteria
} from '../services/voucherEngine.service.js';
import { dispatchNotification } from '../services/notification.service.js';
import {
  confirmOrderItemStockTx,
  releaseOrderItemReservationsTx,
  discardOrderItemStockTx
} from '../services/stockLedger.service.js';

const PAYMENT_METHOD_MAP = {
  PIX: 'PIX',
  'CRÉDITO': 'CREDIT_CARD',
  CREDITO: 'CREDIT_CARD',
  CREDIT_CARD: 'CREDIT_CARD',
  'DÉBITO': 'DEBIT_CARD',
  DEBITO: 'DEBIT_CARD',
  DEBIT_CARD: 'DEBIT_CARD',
  DINHEIRO: 'CASH',
  CASH: 'CASH',
  VIP: 'VIP'
};

const MANAGER_ROLES = ['SUPERVISOR', 'ADMIN', 'DEVELOPER'];
const DEFAULT_RETURN_LIMIT_MINUTES = 1440;

function mapPaymentMethod(raw) {
  const key = String(raw || '').trim().toUpperCase();
  return PAYMENT_METHOD_MAP[key] || null;
}

function getEffectiveStayStart(checkIn) {
  const latestReopen = checkIn?.checkInEventRecords?.[0]?.createdAt;
  return new Date(latestReopen || checkIn.createdAt);
}

export const getCheckoutAccount = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const rawIdentifier = String(req.params.identifier || '').trim();

    if (!rawIdentifier || rawIdentifier.length > 64) {
      return res.status(400).json({ error: 'Informe a pulseira NFC, código da comanda ou número do armário.' });
    }

    const upperIdentifier = rawIdentifier.toUpperCase();

    const checkIn = await prisma.checkIn.findFirst({
      where: {
        status: 'OPEN',
        shift: { unitId },
        OR: [
          { comandaCode: upperIdentifier },
          { wristband: { nfcUid: rawIdentifier } },
          { wristband: { nfcUid: upperIdentifier } },
          { wristband: { number: rawIdentifier } },
          { wristband: { number: upperIdentifier } },
          { locker: { number: rawIdentifier, unitId } },
          { player: { dcode: upperIdentifier } }
        ]
      },
      include: {
        player: true,
        wristband: true,
        locker: { include: { tier: true } },
        checkInEventRecords: {
          where: { kind: 'REOPENED' },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { createdAt: true }
        },
        orders: {
          where: { status: 'UNPAID' },
          orderBy: { createdAt: 'asc' },
          include: {
            items: {
              where: { voidedAt: null },
              include: {
                product: { include: { category: true } }
              }
            }
          }
        }
      }
    });

    if (!checkIn) {
      return res.status(404).json({ error: 'Nenhuma comanda aberta encontrada para este identificador.' });
    }

    const settings = await prisma.unitSettings.findUnique({
      where: { unitId }
    });

    const items = [];

    const nfcEnabled = Boolean(settings?.nfcEnabled);
    const depositFee = nfcEnabled && settings?.lostCardFeeActive && checkIn.wristbandId
      ? parseFloat(settings.lostCardFeeValue || 0)
      : 0;

    if (depositFee > 0) {
      items.push({
        id: 'base-nfc',
        orderItemId: null,
        label: 'Pulseira NFC',
        qty: 1,
        price: depositFee,
        isDeposit: true,
        isFree: false,
        itemType: 'deposit',
        baseKind: 'wristband'
      });
    }

    const entryNet = Math.max(
      0,
      Number((parseFloat(checkIn.entryPrice) - parseFloat(checkIn.entryDiscount || 0)).toFixed(2))
    );

    items.push({
      id: 'base-entry',
      orderItemId: null,
      label: checkIn.locker
        ? `Entrada & Armário #${checkIn.locker.number} (${checkIn.locker.tier?.name || '?'})`
        : 'Entrada',
      qty: 1,
      price: entryNet,
      isDeposit: false,
      isFree: entryNet === 0,
      itemType: 'base',
      baseKind: checkIn.locker ? 'entry_locker' : 'entry',
      lockerNumber: checkIn.locker?.number || null,
      lockerTierName: checkIn.locker?.tier?.name || null
    });

    const stayStart = getEffectiveStayStart(checkIn);
    const hoursElapsed = (Date.now() - stayStart.getTime()) / (1000 * 60 * 60);
    const extraDays = Math.floor(hoursElapsed / 24);
    if (extraDays > 0) {
      const dailyRate = parseFloat(settings?.basePrice || 0);
      if (dailyRate > 0) {
        items.push({
          id: 'base-entry-extra',
          orderItemId: null,
          label: '+24 horas',
          qty: extraDays,
          price: dailyRate,
          isDeposit: false,
          isFree: false,
          itemType: 'base',
          baseKind: 'extra_24h'
        });
      }
    }

    for (const order of checkIn.orders) {
      for (const orderItem of order.items) {
        const unitPrice = parseFloat(orderItem.unitPrice);
        items.push({
          id: `oi-${orderItem.id}`,
          orderItemId: orderItem.id,
          label: orderItem.labelSnapshot || orderItem.product?.name || 'Item',
          qty: orderItem.quantity,
          price: unitPrice,
          isDeposit: false,
          isFree: unitPrice === 0,
          itemType: 'consumption',
          fulfillmentStatus: orderItem.fulfillmentStatus
        });
      }
    }

    return res.json({
      checkInId: checkIn.id,
      comandaCode: checkIn.comandaCode,
      isTest: Boolean(checkIn.isTest),
      locale: checkIn.locale || 'pt',
      guestName: checkIn.player?.nickname || 'Cliente',
      playerDcode: checkIn.player?.dcode || '',
      wristbandId: checkIn.wristbandId,
      wristbandCode: checkIn.wristband?.number || checkIn.comandaCode,
      lockerNumber: checkIn.locker?.number || null,
      lockerTier: checkIn.locker?.tier?.name || null,
      items
    });
  } catch (error) {
    console.error('Erro ao buscar comanda para checkout:', error);
    return res.status(500).json({ error: 'Erro interno ao buscar dados da comanda.' });
  }
};

export const processCheckout = async (req, res) => {
  const unitId = req.user.unitId;
  const actorId = req.user.id;
  const effectiveRole = req.user.effectiveRole || req.user.role;
  const {
    shiftId,
    accounts = [],
    payments = [],
    invoiceCpf = null,
    voucherCode = null,
    voidApprovalIds = [],
    manualDiscounts = []
  } = req.body || {};

  if (!Array.isArray(accounts) || accounts.length === 0 || accounts.length > 4) {
    return res.status(400).json({ error: 'Informe entre 1 e 4 comandas válidas para fechamento.' });
  }

  const checkInIds = accounts.map((a) => String(a?.checkInId || '').trim()).filter(Boolean);
  if (checkInIds.length !== accounts.length || new Set(checkInIds).size !== checkInIds.length) {
    return res.status(400).json({ error: 'Lista de comandas inválida ou duplicada.' });
  }

  if (!Array.isArray(payments) || payments.length > 20) {
    return res.status(400).json({ error: 'Lista de pagamentos inválida.' });
  }

  if (!Array.isArray(manualDiscounts) || manualDiscounts.length > 10) {
    return res.status(400).json({ error: 'Lista de descontos inválida.' });
  }

  if (accounts.some((account) => ['wristbandReturned', 'cancelEntry', 'cancelExtraDays'].some(
    (field) => account?.[field] !== undefined && typeof account[field] !== 'boolean'
  ))) {
    return res.status(400).json({ error: 'Indicadores da comanda inválidos.' });
  }

  const parsedPayments = [];
  for (const p of payments) {
    const mappedMethod = mapPaymentMethod(p?.method);
    if (!mappedMethod) {
      return res.status(400).json({ error: `Forma de pagamento inválida: ${String(p?.method || 'não informada')}.` });
    }
    let rawAmount;
    try {
      rawAmount = readMoney(p?.amount);
    } catch {
      return res.status(400).json({ error: 'Valor de pagamento inválido.' });
    }
    if (mappedMethod === 'VIP' && rawAmount > 0) {
      return res.status(400).json({ error: 'VIP não é uma forma de pagamento.' });
    }
    if (rawAmount > 0) {
      parsedPayments.push({
        method: mappedMethod,
        label: String(p.method),
        amount: Number(rawAmount.toFixed(2))
      });
    }
  }

  const parsedManualDiscounts = [];
  for (const d of manualDiscounts) {
    let rawAmount;
    try {
      rawAmount = readMoney(d?.amount, { positive: true });
    } catch {
      return res.status(400).json({ error: 'Valor de desconto manual inválido.' });
    }
    parsedManualDiscounts.push({
      amount: Number(rawAmount.toFixed(2)),
      reason: String(d?.reason || '').trim().slice(0, 240) || null,
      approvalId: d?.approvalId ? String(d.approvalId).trim() : null
    });
  }

  const preferredVoidApprovalSet = new Set(
    (Array.isArray(voidApprovalIds) ? voidApprovalIds : [])
      .map((id) => String(id || '').trim())
      .filter(Boolean)
  );

  const cleanCpf = invoiceCpf ? String(invoiceCpf).replace(/\D/g, '') : null;
  if (cleanCpf && cleanCpf.length !== 11) {
    return res.status(400).json({ error: 'CPF para comprovante inválido.' });
  }

  try {
    const now = new Date();
    const isManagerOrAbove = MANAGER_ROLES.includes(effectiveRole);
    const twelveHoursAgo = new Date(now.getTime() - 12 * 60 * 60 * 1000);

    const outcome = await prisma.$transaction(async (tx) => {
      const lockedShifts = shiftId
        ? await tx.$queryRaw`
            SELECT \`id\`, \`status\`
            FROM \`Shift\`
            WHERE \`id\` = ${String(shiftId)}
              AND \`unitId\` = ${unitId}
              AND \`openedById\` = ${actorId}
              AND \`status\` = 'OPEN'
            LIMIT 1
            FOR UPDATE
          `
        : await tx.$queryRaw`
            SELECT \`id\`, \`status\`
            FROM \`Shift\`
            WHERE \`unitId\` = ${unitId}
              AND \`openedById\` = ${actorId}
              AND \`status\` = 'OPEN'
            ORDER BY \`openedAt\` DESC
            LIMIT 1
            FOR UPDATE
          `;

      const activeShift = lockedShifts[0];
      if (!activeShift || activeShift.status !== 'OPEN') {
        throw { status: 400, message: 'Você precisa abrir o seu caixa antes de registrar um checkout.' };
      }

      await lockOpenCheckIns(tx, unitId, checkInIds);
      const settings = await tx.unitSettings.findUnique({ where: { unitId } });
      const nfcEnabled = Boolean(settings?.nfcEnabled);
      const depositFee = nfcEnabled && settings?.lostCardFeeActive
        ? parseFloat(settings.lostCardFeeValue || 0)
        : 0;

      const rawReturnMinutes = Number(settings?.returnTimeLimit);
      const returnLimitMinutes =
        Number.isFinite(rawReturnMinutes) && rawReturnMinutes > 0
          ? rawReturnMinutes
          : DEFAULT_RETURN_LIMIT_MINUTES;

      const returnUntil = settings?.returnsEnabled
        ? new Date(now.getTime() + returnLimitMinutes * 60 * 1000)
        : null;

      const dbCheckIns = await tx.checkIn.findMany({
        where: {
          id: { in: checkInIds },
          status: 'OPEN',
          shift: { unitId }
        },
        include: {
          player: true,
          clientAccount: { select: { id: true, birthDate: true, createdAt: true, ...blockFields } },
          wristband: true,
          locker: { include: { tier: true } },
          checkInEventRecords: {
            where: { kind: 'REOPENED' },
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { createdAt: true }
          },
          orders: {
            where: { status: 'UNPAID' },
            include: {
              items: {
                where: { voidedAt: null },
                include: {
                  product: {
                    include: { productStockComponentRecords: true }
                  }
                }
              }
            }
          }
        }
      });

      if (dbCheckIns.length !== checkInIds.length) {
        throw { status: 409, message: 'Uma ou mais comandas já foram fechadas ou não pertencem a esta unidade.' };
      }

      const candidateApprovals = !isManagerOrAbove
        ? await tx.notification.findMany({
            where: {
              unitId,
              createdById: actorId,
              requiresConfirmation: true,
              confirmedAt: { not: null },
              createdAt: { gte: twelveHoursAgo }
            },
            orderBy: { confirmedAt: 'desc' },
            take: 80
          })
        : [];

      const approvedPool = candidateApprovals.filter((n) => {
        const meta = n.metadata && typeof n.metadata === 'object' ? n.metadata : {};
        return (
          meta.isApprovalRequest === true &&
          meta.approvalStatus === 'APPROVED' &&
          !meta.consumedByCheckoutId
        );
      });

      const claimedApprovalIds = new Set();
      const approvalsToConsume = [];

      const claimVoidApproval = (checkInId, targetKey, label, value) => {
        if (isManagerOrAbove || value === 0) return null;

        const matching = approvedPool.filter((n) => {
          if (claimedApprovalIds.has(n.id)) return false;
          const meta = n.metadata || {};
          return (
            meta.approvalType === 'CHECKOUT_VOID_ITEM' &&
            meta.payload?.checkInId === checkInId &&
            meta.payload?.targetKey === targetKey &&
            Math.round(Number(meta.payload?.amount) * 100) === Math.round(Number(value) * 100)
          );
        });

        const selected =
          matching.find((n) => preferredVoidApprovalSet.has(n.id)) || matching[0];

        if (!selected) {
          throw {
            status: 403,
            message: `O estorno de "${label}" precisa ser aprovado por um Supervisor ou Gerente online antes de fechar a conta.`
          };
        }

        claimedApprovalIds.add(selected.id);
        approvalsToConsume.push(selected);
        return selected;
      };

      const checkInIdSet = new Set(checkInIds);
      const validatedManualDiscounts = [];
      let manualDiscountTotal = 0;

      for (const discountEntry of parsedManualDiscounts) {
        if (isManagerOrAbove) {
          manualDiscountTotal += discountEntry.amount;
          validatedManualDiscounts.push({
            amount: discountEntry.amount,
            reason: discountEntry.reason,
            approvalId: null,
            approvedByName: req.user.name
          });
          continue;
        }

        const matched = approvedPool.find((n) => {
          if (claimedApprovalIds.has(n.id)) return false;
          const meta = n.metadata || {};
          if (meta.approvalType !== 'CHECKOUT_MIXED_DISCOUNT') return false;
          if (discountEntry.approvalId && n.id !== discountEntry.approvalId) return false;
          const approvedAmount = Number(parseFloat(meta.payload?.amount || 0).toFixed(2));
          if (Math.round(approvedAmount * 100) !== Math.round(discountEntry.amount * 100)) return false;
          const approvedCheckInIds = Array.isArray(meta.payload?.checkInIds)
            ? meta.payload.checkInIds
            : [];
          if (approvedCheckInIds.length !== checkInIdSet.size || new Set(approvedCheckInIds).size !== checkInIdSet.size) return false;
          return approvedCheckInIds.every((id) => checkInIdSet.has(id));
        });

        if (!matched) {
          throw {
            status: 403,
            message: `O desconto de R$ ${discountEntry.amount.toFixed(2)} precisa ser aprovado por um Supervisor ou Gerente online.`
          };
        }

        claimedApprovalIds.add(matched.id);
        approvalsToConsume.push(matched);
        manualDiscountTotal += discountEntry.amount;
        validatedManualDiscounts.push({
          amount: discountEntry.amount,
          reason: matched.metadata?.payload?.reason || null,
          approvalId: matched.id,
          approvedByName: matched.metadata?.decidedByName || null
        });
      }

      manualDiscountTotal = Number(manualDiscountTotal.toFixed(2));

      const checkInMap = new Map(dbCheckIns.map((ci) => [ci.id, ci]));

      let combinedEntryBase = 0;
      let combinedConsumptionBase = 0;
      let combinedDepositBase = 0;
      let grossTotalBeforeAdjustments = 0;
      let voidedItemsCount = 0;
      let voidedTotalValue = 0;
      let canceledEntryTotal = 0;
      let canceledExtraDaysTotal = 0;
      let stockTouched = false;
      const touchedStations = new Set();
      const auditVoidedItems = [];
      const auditCanceledEntries = [];
      const perAccountTotals = [];

      for (const acc of accounts) {
        const ci = checkInMap.get(String(acc.checkInId).trim());
        const voidedSet = new Set(Array.isArray(acc.voidedOrderItemIds) ? acc.voidedOrderItemIds : []);

        const originalEntryNet = Math.max(
          0,
          Number((parseFloat(ci.entryPrice) - parseFloat(ci.entryDiscount || 0)).toFixed(2))
        );

        const stayStart = getEffectiveStayStart(ci);
        const hoursElapsed = (now.getTime() - stayStart.getTime()) / (1000 * 60 * 60);
        const extraDays = Math.floor(hoursElapsed / 24);
        const originalExtraCharge = extraDays > 0
          ? Number((extraDays * parseFloat(settings?.basePrice || 0)).toFixed(2))
          : 0;

        let entryApproval = null;
        if (acc.cancelEntry && originalEntryNet > 0) {
          entryApproval = claimVoidApproval(ci.id, 'base-entry', 'Entrada', originalEntryNet);
        }

        let extraDaysApproval = null;
        if (acc.cancelExtraDays && originalExtraCharge > 0) {
          extraDaysApproval = claimVoidApproval(ci.id, 'base-entry-extra', '+24 horas', originalExtraCharge);
        }

        const entryNet = acc.cancelEntry ? 0 : originalEntryNet;
        const extraEntryCharge = acc.cancelExtraDays ? 0 : originalExtraCharge;

        if (acc.cancelEntry && originalEntryNet > 0) {
          canceledEntryTotal += originalEntryNet;
          auditCanceledEntries.push({
            comandaCode: ci.comandaCode,
            type: 'ENTRY',
            amount: originalEntryNet,
            approvalId: entryApproval?.id || null
          });
        }

        if (acc.cancelExtraDays && originalExtraCharge > 0) {
          canceledExtraDaysTotal += originalExtraCharge;
          auditCanceledEntries.push({
            comandaCode: ci.comandaCode,
            type: 'EXTRA_DAYS',
            amount: originalExtraCharge,
            approvalId: extraDaysApproval?.id || null
          });
        }

        const wristbandPenalty = ci.wristbandId && depositFee > 0 && !acc.wristbandReturned
          ? depositFee
          : 0;

        let consumptionSum = 0;
        let originalConsumptionSum = 0;

        for (const order of ci.orders) {
          for (const item of order.items) {
            const itemTotal = parseFloat(item.totalPrice || 0);
            originalConsumptionSum += itemTotal;

            if (voidedSet.has(item.id)) {
              const itemLabel = item.labelSnapshot || 'Item';
              const voidApproval = claimVoidApproval(ci.id, item.id, itemLabel, itemTotal);
              const wasPending = item.fulfillmentStatus === 'PENDING';

              voidedItemsCount += item.quantity;
              voidedTotalValue += itemTotal;
              auditVoidedItems.push({
                orderItemId: item.id,
                comandaCode: ci.comandaCode,
                label: itemLabel,
                qty: item.quantity,
                total: Number(itemTotal.toFixed(2)),
                stockAction: wasPending ? 'RESERVATION_RELEASED' : 'DISCARDED_AS_LOSS',
                approvalId: voidApproval?.id || null
              });

              const voidReasonNote = voidApproval?.metadata?.payload?.reason
                ? `Estorno aprovado: ${voidApproval.metadata.payload.reason}`
                : 'Removido no checkout';

              await tx.orderItem.update({
                where: { id: item.id },
                data: {
                  voidedAt: now,
                  voidedById: actorId,
                  voidReason: voidReasonNote.slice(0, 240),
                  ...(wasPending ? { fulfillmentStatus: 'CANCELLED' } : {})
                }
              });

              if (wasPending) {
                if (item.fulfillmentStation === 'SOFT' || item.fulfillmentStation === 'PREP') {
                  touchedStations.add(item.fulfillmentStation);
                }
                await releaseOrderItemReservationsTx(tx, {
                  unitId,
                  orderItemId: item.id,
                  now
                });
              } else {
                await discardOrderItemStockTx(tx, {
                  unitId,
                  orderItemId: item.id,
                  actorId,
                  reason: voidReasonNote,
                  now
                });
              }
              stockTouched = true;
            } else {
              consumptionSum += itemTotal;

              if (item.fulfillmentStatus === 'PENDING') {
                if (item.fulfillmentStation === 'SOFT' || item.fulfillmentStation === 'PREP') {
                  touchedStations.add(item.fulfillmentStation);
                }
                await tx.orderItem.update({
                  where: { id: item.id },
                  data: {
                    fulfillmentStatus: 'DELIVERED',
                    consumedAt: now,
                    deliveredAt: now,
                    deliveredById: actorId
                  }
                });
                await confirmOrderItemStockTx(tx, {
                  unitId,
                  orderItemId: item.id,
                  actorId,
                  reason: `Consumo ${ci.comandaCode} · ${item.labelSnapshot || item.product?.name || 'Item'}`,
                  product: item.product,
                  soldQuantity: item.quantity,
                  now
                });
                stockTouched = true;
              }
            }
          }
        }

        consumptionSum = Number(consumptionSum.toFixed(2));
        const accountEntryTotal = Number((entryNet + extraEntryCharge).toFixed(2));
        const accountSubtotal = Number((accountEntryTotal + consumptionSum + wristbandPenalty).toFixed(2));

        grossTotalBeforeAdjustments += Number(
          (originalEntryNet + originalExtraCharge + originalConsumptionSum + wristbandPenalty).toFixed(2)
        );
        combinedEntryBase += accountEntryTotal;
        combinedConsumptionBase += consumptionSum;
        combinedDepositBase += wristbandPenalty;

        perAccountTotals.push({
          checkIn: ci,
          acc,
          entryTotal: accountEntryTotal,
          consumptionSum,
          wristbandPenalty,
          subtotal: accountSubtotal
        });
      }

      let appliedVoucher = null;
      let voucherDiscount = 0;

      const cleanVoucherCode = String(voucherCode || '').trim().toUpperCase();
      if (cleanVoucherCode) {
        await lockCouponForCheckIn(tx, { unitId, code: cleanVoucherCode });
        const voucher = await tx.coupon.findFirst({
          where: { unitId, code: cleanVoucherCode },
          include: {
            weekDays: true,
            couponBenefitItemRecords: true,
            issuedClientClaim: { select: { id: true, status: true, clientId: true } },
            _count: { select: { couponRedemptionRecords: true } }
          }
        });

        const eligibility = await checkVoucherEligibility(voucher, now, tx);
        if (!eligibility.valid) {
          throw { status: 400, message: eligibility.reason };
        }

        const voucherClient = resolveVoucherClient(voucher, dbCheckIns.map((ci) => ci.clientAccount));
        if (hasActiveBlock(voucherClient)) throw { status: 403, message: 'A conta vinculada ao cupom está bloqueada.' };
        const criteria = await evaluateClientCriteria(voucher, voucherClient, now, tx);
        if (!criteria.eligible) throw { status: 400, message: criteria.reason };

        const effect = calculateVoucherEffect(voucher, {
          entryPrice: combinedEntryBase,
          lockerPrice: 0,
          consumptionSubtotal: combinedConsumptionBase
        });

        appliedVoucher = voucher;
        voucherDiscount = Number(effect.discountAmount.toFixed(2));
      }

      const combinedSubtotal = Number((combinedEntryBase + combinedConsumptionBase + combinedDepositBase).toFixed(2));
      const maxManualAllowed = Number(Math.max(0, combinedSubtotal - voucherDiscount).toFixed(2));

      if (Math.round(manualDiscountTotal * 100) > Math.round(maxManualAllowed * 100)) {
        throw {
          status: 400,
          message: `O desconto total (R$ ${manualDiscountTotal.toFixed(2)}) excede o valor restante da conta (R$ ${maxManualAllowed.toFixed(2)}).`
        };
      }

      const totalDiscount = Number(Math.min(combinedSubtotal, voucherDiscount + manualDiscountTotal).toFixed(2));
      const grandTotal = Number(Math.max(0, combinedSubtotal - totalDiscount).toFixed(2));

      const { totalPaid, change } = settleCheckoutPayments(grandTotal, parsedPayments);

      const checkout = await tx.checkout.create({
        data: {
          shiftId: activeShift.id,
          actorId,
          invoiceCpf: cleanCpf || null,
          total: grandTotal,
          change
        }
      });

      if (parsedPayments.length > 0) {
        for (const p of parsedPayments) {
          await tx.checkoutPayment.create({
            data: {
              checkoutId: checkout.id,
              method: p.method,
              amount: p.amount,
              ...snapshotCardFee(p, settings)
            }
          });
        }
      } else {
        await tx.checkoutPayment.create({
          data: {
            checkoutId: checkout.id,
            method: 'VIP',
            amount: 0
          }
        });
      }

      const allocatedDiscounts = distributeCheckoutDiscount(perAccountTotals.map((entry) => entry.subtotal), totalDiscount);

      for (let i = 0; i < perAccountTotals.length; i++) {
        const entry = perAccountTotals[i];
        const ci = entry.checkIn;

        const closedResult = await tx.checkIn.updateMany({
          where: { id: ci.id, status: 'OPEN', wristbandId: ci.wristbandId },
          data: {
            status: 'CLOSED',
            checkoutAt: now,
            returnUntil
          }
        });

        if (closedResult.count !== 1) {
          throw {
            status: 409,
            message: `A comanda ${ci.comandaCode} mudou em outra operação. Confira os dados e tente novamente.`
          };
        }

        const proportionalDiscount = allocatedDiscounts[i];
        const accountTotal = Number(Math.max(0, entry.subtotal - proportionalDiscount).toFixed(2));

        await tx.checkoutAccount.create({
          data: {
            checkoutId: checkout.id,
            checkInId: ci.id,
            subtotal: entry.subtotal,
            discount: proportionalDiscount,
            total: accountTotal
          }
        });

        if (ci.orders.length > 0) {
          await tx.order.updateMany({
            where: {
              id: { in: ci.orders.map((o) => o.id) },
              status: 'UNPAID'
            },
            data: {
              status: 'PAID',
              checkoutId: checkout.id
            }
          });
        }

        if (ci.lockerId) {
          await tx.locker.update({
            where: { id: ci.lockerId },
            data: { status: 'AVAILABLE' }
          });

          await tx.checkInEvent.create({
            data: {
              checkInId: ci.id,
              shiftId: activeShift.id,
              actorId,
              lockerId: ci.lockerId,
              kind: 'LOCKER_UNASSIGNED',
              note: 'Armário liberado no checkout'
            }
          });
        }

        if (ci.wristbandId) {
          const wbStatus = entry.wristbandPenalty > 0 ? 'LOST' : 'AVAILABLE';
          await tx.wristband.update({
            where: { id: ci.wristbandId },
            data: { status: wbStatus }
          });
        }

        await tx.checkInEvent.create({
          data: {
            checkInId: ci.id,
            shiftId: activeShift.id,
            actorId,
            wristbandId: ci.wristbandId,
            lockerId: ci.lockerId,
            kind: 'CHECKED_OUT',
            note: `Checkout #${checkout.id.slice(0, 8).toUpperCase()}`
          }
        });
      }

      if (appliedVoucher) {
        if (appliedVoucher.validityType === 'individual') {
          const usedResult = await tx.coupon.updateMany({
            where: { id: appliedVoucher.id, isUsed: false },
            data: { isUsed: true }
          });
          if (usedResult.count !== 1) {
            throw { status: 409, message: 'Este voucher de uso único já foi utilizado.' };
          }
        }

        if (appliedVoucher.issuedClientClaim) {
          const claim = await tx.clientVoucherClaim.updateMany({
            where: { id: appliedVoucher.issuedClientClaim.id, status: 'ACTIVE' },
            data: { status: 'USED', usedAt: now }
          });
          if (claim.count !== 1) throw { status: 409, message: 'Este cupom nominal já foi utilizado.' };
        }
        await tx.couponRedemption.create({
          data: {
            couponId: appliedVoucher.id,
            checkInId: perAccountTotals[0].checkIn.id,
            checkoutId: checkout.id,
            discount: voucherDiscount
          }
        });
      }

      for (const approvalNotif of approvalsToConsume) {
        const currentMeta =
          approvalNotif.metadata && typeof approvalNotif.metadata === 'object'
            ? approvalNotif.metadata
            : {};
        await tx.notification.update({
          where: { id: approvalNotif.id },
          data: {
            metadata: {
              ...currentMeta,
              consumedByCheckoutId: checkout.id,
              consumedAt: now.toISOString()
            }
          }
        });
      }

      const hasFinancialReduction =
        voidedItemsCount > 0 ||
        canceledEntryTotal > 0 ||
        canceledExtraDaysTotal > 0 ||
        totalDiscount > 0;

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: hasFinancialReduction ? 'CHECKOUT_WITH_ADJUSTMENT' : 'CHECKOUT_COMPLETED',
          entityType: 'Checkout',
          entityId: checkout.id,
          details: {
            actorRole: effectiveRole,
            shiftId: activeShift.id,
            comandaCodes: dbCheckIns.map((ci) => ci.comandaCode),
            previousTotal: Number(grossTotalBeforeAdjustments.toFixed(2)),
            finalTotal: grandTotal,
            totalPaid,
            change,
            voucherCode: appliedVoucher?.code || null,
            voucherDiscount,
            manualDiscount: manualDiscountTotal,
            manualDiscounts: validatedManualDiscounts,
            discount: totalDiscount,
            canceledEntries: auditCanceledEntries,
            voidedItems: auditVoidedItems,
            consumedApprovalIds: approvalsToConsume.map((n) => n.id),
            payments: parsedPayments.map((p) => ({ method: p.method, amount: p.amount }))
          }
        }
      });

      return {
        checkoutId: checkout.id,
        cashAlertShiftId: activeShift.id,
        total: grandTotal,
        totalPaid,
        change,
        discount: totalDiscount,
        voucherDiscount,
        manualDiscount: manualDiscountTotal,
        comandaCodes: dbCheckIns.map((ci) => ci.comandaCode),
        voidedItemsCount,
        voidedTotalValue: Number(voidedTotalValue.toFixed(2)),
        canceledEntriesTotal: Number((canceledEntryTotal + canceledExtraDaysTotal).toFixed(2)),
        stockTouched,
        touchedStations: Array.from(touchedStations),
        company: {
          name: settings?.companyName || 'Vórtice Club',
          cnpj: settings?.cnpj || '',
          address: settings?.address || '',
          phone: settings?.contactPhone || ''
        },
        timestamp: now.toISOString()
      };
    }, { isolationLevel: 'ReadCommitted' });

    const io = req.app.get('io');
    await syncCashLimitAlert({io,unitId,shiftId:outcome.cashAlertShiftId});
    if (io) {
      io.emit('checkout_completed', { unitId, checkoutId: outcome.checkoutId });
      io.emit('lockers_updated', { unitId });
      io.emit('returns_updated', { unitId });
      if (voucherCode) io.emit('vouchers_updated', { unitId });
      if (outcome.stockTouched) io.emit('stock_updated', { unitId });
      if (outcome.touchedStations.length > 0) {
        io.emit('bar_queue_updated', { unitId, stations: outcome.touchedStations });
      }
    }

    if (
      isManagerOrAbove &&
      (outcome.voidedItemsCount > 0 || outcome.canceledEntriesTotal > 0 || outcome.manualDiscount > 0)
    ) {
      const totalReduced = Number(
        (outcome.voidedTotalValue + outcome.canceledEntriesTotal + outcome.manualDiscount).toFixed(2)
      );
      const formattedReduced = totalReduced.toLocaleString('pt-BR', {
        style: 'currency',
        currency: 'BRL'
      });

      const parts = [];
      if (outcome.voidedItemsCount > 0) parts.push(`${outcome.voidedItemsCount} item(ns) estornado(s)`);
      if (outcome.canceledEntriesTotal > 0) parts.push('entrada/diária removida');
      if (outcome.manualDiscount > 0) {
        parts.push(
          `desconto de ${outcome.manualDiscount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}`
        );
      }

      await dispatchNotification({
        io,
        unitId,
        category: 'SECURITY',
        severity: 'WARNING',
        title: 'Estorno / Desconto no Checkout',
        body: `${req.user.name} abateu ${formattedReduced} (${parts.join(' + ')}) no fechamento da(s) comanda(s) ${outcome.comandaCodes.join(', ')}.`,
        metadata: {
          checkoutId: outcome.checkoutId,
          voidedItemsCount: outcome.voidedItemsCount,
          voidedTotalValue: outcome.voidedTotalValue,
          canceledEntriesTotal: outcome.canceledEntriesTotal,
          manualDiscount: outcome.manualDiscount
        },
        createdById: actorId,
        targetRoles: ['SUPERVISOR', 'ADMIN'],
        excludeUserId: actorId
      });
    }

    const {
      comandaCodes,
      cashAlertShiftId,
      voidedItemsCount,
      voidedTotalValue,
      canceledEntriesTotal,
      stockTouched,
      touchedStations,
      ...publicOutcome
    } = outcome;

    return res.status(201).json({
      success: true,
      ...publicOutcome
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('Erro ao processar checkout:', error);
    return res.status(500).json({ error: 'Erro interno ao finalizar fechamento da conta.' });
  }
};

export const toggleBlockConsumption = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const { checkInId } = req.params;

    const checkIn = await prisma.checkIn.findFirst({
      where: { id: checkInId, status: 'OPEN', shift: { unitId } },
      include: { player: true }
    });

    if (!checkIn) {
      return res.status(404).json({ error: 'Comanda aberta não encontrada.' });
    }

    const nextBlocked = !checkIn.consumptionBlocked;

    await prisma.$transaction(async (tx) => {
      await tx.checkIn.update({
        where: { id: checkInId },
        data: { consumptionBlocked: nextBlocked }
      });

      await tx.checkInEvent.create({
        data: {
          checkInId: checkIn.id,
          shiftId: checkIn.shiftId,
          actorId,
          kind: nextBlocked ? 'CONSUMPTION_BLOCKED' : 'CONSUMPTION_UNBLOCKED',
          note: nextBlocked ? 'Consumo bloqueado manualmente' : 'Consumo desbloqueado manualmente'
        }
      });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: nextBlocked ? 'CONSUMPTION_BLOCKED' : 'CONSUMPTION_UNBLOCKED',
          entityType: 'CheckIn',
          entityId: checkIn.id,
          details: { comandaCode: checkIn.comandaCode }
        }
      });
    });

    const io = req.app.get('io');
    if (io) {
      io.emit('consumption_updated', { unitId, checkInId });
    }

    await dispatchNotification({
      io,
      unitId,
      category: 'SECURITY',
      severity: nextBlocked ? 'WARNING' : 'INFO',
      title: nextBlocked ? 'Consumo Bloqueado' : 'Consumo Liberado',
      body: `${req.user.name} ${nextBlocked ? 'bloqueou' : 'desbloqueou'} o consumo da comanda ${checkIn.comandaCode} (${checkIn.player?.nickname || 'Cliente'}).`,
      metadata: { checkInId, comandaCode: checkIn.comandaCode, consumptionBlocked: nextBlocked },
      createdById: actorId,
      targetRoles: ['SUPERVISOR', 'ADMIN'],
      excludeUserId: actorId
    });

    return res.json({
      success: true,
      checkInId,
      consumptionBlocked: nextBlocked,
      comandaCode: checkIn.comandaCode,
      guestName: checkIn.player?.nickname || 'Cliente'
    });
  } catch (error) {
    console.error('Erro ao alternar bloqueio de consumo:', error);
    return res.status(500).json({ error: 'Erro interno ao alterar bloqueio de consumo.' });
  }
};
