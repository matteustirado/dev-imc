import prisma from '../config/db.js';
import {
  WEEKDAY_TO_NUM,
  NUM_TO_WEEKDAY,
  parseTimeToMinutes,
  formatMinutesToTime,
  checkVoucherEligibility,
  calculateVoucherEffect,
  getActiveAutomaticPromotions
} from '../services/voucherEngine.service.js';
import { dispatchNotification } from '../services/notification.service.js';
import { invalidatePublicSiteCache } from './publicSite.controller.js';

function formatVoucherForFrontend(voucher) {
  const rules = voucher.rules || {};
  return {
    id: voucher.id,
    name: voucher.name || '',
    code: voucher.code || '',
    triggerMode: voucher.triggerMode || 'CODE',
    appliesTo: voucher.appliesTo || 'ENTRY',
    type: voucher.validityType || 'indefinido',
    status: voucher.isActive ? 'active' : 'paused',
    isUsed: voucher.isUsed,
    dateStart: voucher.startsOn ? new Date(voucher.startsOn).toISOString().split('T')[0] : '',
    dateEnd: voucher.endsOn ? new Date(voucher.endsOn).toISOString().split('T')[0] : '',
    timeStart: formatMinutesToTime(voucher.startsAtMinute),
    timeEnd: formatMinutesToTime(voucher.endsAtMinute),
    weekDays: (voucher.weekDays || [])
      .sort((a, b) => a.weekday - b.weekday)
      .map((w) => NUM_TO_WEEKDAY[w.weekday])
      .filter(Boolean),
    usageLimit: voucher.usageLimit !== null && voucher.usageLimit !== undefined ? String(voucher.usageLimit) : '',
    usageCount: voucher._count?.couponRedemptionRecords ?? 0,
    childCount: voucher._count?.childCoupons ?? 0,
    publishOnSite: Boolean(voucher.publishOnSite),
    siteDailyLimit: voucher.siteDailyLimit !== null && voucher.siteDailyLimit !== undefined ? String(voucher.siteDailyLimit) : '',
    siteMeta: voucher.siteMeta || null,
    benefitType: voucher.benefitType || 'vip',
    benefitValue: voucher.value !== null && voucher.value !== undefined ? String(parseFloat(voucher.value)) : '',
    freeItems: (voucher.couponBenefitItemRecords || []).map((bi) => ({
      id: bi.productId,
      productId: bi.productId,
      name: bi.product?.name || '',
      qty: bi.quantity
    })),
    rules: {
      companionDiscountPercent: rules.companionDiscountPercent ?? 100,
      primaryDiscountPercent: rules.primaryDiscountPercent ?? 0,
      childValidityMinutes: rules.childValidityMinutes ?? 30,
      buyQty: rules.buyQty ?? 1,
      getQty: rules.getQty ?? 1,
      targetScope: rules.targetScope || 'PRODUCTS',
      targetCategories: rules.targetCategories || [],
      stackable: Boolean(rules.stackable)
    },
    parentCouponId: voucher.parentCouponId,
    linkedCheckInId: voucher.linkedCheckInId,
    reservedForName: voucher.reservedForName,
    validUntil: voucher.validUntil,
    createdAt: voucher.createdAt
  };
}

export const getVouchers = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const includeChildren = req.query.includeChildren === 'true';

    const vouchers = await prisma.coupon.findMany({
      where: {
        unitId,
        ...(includeChildren ? {} : { parentCouponId: null })
      },
      include: {
        weekDays: true,
        couponBenefitItemRecords: {
          include: {
            product: { select: { id: true, name: true, price: true } }
          }
        },
        _count: {
          select: {
            couponRedemptionRecords: true,
            childCoupons: true
          }
        }
      },
      orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }]
    });

    return res.json(vouchers.map(formatVoucherForFrontend));
  } catch (error) {
    console.error('Erro ao listar vouchers:', error);
    return res.status(500).json({ error: 'Erro interno ao listar vouchers.' });
  }
};

