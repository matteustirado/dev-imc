import prisma from '../config/db.js';

export const WEEKDAY_TO_NUM = {
  SEG: 1,
  TER: 2,
  QUA: 3,
  QUI: 4,
  SEX: 5,
  SAB: 6,
  DOM: 7
};

export const NUM_TO_WEEKDAY = {
  1: 'SEG',
  2: 'TER',
  3: 'QUA',
  4: 'QUI',
  5: 'SEX',
  6: 'SAB',
  7: 'DOM'
};

const INTL_SHORT_TO_ISO = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7
};

export function parseTimeToMinutes(timeStr) {
  if (!timeStr || typeof timeStr !== 'string' || !timeStr.includes(':')) return null;
  const [h, m] = timeStr.split(':').map((n) => parseInt(n, 10));
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

export function formatMinutesToTime(minutes) {
  if (minutes === null || minutes === undefined) return '';
  const h = Math.floor(minutes / 60).toString().padStart(2, '0');
  const m = (minutes % 60).toString().padStart(2, '0');
  return `${h}:${m}`;
}

function getZonedNowParts(date = new Date(), timeZone = 'America/Sao_Paulo') {
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    });
    const parts = Object.fromEntries(formatter.formatToParts(date).map((p) => [p.type, p.value]));
    const hour = Number(parts.hour) % 24;
    const minute = Number(parts.minute);
    return {
      dateStr: `${parts.year}-${parts.month}-${parts.day}`,
      isoWeekday: INTL_SHORT_TO_ISO[parts.weekday] || 1,
      minutes: hour * 60 + minute
    };
  } catch {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const day = date.getDay();
    return {
      dateStr: `${y}-${m}-${d}`,
      isoWeekday: day === 0 ? 7 : day,
      minutes: date.getHours() * 60 + date.getMinutes()
    };
  }
}

export function isWithinTimeWindow(nowDate, startsAtMinute, endsAtMinute, timeZone = 'America/Sao_Paulo') {
  if (startsAtMinute === null || startsAtMinute === undefined || endsAtMinute === null || endsAtMinute === undefined) {
    return true;
  }
  const { minutes: nowMinutes } = getZonedNowParts(nowDate, timeZone);
  if (startsAtMinute <= endsAtMinute) {
    return nowMinutes >= startsAtMinute && nowMinutes <= endsAtMinute;
  }
  return nowMinutes >= startsAtMinute || nowMinutes <= endsAtMinute;
}

export async function checkVoucherEligibility(voucher, now = new Date(), txClient = prisma) {
  if (!voucher) {
    return { valid: false, reason: 'Voucher não encontrado.' };
  }

  if (!voucher.isActive) {
    return { valid: false, reason: 'Este voucher está pausado ou inativo.' };
  }

  if (voucher.validityType === 'individual' && voucher.isUsed) {
    return { valid: false, reason: 'Este voucher de uso único já foi utilizado.' };
  }

  if (voucher.validUntil && now > new Date(voucher.validUntil)) {
    return { valid: false, reason: 'Este voucher expirou.' };
  }

  const usedCount = voucher._count?.couponRedemptionRecords ?? 0;
  if (voucher.usageLimit !== null && voucher.usageLimit !== undefined && usedCount >= voucher.usageLimit) {
    return { valid: false, reason: 'Limite global de usos deste voucher atingido.' };
  }

  if (voucher.linkedCheckInId) {
    const linkedCheckIn = await txClient.checkIn.findUnique({
      where: { id: voucher.linkedCheckInId },
      select: { status: true }
    });
    if (!linkedCheckIn || linkedCheckIn.status === 'CANCELLED') {
      return { valid: false, reason: 'A comanda principal vinculada a este voucher foi cancelada.' };
    }
  }

  const { dateStr: todayStr, isoWeekday } = getZonedNowParts(now);

  if (voucher.validityType === 'individual' && voucher.startsOn) {
    const startStr = new Date(voucher.startsOn).toISOString().split('T')[0];
    const endStr = voucher.endsOn ? new Date(voucher.endsOn).toISOString().split('T')[0] : startStr;
    if (todayStr < startStr) {
      return { valid: false, reason: `Este cupom nominal é válido apenas em ${startStr.split('-').reverse().join('/')}.` };
    }
    if (todayStr > endStr) {
      return { valid: false, reason: 'A data de validade deste cupom nominal já passou.' };
    }
  }

  if (voucher.validityType === 'pontual' && voucher.startsOn) {
    const startStr = new Date(voucher.startsOn).toISOString().split('T')[0];
    if (todayStr !== startStr) {
      return { valid: false, reason: 'Este voucher é válido apenas em data específica.' };
    }
  }

  if (voucher.validityType === 'periodo') {
    if (voucher.startsOn) {
      const startStr = new Date(voucher.startsOn).toISOString().split('T')[0];
      if (todayStr < startStr) {
        return { valid: false, reason: 'Este voucher ainda não entrou em vigência.' };
      }
    }
    if (voucher.endsOn) {
      const endStr = new Date(voucher.endsOn).toISOString().split('T')[0];
      if (todayStr > endStr) {
        return { valid: false, reason: 'O período de validade deste voucher foi encerrado.' };
      }
    }
  }

  if (voucher.validityType === 'semanal') {
    const allowedDays = (voucher.weekDays || []).map((w) => w.weekday);
    if (allowedDays.length > 0 && !allowedDays.includes(isoWeekday)) {
      return { valid: false, reason: 'Este voucher não é válido hoje.' };
    }
  }

  if (!isWithinTimeWindow(now, voucher.startsAtMinute, voucher.endsAtMinute)) {
    return {
      valid: false,
      reason: `Fora do horário permitido (${formatMinutesToTime(voucher.startsAtMinute)} às ${formatMinutesToTime(voucher.endsAtMinute)}).`
    };
  }

  return { valid: true };
}

