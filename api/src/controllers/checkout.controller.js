import prisma from '../config/db.js';
import {
  checkVoucherEligibility,
  calculateVoucherEffect
} from '../services/voucherEngine.service.js';
import { dispatchNotification } from '../services/notification.service.js';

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
        itemType: 'deposit'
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
      itemType: 'base'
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
          itemType: 'base'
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
          itemType: 'consumption'
        });
      }
    }

    return res.json({
      checkInId: checkIn.id,
      comandaCode: checkIn.comandaCode,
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
  const actorRole = req.user.role;
  const {
    shiftId,
    accounts = [],
    payments = [],
    invoiceCpf = null,
    voucherCode = null
  } = req.body;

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

  const parsedPayments = [];
  for (const p of payments) {
    const mappedMethod = mapPaymentMethod(p?.method);
    if (!mappedMethod) {
      return res.status(400).json({ error: `Forma de pagamento inválida: ${String(p?.method || 'não informada')}.` });
    }
    const rawAmount = parseFloat(String(p?.amount ?? '').replace(',', '.'));
    if (!Number.isFinite(rawAmount) || rawAmount < 0 || rawAmount > 1000000) {
      return res.status(400).json({ error: 'Valor de pagamento inválido.' });
    }
    if (rawAmount > 0) {
      parsedPayments.push({
        method: mappedMethod,
        label: String(p.method),
        amount: Number(rawAmount.toFixed(2))
      });
    }
  }

  const cleanCpf = invoiceCpf ? String(invoiceCpf).replace(/\D/g, '') : null;
  if (cleanCpf && cleanCpf.length !== 11) {
    return res.status(400).json({ error: 'CPF para comprovante inválido.' });
  }

  try {
    const now = new Date();
    const isManagerOrAbove = MANAGER_ROLES.includes(actorRole);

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

      const settings = await tx.unitSettings.findUnique({ where: { unitId } });
      const nfcEnabled = Boolean(settings?.nfcEnabled);
      const depositFee = nfcEnabled && settings?.lostCardFeeActive
        ? parseFloat(settings.lostCardFeeValue || 0)
        : 0;
      const enforceCancelPin = Boolean(settings?.managerPinForCancel);
      const toleranceMinutes = Math.max(0, Number(settings?.cancelToleranceTime || 0));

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
                where: { voidedAt: null }
              }
            }
          }
        }
      });

      if (dbCheckIns.length !== checkInIds.length) {
        throw { status: 409, message: 'Uma ou mais comandas já foram fechadas ou não pertencem a esta unidade.' };
      }

      const checkInMap = new Map(dbCheckIns.map((ci) => [ci.id, ci]));

      let combinedEntryBase = 0;
      let combinedConsumptionBase = 0;
      let combinedDepositBase = 0;
      let grossTotalBeforeAdjustments = 0;
      let voidedItemsCount = 0;
      let voidedTotalValue = 0;
      let canceledEntryTotal = 0;
      let canceledExtraDaysTotal = 0;
      const auditVoidedItems = [];
      const auditCanceledEntries = [];
      const perAccountTotals = [];

      for (const acc of accounts) {
        const ci = checkInMap.get(acc.checkInId);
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

        if ((acc.cancelEntry && originalEntryNet > 0) || (acc.cancelExtraDays && originalExtraCharge > 0)) {
          if (enforceCancelPin && !isManagerOrAbove) {
            throw {
              status: 403,
              message: 'Apenas Supervisor ou Gerente pode remover entrada ou diária extra no checkout.'
            };
          }
        }

        const entryNet = acc.cancelEntry ? 0 : originalEntryNet;
        const extraEntryCharge = acc.cancelExtraDays ? 0 : originalExtraCharge;

        if (acc.cancelEntry && originalEntryNet > 0) {
          canceledEntryTotal += originalEntryNet;
          auditCanceledEntries.push({
            comandaCode: ci.comandaCode,
            type: 'ENTRY',
            amount: originalEntryNet
          });
        }

        if (acc.cancelExtraDays && originalExtraCharge > 0) {
          canceledExtraDaysTotal += originalExtraCharge;
          auditCanceledEntries.push({
            comandaCode: ci.comandaCode,
            type: 'EXTRA_DAYS',
            amount: originalExtraCharge
          });
        }

        const wristbandPenalty = ci.wristbandId && depositFee > 0 && !acc.wristbandReturned
          ? depositFee
          : 0;

        let consumptionSum = 0;
        let originalConsumptionSum = 0;

        for (const order of ci.orders) {
          const orderAgeMinutes = (now.getTime() - new Date(order.createdAt).getTime()) / 60000;

          for (const item of order.items) {
            const itemTotal = parseFloat(item.totalPrice || 0);
            originalConsumptionSum += itemTotal;

            if (voidedSet.has(item.id)) {
              if (enforceCancelPin && !isManagerOrAbove && (toleranceMinutes <= 0 || orderAgeMinutes > toleranceMinutes)) {
                throw {
                  status: 403,
                  message: `Prazo de tolerância excedido para estornar "${item.labelSnapshot || 'item'}". Solicite um Supervisor ou Gerente.`
                };
              }

              voidedItemsCount += item.quantity;
              voidedTotalValue += itemTotal;
              auditVoidedItems.push({
                orderItemId: item.id,
                comandaCode: ci.comandaCode,
                label: item.labelSnapshot || 'Item',
                qty: item.quantity,
                total: Number(itemTotal.toFixed(2))
              });

              await tx.orderItem.update({
                where: { id: item.id },
                data: {
                  voidedAt: now,
                  voidedById: actorId,
                  voidReason: 'Removido no checkout'
                }
              });
            } else {
              consumptionSum += itemTotal;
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
      let totalDiscount = 0;

      const cleanVoucherCode = String(voucherCode || '').trim().toUpperCase();
      if (cleanVoucherCode) {
        const voucher = await tx.coupon.findFirst({
          where: { unitId, code: cleanVoucherCode },
          include: {
            weekDays: true,
            couponBenefitItemRecords: true,
            _count: { select: { couponRedemptionRecords: true } }
          }
        });

        const eligibility = await checkVoucherEligibility(voucher, now, tx);
        if (!eligibility.valid) {
          throw { status: 400, message: eligibility.reason };
        }

        const effect = calculateVoucherEffect(voucher, {
          entryPrice: combinedEntryBase,
          lockerPrice: 0,
          consumptionSubtotal: combinedConsumptionBase
        });

        appliedVoucher = voucher;
        totalDiscount = effect.discountAmount;
      }

      const combinedSubtotal = Number((combinedEntryBase + combinedConsumptionBase + combinedDepositBase).toFixed(2));
      const grandTotal = Number(Math.max(0, combinedSubtotal - totalDiscount).toFixed(2));

      if (grandTotal > 0 && parsedPayments.length === 0) {
        throw { status: 400, message: 'Informe ao menos uma forma de pagamento com valor positivo.' };
      }

      const totalPaid = Number(
        parsedPayments.reduce((sum, p) => sum + p.amount, 0).toFixed(2)
      );

      if (totalPaid + 0.01 < grandTotal) {
        throw {
          status: 400,
          message: `Valor recebido (R$ ${totalPaid.toFixed(2)}) é inferior ao total da conta (R$ ${grandTotal.toFixed(2)}).`
        };
      }

      const change = Number(Math.max(0, totalPaid - grandTotal).toFixed(2));
      const hasCashPayment = parsedPayments.some((p) => p.method === 'CASH');

      if (change > 0.01 && !hasCashPayment) {
        throw {
          status: 400,
          message: 'O valor recebido excede o total da conta. Troco só é permitido com pagamento em Dinheiro.'
        };
      }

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
              amount: p.amount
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

      let remainingDiscount = totalDiscount;

      for (let i = 0; i < perAccountTotals.length; i++) {
        const entry = perAccountTotals[i];
        const ci = entry.checkIn;
        const isLast = i === perAccountTotals.length - 1;

        const closedResult = await tx.checkIn.updateMany({
          where: { id: ci.id, status: 'OPEN' },
          data: {
            status: 'CLOSED',
            checkoutAt: now,
            returnUntil
          }
        });

        if (closedResult.count !== 1) {
          throw {
            status: 409,
            message: `A comanda ${ci.comandaCode} já foi fechada em outra operação simultânea.`
          };
        }

        const proportionalDiscount = combinedSubtotal > 0
          ? (isLast
            ? Number(remainingDiscount.toFixed(2))
            : Number(((entry.subtotal / combinedSubtotal) * totalDiscount).toFixed(2)))
          : 0;

        remainingDiscount = Math.max(0, remainingDiscount - proportionalDiscount);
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
            data: { status: 'PAID' }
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

        await tx.couponRedemption.create({
          data: {
            couponId: appliedVoucher.id,
            checkInId: perAccountTotals[0].checkIn.id,
            checkoutId: checkout.id,
            discount: totalDiscount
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
            actorRole,
            shiftId: activeShift.id,
            comandaCodes: dbCheckIns.map((ci) => ci.comandaCode),
            previousTotal: Number(grossTotalBeforeAdjustments.toFixed(2)),
            finalTotal: grandTotal,
            totalPaid,
            change,
            voucherCode: appliedVoucher?.code || null,
            discount: totalDiscount,
            canceledEntries: auditCanceledEntries,
            voidedItems: auditVoidedItems,
            payments: parsedPayments.map((p) => ({ method: p.method, amount: p.amount }))
          }
        }
      });

      return {
        checkoutId: checkout.id,
        total: grandTotal,
        totalPaid,
        change,
        discount: totalDiscount,
        comandaCodes: dbCheckIns.map((ci) => ci.comandaCode),
        voidedItemsCount,
        voidedTotalValue: Number(voidedTotalValue.toFixed(2)),
        canceledEntriesTotal: Number((canceledEntryTotal + canceledExtraDaysTotal).toFixed(2)),
        company: {
          name: settings?.companyName || 'Vórtice Club',
          cnpj: settings?.cnpj || '',
          address: settings?.address || '',
          phone: settings?.contactPhone || ''
        },
        timestamp: now.toISOString()
      };
    });

    const io = req.app.get('io');
    if (io) {
      io.emit('checkout_completed', { unitId, checkoutId: outcome.checkoutId });
      io.emit('lockers_updated', { unitId });
      io.emit('returns_updated', { unitId });
      if (voucherCode) io.emit('vouchers_updated', { unitId });
    }

    if (outcome.voidedItemsCount > 0 || outcome.canceledEntriesTotal > 0) {
      const totalReduced = Number((outcome.voidedTotalValue + outcome.canceledEntriesTotal).toFixed(2));
      const formattedReduced = totalReduced.toLocaleString('pt-BR', {
        style: 'currency',
        currency: 'BRL'
      });

      await dispatchNotification({
        io,
        unitId,
        category: 'SECURITY',
        severity: 'WARNING',
        title: 'Estorno / Abatimento no Checkout',
        body: `${req.user.name} abateu ${formattedReduced} (${outcome.voidedItemsCount} item(ns) estornado(s)${outcome.canceledEntriesTotal > 0 ? ' + entrada/diária removida' : ''}) no fechamento da(s) comanda(s) ${outcome.comandaCodes.join(', ')}.`,
        metadata: {
          checkoutId: outcome.checkoutId,
          voidedItemsCount: outcome.voidedItemsCount,
          voidedTotalValue: outcome.voidedTotalValue,
          canceledEntriesTotal: outcome.canceledEntriesTotal
        },
        createdById: actorId,
        targetRoles: ['SUPERVISOR', 'ADMIN'],
        excludeUserId: actorId
      });
    }

    const { comandaCodes, voidedItemsCount, voidedTotalValue, canceledEntriesTotal, ...publicOutcome } = outcome;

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