export const getPendingChildVouchers = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const now = new Date();

    const children = await prisma.coupon.findMany({
      where: {
        unitId,
        parentCouponId: { not: null },
        isActive: true,
        isUsed: false,
        OR: [
          { validUntil: null },
          { validUntil: { gt: now } }
        ]
      },
      include: {
        parentCoupon: { select: { id: true, name: true, code: true } },
        _count: { select: { couponRedemptionRecords: true } }
      },
      orderBy: { createdAt: 'desc' }
    });

    const formatted = children.map((child) => ({
      ...formatVoucherForFrontend(child),
      parentName: child.parentCoupon?.name || '',
      parentCode: child.parentCoupon?.code || ''
    }));

    return res.json(formatted);
  } catch (error) {
    console.error('Erro ao buscar vouchers filhos pendentes:', error);
    return res.status(500).json({ error: 'Erro interno ao buscar acompanhantes pendentes.' });
  }
};

export const saveVoucher = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actor = req.user;
    const data = req.body;
    const isCreating = !data.id;

    const cleanName = String(data.name || '').trim();
    if (!cleanName) {
      return res.status(400).json({ error: 'O nome do voucher é obrigatório.' });
    }

    const triggerMode = data.triggerMode === 'AUTOMATIC' ? 'AUTOMATIC' : 'CODE';
    const rawCode = String(data.code || '').trim().toUpperCase();

    if (triggerMode === 'CODE' && !rawCode) {
      return res.status(400).json({ error: 'Informe um código resgatável para vouchers manuais.' });
    }

    const finalCode = triggerMode === 'AUTOMATIC' ? (rawCode || null) : rawCode;
    const allowedTargets = ['ENTRY', 'LOCKER', 'CONSUMPTION', 'TOTAL'];
    const appliesTo = allowedTargets.includes(data.appliesTo) ? data.appliesTo : 'ENTRY';

    const startsOn = (data.type === 'pontual' || data.type === 'periodo') && data.dateStart
      ? new Date(`${data.dateStart}T00:00:00.000Z`)
      : null;

    const endsOn = data.type === 'periodo' && data.dateEnd
      ? new Date(`${data.dateEnd}T00:00:00.000Z`)
      : (data.type === 'pontual' && data.dateStart ? new Date(`${data.dateStart}T00:00:00.000Z`) : null);

    let validUntil = null;
    if (endsOn) {
      validUntil = new Date(`${endsOn.toISOString().split('T')[0]}T23:59:59.999Z`);
    }

    const usageLimit = data.type === 'individual'
      ? 1
      : (data.usageLimit !== '' && data.usageLimit !== null && data.usageLimit !== undefined
        ? parseInt(data.usageLimit, 10) || null
        : null);

    const siteDailyLimit =
      data.siteDailyLimit !== '' && data.siteDailyLimit !== null && data.siteDailyLimit !== undefined
        ? parseInt(data.siteDailyLimit, 10) || null
        : undefined;

    const parsedValue = data.benefitValue !== '' && data.benefitValue !== null && data.benefitValue !== undefined
      ? parseFloat(String(data.benefitValue).replace(',', '.')) || 0
      : 0;

    const incomingRules = data.rules || {};
    const sanitizedRules = {
      companionDiscountPercent: Number(incomingRules.companionDiscountPercent ?? 100),
      primaryDiscountPercent: Number(incomingRules.primaryDiscountPercent ?? 0),
      childValidityMinutes: Math.max(5, parseInt(incomingRules.childValidityMinutes, 10) || 30),
      buyQty: Math.max(1, parseInt(incomingRules.buyQty, 10) || 1),
      getQty: Math.max(1, parseInt(incomingRules.getQty, 10) || 1),
      targetScope: incomingRules.targetScope || 'PRODUCTS',
      targetCategories: Array.isArray(incomingRules.targetCategories) ? incomingRules.targetCategories : [],
      stackable: Boolean(incomingRules.stackable)
    };

    const payload = {
      unitId,
      name: cleanName,
      code: finalCode,
      triggerMode,
      appliesTo,
      validityType: data.type || 'indefinido',
      benefitType: data.benefitType || 'vip',
      value: parsedValue,
      usageLimit,
      startsOn,
      endsOn,
      startsAtMinute: parseTimeToMinutes(data.timeStart),
      endsAtMinute: parseTimeToMinutes(data.timeEnd),
      validUntil,
      rules: sanitizedRules,
      ...(data.publishOnSite !== undefined ? { publishOnSite: Boolean(data.publishOnSite) } : {}),
      ...(siteDailyLimit !== undefined ? { siteDailyLimit } : {}),
      ...(data.siteMeta !== undefined ? { siteMeta: data.siteMeta } : {}),
      isActive: data.status ? data.status === 'active' : true
    };

    const uniqueBenefitItems = new Map();
    if (Array.isArray(data.freeItems)) {
      for (const item of data.freeItems) {
        const productId = item.productId || item.id;
        const qty = Math.max(1, parseInt(item.qty, 10) || 1);
        if (productId && !String(productId).startsWith('new-')) {
          uniqueBenefitItems.set(productId, qty);
        }
      }
    }

    const weekDayNumbers = data.type === 'semanal' && Array.isArray(data.weekDays)
      ? [...new Set(data.weekDays.map((d) => WEEKDAY_TO_NUM[d]).filter(Boolean))]
      : [];

    let saved;

    await prisma.$transaction(async (tx) => {
      if (data.id) {
        const existing = await tx.coupon.findFirst({ where: { id: data.id, unitId } });
        if (!existing) {
          throw { status: 404, message: 'Voucher não encontrado nesta unidade.' };
        }

        saved = await tx.coupon.update({
          where: { id: data.id },
          data: payload
        });

        await tx.couponWeekday.deleteMany({ where: { couponId: saved.id } });
        await tx.couponBenefitItem.deleteMany({ where: { couponId: saved.id } });
      } else {
        saved = await tx.coupon.create({
          data: payload
        });
      }

      if (weekDayNumbers.length > 0) {
        await tx.couponWeekday.createMany({
          data: weekDayNumbers.map((weekday) => ({
            couponId: saved.id,
            weekday
          }))
        });
      }

      if (uniqueBenefitItems.size > 0) {
        await tx.couponBenefitItem.createMany({
          data: Array.from(uniqueBenefitItems.entries()).map(([productId, quantity]) => ({
            couponId: saved.id,
            productId,
            quantity
          }))
        });
      }
    });

    invalidatePublicSiteCache();

    const io = req.app.get('io');
    if (io) io.emit('vouchers_updated', { unitId });

    if (isCreating && payload.isActive) {
      const codeSnippet = finalCode ? ` (Código: ${finalCode})` : ' (Promoção Automática)';
      await dispatchNotification({
        io,
        unitId,
        category: 'VOUCHER',
        severity: 'INFO',
        title: `Novo Voucher: ${cleanName}`,
        body: `${actor.name} cadastrou a campanha "${cleanName}"${codeSnippet}. Já está ativa para uso na operação.`,
        metadata: { voucherId: saved.id, code: finalCode, triggerMode },
        createdById: actor.id,
        targetRoles: ['RECEPTION', 'CONSUMPTION', 'ATTENDANT', 'BARMAN', 'SUPERVISOR', 'ADMIN'],
        excludeUserId: actor.id
      });
    }

    return res.status(200).json({ success: true, voucherId: saved.id });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'Já existe um voucher cadastrado com este código.' });
    }
    console.error('Erro ao salvar voucher:', error);
    return res.status(500).json({ error: 'Erro interno ao salvar voucher.' });
  }
};