export function calculateVoucherEffect(voucher, context = {}) {
  const entryPrice = Number(context.entryPrice || 0);
  const lockerPrice = Number(context.lockerPrice || 0);
  const consumptionSubtotal = Number(context.consumptionSubtotal || 0);
  const items = Array.isArray(context.items) ? context.items : [];
  const rules = voucher.rules || {};
  const val = parseFloat(voucher.value) || 0;

  let baseAmount = entryPrice;
  if (voucher.appliesTo === 'LOCKER') baseAmount = lockerPrice;
  else if (voucher.appliesTo === 'CONSUMPTION') baseAmount = consumptionSubtotal;
  else if (voucher.appliesTo === 'TOTAL') baseAmount = entryPrice + lockerPrice + consumptionSubtotal;

  let discountAmount = 0;
  let requiresCompanionName = false;
  let freeItems = [];
  let bonusItems = [];
  let badgeLabel = voucher.name || voucher.code || 'Voucher';

  switch (voucher.benefitType) {
    case 'vip':
      discountAmount = baseAmount;
      badgeLabel = 'VIP (Isento)';
      break;

    case 'percent':
      discountAmount = Number(((baseAmount * Math.min(100, Math.max(0, val))) / 100).toFixed(2));
      badgeLabel = `${val}% OFF`;
      break;

    case 'fixed':
      discountAmount = Math.min(baseAmount, Math.max(0, val));
      badgeLabel = `R$ ${val.toFixed(2).replace('.', ',')} OFF`;
      break;

    case 'fixed_price':
      discountAmount = Math.max(0, baseAmount - val);
      badgeLabel = `Preço Fixo R$ ${val.toFixed(2).replace('.', ',')}`;
      break;

    case 'free_item':
      freeItems = (voucher.couponBenefitItemRecords || []).map((bi) => ({
        productId: bi.productId,
        name: bi.product?.name || 'Item',
        quantity: bi.quantity
      }));
      badgeLabel = `${freeItems.reduce((acc, i) => acc + i.quantity, 0)} Item(ns) Grátis`;
      break;

    case 'companion_entry': {
      requiresCompanionName = true;
      const primaryDiscountPercent = Number(rules.primaryDiscountPercent || 0);
      if (primaryDiscountPercent > 0) {
        discountAmount = Number(((entryPrice * Math.min(100, primaryDiscountPercent)) / 100).toFixed(2));
      }
      const companionPercent = Number(rules.companionDiscountPercent ?? 100);
      badgeLabel = companionPercent === 100 ? 'Dupla (2º Grátis)' : `Dupla (2º ${companionPercent}% OFF)`;
      break;
    }

    case 'buy_x_get_y': {
      const buyQty = Math.max(1, parseInt(rules.buyQty, 10) || 1);
      const getQty = Math.max(1, parseInt(rules.getQty, 10) || 1);
      const targetScope = rules.targetScope || 'PRODUCTS';
      const allowedProductIds = new Set((voucher.couponBenefitItemRecords || []).map((bi) => bi.productId));
      const allowedCategories = new Set((rules.targetCategories || []).map((c) => c.toLowerCase()));

      items.forEach((item) => {
        const qty = parseInt(item.quantity, 10) || 0;
        if (qty < buyQty) return;

        let eligible = false;
        if (targetScope === 'ALL') eligible = true;
        else if (targetScope === 'CATEGORIES') {
          eligible = allowedCategories.has(String(item.category || '').toLowerCase());
        } else {
          eligible = allowedProductIds.has(item.productId);
        }

        if (eligible) {
          const freeUnits = Math.floor(qty / buyQty) * getQty;
          if (freeUnits > 0) {
            bonusItems.push({
              productId: item.productId,
              name: item.name,
              bonusQuantity: freeUnits,
              unitPrice: Number(item.unitPrice || 0),
              label: `${item.name} (${voucher.name || 'Rodada Dupla'})`
            });
          }
        }
      });

      badgeLabel = buyQty === 1 && getQty === 1 ? 'DOUBLE' : `Leve ${buyQty + getQty} Pague ${buyQty}`;
      break;
    }

    default:
      break;
  }

  return {
    discountAmount,
    requiresCompanionName,
    freeItems,
    bonusItems,
    badgeLabel
  };
}

