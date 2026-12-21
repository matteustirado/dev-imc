import { hasActiveBlock, blockFields } from '../services/clientBlockValidity.service.js';
import prisma from '../config/db.js';
import {
  WEEKDAY_TO_NUM,
  NUM_TO_WEEKDAY,
  parseTimeToMinutes,
  formatMinutesToTime,
  checkVoucherEligibility,
  evaluateClientCriteria,
  calculateVoucherEffect,
  getActiveAutomaticPromotions,
  voucherDateDeadline
} from '../services/voucherEngine.service.js';
import { dispatchNotification } from '../services/notification.service.js';
import { groupSize, isGroupStep } from '../services/groupAdmission.service.js';
import { getVoucherCreatorNames, recordVoucherCreation } from '../services/voucherAttribution.service.js';
import { invalidatePublicSiteCache } from './publicSite.controller.js';

const ALLOWED_CLIENT_CRITERIA = ['NONE', 'BIRTHDAY', 'AGE_RANGE', 'SIGNUP_PERIOD'];
const ALLOWED_BIRTHDAY_WINDOWS = ['DAY', 'WEEK', 'MONTH'];

function formatVoucherForFrontend(voucher, createdByName = null) {
  const rules = voucher.rules || {};
  return {
    id: voucher.id,
    name: voucher.name || '',
    code: voucher.code || '',
    description: String(rules.description || ''),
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
      description: String(rules.description || ''),
      clientCriteriaType: ALLOWED_CLIENT_CRITERIA.includes(rules.clientCriteriaType)
        ? rules.clientCriteriaType
        : 'NONE',
      birthdayWindow: ALLOWED_BIRTHDAY_WINDOWS.includes(rules.birthdayWindow)
        ? rules.birthdayWindow
        : 'DAY',
      minAge: rules.minAge !== null && rules.minAge !== undefined && rules.minAge !== '' ? String(rules.minAge) : '',
      maxAge: rules.maxAge !== null && rules.maxAge !== undefined && rules.maxAge !== '' ? String(rules.maxAge) : '',
      signupStartDate: rules.signupStartDate ? String(rules.signupStartDate).slice(0, 10) : '',
      signupEndDate: rules.signupEndDate ? String(rules.signupEndDate).slice(0, 10) : '',
      maxUsesPerClient:
        rules.maxUsesPerClient !== null && rules.maxUsesPerClient !== undefined && rules.maxUsesPerClient !== ''
          ? String(rules.maxUsesPerClient)
          : '',
      companionDiscountPercent: rules.companionDiscountPercent ?? 100,
      primaryDiscountPercent: rules.primaryDiscountPercent ?? 0,
      groupSize: rules.groupSize ?? 2,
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
    createdByName,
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

    const creatorNames = await getVoucherCreatorNames(prisma, unitId, vouchers.map(({ id }) => id));
    return res.json(vouchers.map((voucher) => formatVoucherForFrontend(voucher, creatorNames.get(voucher.id))));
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
        code: { not: null },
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
    console.error('Erro ao buscar cupons de dupla pendentes:', error);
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

    const validUntil = endsOn ? voucherDateDeadline(endsOn) : null;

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
    const clientCriteriaType = ALLOWED_CLIENT_CRITERIA.includes(incomingRules.clientCriteriaType)
      ? incomingRules.clientCriteriaType
      : 'NONE';

    const birthdayWindow = ALLOWED_BIRTHDAY_WINDOWS.includes(incomingRules.birthdayWindow)
      ? incomingRules.birthdayWindow
      : 'DAY';

    const minAge = incomingRules.minAge !== '' && incomingRules.minAge !== null && incomingRules.minAge !== undefined
      ? parseInt(incomingRules.minAge, 10)
      : null;
    const maxAge = incomingRules.maxAge !== '' && incomingRules.maxAge !== null && incomingRules.maxAge !== undefined
      ? parseInt(incomingRules.maxAge, 10)
      : null;

    const signupStartDate = incomingRules.signupStartDate
      ? String(incomingRules.signupStartDate).trim().slice(0, 10)
      : '';
    const signupEndDate = incomingRules.signupEndDate
      ? String(incomingRules.signupEndDate).trim().slice(0, 10)
      : '';

    const maxUsesPerClient =
      incomingRules.maxUsesPerClient !== '' &&
      incomingRules.maxUsesPerClient !== null &&
      incomingRules.maxUsesPerClient !== undefined
        ? parseInt(incomingRules.maxUsesPerClient, 10) || null
        : null;

    if (clientCriteriaType === 'AGE_RANGE') {
      if ((minAge === null || Number.isNaN(minAge)) && (maxAge === null || Number.isNaN(maxAge))) {
        return res.status(400).json({ error: 'Informe a idade mínima e/ou máxima para o critério de faixa etária.' });
      }
      if (minAge !== null && maxAge !== null && minAge > maxAge) {
        return res.status(400).json({ error: 'A idade mínima não pode ser maior que a idade máxima.' });
      }
    }

    if (clientCriteriaType === 'SIGNUP_PERIOD') {
      if (!signupStartDate && !signupEndDate) {
        return res.status(400).json({ error: 'Informe a data inicial e/ou final do período de cadastro.' });
      }
      if (signupStartDate && signupEndDate && signupStartDate > signupEndDate) {
        return res.status(400).json({ error: 'A data inicial de cadastro não pode ser maior que a data final.' });
      }
    }

    const cleanDescription = String(
      data.description !== undefined ? data.description : (incomingRules.description || '')
    )
      .trim()
      .slice(0, 500);

    const isAdmissionGroup = data.benefitType === 'companion_entry';
    const validGroupSize = isAdmissionGroup ? groupSize(incomingRules.groupSize) : 2;
    if (isAdmissionGroup && (triggerMode !== 'CODE' || appliesTo !== 'ENTRY')) {
      return res.status(400).json({ error: 'A entrada em grupo exige um código e vale somente para a entrada.' });
    }

    const sanitizedRules = {
      description: cleanDescription,
      clientCriteriaType,
      birthdayWindow: clientCriteriaType === 'BIRTHDAY' ? birthdayWindow : 'DAY',
      minAge: clientCriteriaType === 'AGE_RANGE' && !Number.isNaN(minAge) ? minAge : null,
      maxAge: clientCriteriaType === 'AGE_RANGE' && !Number.isNaN(maxAge) ? maxAge : null,
      signupStartDate: clientCriteriaType === 'SIGNUP_PERIOD' ? signupStartDate : '',
      signupEndDate: clientCriteriaType === 'SIGNUP_PERIOD' ? signupEndDate : '',
      maxUsesPerClient: clientCriteriaType !== 'NONE' ? maxUsesPerClient : null,
      companionDiscountPercent: Number(incomingRules.companionDiscountPercent ?? 100),
      primaryDiscountPercent: Number(incomingRules.primaryDiscountPercent ?? 0),
      groupSize: validGroupSize,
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
        if (!existing || isGroupStep(existing)) {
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
        await recordVoucherCreation(tx, unitId, saved.id, actor);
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
      const codeSnippet = finalCode ? ` (Código: ${finalCode})` : ' (Regra Automática)';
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
    if (!existing || isGroupStep(existing)) {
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

    if (!existing || isGroupStep(existing)) {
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
    const {
      code,
      voucherId,
      operation,
      clientAccountId,
      entryPrice = 0,
      lockerPrice = 0,
      consumptionSubtotal = 0,
      items = []
    } = req.body;

    const cleanCode = String(code || '').trim().toUpperCase();
    const cleanVoucherId = String(voucherId || '').trim();

    if (!cleanCode && !cleanVoucherId) {
      return res.status(400).json({ valid: false, error: 'Informe o código ou identificador do voucher.' });
    }

    const voucher = await prisma.coupon.findFirst({
      where: cleanVoucherId
        ? { unitId, id: cleanVoucherId }
        : { unitId, code: cleanCode },
      include: {
        weekDays: true,
        couponBenefitItemRecords: {
          include: {
            product: { select: { id: true, name: true, price: true } }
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

    const now = new Date();
    const eligibility = await checkVoucherEligibility(voucher, now, prisma, { allowGroup: operation === 'checkin' });
    if (!eligibility.valid) {
      return res.status(400).json({ valid: false, error: eligibility.reason });
    }

    if (voucher.issuedClientClaim) {
      if (voucher.issuedClientClaim.status !== 'ACTIVE') {
        return res.status(400).json({ valid: false, error: 'Este cupom nominal já foi utilizado ou cancelado.' });
      }
      if (hasActiveBlock(voucher.issuedClientClaim.client)) {
        return res.status(403).json({ valid: false, error: 'A conta de cliente vinculada a este cupom está bloqueada.' });
      }
    }

    let resolvedClient = voucher.issuedClientClaim?.client || null;
    if (!resolvedClient && clientAccountId) {
      resolvedClient = await prisma.clientAccount.findFirst({
        where: { id: String(clientAccountId).trim(), unitId },
        select: {
          id: true,
          fullName: true,
          username: true,
          birthDate: true,
          createdAt: true,
          ...blockFields
        }
      });
    }

    if (hasActiveBlock(resolvedClient)) {
      return res.status(403).json({ valid: false, error: 'Esta conta de cliente está bloqueada.' });
    }

    const clientCriteria = await evaluateClientCriteria(voucher, resolvedClient, now);
    if (!clientCriteria.eligible) {
      return res.status(400).json({ valid: false, error: clientCriteria.reason });
    }

    const effect = calculateVoucherEffect(voucher, {
      entryPrice,
      lockerPrice,
      consumptionSubtotal,
      items
    });

    const rules = voucher.rules || {};

    return res.json({
      valid: true,
      voucher: {
        id: voucher.id,
        code: voucher.code || null,
        name: voucher.name,
        description: String(rules.description || '').trim(),
        triggerMode: voucher.triggerMode,
        appliesTo: voucher.appliesTo,
        benefitType: voucher.benefitType,
        value: parseFloat(voucher.value),
        reservedForName: voucher.reservedForName,
        parentCouponId: voucher.parentCouponId,
        clientAccountId: resolvedClient?.id || null,
        clientUsername: resolvedClient?.username || null,
        criteriaType: clientCriteria.criteriaType,
        criteriaLabel: clientCriteria.criteriaLabel,
        rules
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