export const toggleVoucherStatus = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actor = req.user;
    const { id } = req.params;

    const existing = await prisma.coupon.findFirst({ where: { id, unitId } });
    if (!existing) {
      return res.status(404).json({ error: 'Voucher não encontrado.' });
    }

    const updated = await prisma.coupon.update({
      where: { id },
      data: { isActive: !existing.isActive }
    });

    invalidatePublicSiteCache();

    const io = req.app.get('io');
    if (io) io.emit('vouchers_updated', { unitId });

    if (updated.isActive) {
      await dispatchNotification({
        io,
        unitId,
        category: 'VOUCHER',
        severity: 'INFO',
        title: `Voucher Reativado: ${updated.name || updated.code || 'Campanha'}`,
        body: `${actor.name} reativou o voucher ${updated.code ? `"${updated.code}"` : `"${updated.name}"`}.`,
        metadata: { voucherId: updated.id, code: updated.code },
        createdById: actor.id,
        targetRoles: ['RECEPTION', 'CONSUMPTION', 'ATTENDANT', 'BARMAN', 'SUPERVISOR', 'ADMIN'],
        excludeUserId: actor.id
      });
    }

    return res.json({ success: true, isActive: updated.isActive });
  } catch (error) {
    console.error('Erro ao alterar status do voucher:', error);
    return res.status(500).json({ error: 'Erro interno ao alterar status.' });
  }
};