export async function createCompanionChildVoucher(txClient, { parentVoucher, checkInId, companionName, unitId }) {
  const rules = parentVoucher.rules || {};
  const companionPercent = Number(rules.companionDiscountPercent ?? 100);
  const childValidityMinutes = Math.max(5, parseInt(rules.childValidityMinutes, 10) || 30);

  const prefix = (parentVoucher.code || 'DUPLA').slice(0, 8).toUpperCase();
  let childCode = '';
  let exists = true;

  while (exists) {
    const suffix = Math.floor(1000 + Math.random() * 9000);
    childCode = `${prefix}-${suffix}`;
    const found = await txClient.coupon.findUnique({ where: { code: childCode }, select: { id: true } });
    exists = Boolean(found);
  }

  const validUntil = new Date(Date.now() + childValidityMinutes * 60 * 1000);

  const childVoucher = await txClient.coupon.create({
    data: {
      unitId,
      code: childCode,
      name: `${parentVoucher.name || 'Dupla'} · ${companionName}`,
      triggerMode: 'CODE',
      appliesTo: 'ENTRY',
      validityType: 'individual',
      benefitType: companionPercent >= 100 ? 'vip' : 'percent',
      value: companionPercent,
      usageLimit: 1,
      parentCouponId: parentVoucher.id,
      linkedCheckInId: checkInId,
      reservedForName: companionName.trim(),
      validUntil,
      isActive: true,
      isUsed: false,
      rules: {
        generatedFrom: parentVoucher.code,
        companionOfCheckInId: checkInId
      }
    }
  });

  return childVoucher;
}

export async function getActiveAutomaticPromotions(unitId, now = new Date()) {
  const automaticVouchers = await prisma.coupon.findMany({
    where: {
      unitId,
      triggerMode: 'AUTOMATIC',
      isActive: true,
      parentCouponId: null
    },
    include: {
      weekDays: true,
      couponBenefitItemRecords: {
        include: {
          product: {
            select: { id: true, name: true, price: true }
          }
        }
      },
      _count: {
        select: { couponRedemptionRecords: true }
      }
    }
  });

  const activeList = [];

  for (const voucher of automaticVouchers) {
    const check = await checkVoucherEligibility(voucher, now);
    if (check.valid) {
      const rules = voucher.rules || {};
      const buyQty = parseInt(rules.buyQty, 10) || 1;
      const getQty = parseInt(rules.getQty, 10) || 1;

      activeList.push({
        id: voucher.id,
        name: voucher.name,
        appliesTo: voucher.appliesTo,
        benefitType: voucher.benefitType,
        value: parseFloat(voucher.value),
        rules,
        badgeLabel:
          voucher.benefitType === 'buy_x_get_y'
            ? (buyQty === 1 && getQty === 1 ? 'DOUBLE' : `${buyQty}+${getQty}`)
            : voucher.benefitType === 'percent'
              ? `${parseFloat(voucher.value)}% OFF`
              : voucher.name,
        productIds: voucher.couponBenefitItemRecords.map((bi) => bi.productId),
        targetCategories: rules.targetCategories || [],
        targetScope: rules.targetScope || 'PRODUCTS'
      });
    }
  }

  return activeList;
}