export const deleteVoucher = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const { id } = req.params;

    const existing = await prisma.coupon.findFirst({
      where: { id, unitId },
      include: {
        _count: {
          select: {
            couponRedemptionRecords: true,
            checkIns: true,
            campaignClaims: true
          }
        }
      }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Voucher não encontrado.' });
    }

    if (
      existing._count.couponRedemptionRecords > 0 ||
      existing._count.checkIns > 0 ||
      existing._count.campaignClaims > 0
    ) {
      await prisma.coupon.update({
        where: { id },
        data: { isActive: false, publishOnSite: false }
      });

      invalidatePublicSiteCache();

      const io = req.app.get('io');
      if (io) io.emit('vouchers_updated', { unitId });

      return res.json({
        success: true,
        archived: true,
        message: 'Voucher já possui histórico de uso e foi desativado para preservar a auditoria.'
      });
    }

    await prisma.coupon.delete({ where: { id } });

    invalidatePublicSiteCache();

    const io = req.app.get('io');
    if (io) io.emit('vouchers_updated', { unitId });

    return res.json({ success: true, archived: false });
  } catch (error) {
    console.error('Erro ao excluir voucher:', error);
    return res.status(500).json({ error: 'Erro interno ao excluir voucher.' });
  }
};

export const validateVoucherCode = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const { code, entryPrice = 0, lockerPrice = 0, consumptionSubtotal = 0, items = [] } = req.body;

    const cleanCode = String(code || '').trim().toUpperCase();
    if (!cleanCode) {
      return res.status(400).json({ valid: false, error: 'Informe o código do voucher.' });
    }

    const voucher = await prisma.coupon.findFirst({
      where: {
        unitId,
        code: cleanCode
      },
      include: {
        weekDays: true,
        couponBenefitItemRecords: {
          include: {
            product: { select: { id: true, name: true, price: true } }
          }
        },
        issuedClientClaim: {
          include: {
            client: { select: { id: true, fullName: true, username: true, isBlocked: true } }
          }
        },
        _count: {
          select: { couponRedemptionRecords: true }
        }
      }
    });

    const eligibility = await checkVoucherEligibility(voucher, new Date());
    if (!eligibility.valid) {
      return res.status(400).json({ valid: false, error: eligibility.reason });
    }

    if (voucher.issuedClientClaim) {
      if (voucher.issuedClientClaim.status !== 'ACTIVE') {
        return res.status(400).json({ valid: false, error: 'Este cupom nominal já foi utilizado ou cancelado.' });
      }
      if (voucher.issuedClientClaim.client?.isBlocked) {
        return res.status(403).json({ valid: false, error: 'A conta de cliente vinculada a este cupom está bloqueada.' });
      }
    }

    const effect = calculateVoucherEffect(voucher, {
      entryPrice,
      lockerPrice,
      consumptionSubtotal,
      items
    });

    return res.json({
      valid: true,
      voucher: {
        id: voucher.id,
        code: voucher.code,
        name: voucher.name,
        appliesTo: voucher.appliesTo,
        benefitType: voucher.benefitType,
        value: parseFloat(voucher.value),
        reservedForName: voucher.reservedForName,
        parentCouponId: voucher.parentCouponId,
        clientAccountId: voucher.issuedClientClaim?.clientId || null,
        clientUsername: voucher.issuedClientClaim?.client?.username || null,
        rules: voucher.rules || {}
      },
      effect
    });
  } catch (error) {
    console.error('Erro ao validar voucher:', error);
    return res.status(500).json({ valid: false, error: 'Erro interno ao validar voucher.' });
  }
};

export const getAutomaticPromotions = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const activePromotions = await getActiveAutomaticPromotions(unitId, new Date());
    return res.json(activePromotions);
  } catch (error) {
    console.error('Erro ao buscar promoções automáticas:', error);
    return res.status(500).json({ error: 'Erro interno ao buscar promoções automáticas.' });
  }
};