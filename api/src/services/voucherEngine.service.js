import prisma from '../config/db.js';
import { groupSize, isGroupStep } from './groupAdmission.service.js';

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

export function getZonedNowParts(date = new Date(), timeZone = 'America/Sao_Paulo') {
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
    const year = Number(parts.year);
    const month = Number(parts.month);
    const day = Number(parts.day);
    const hour = Number(parts.hour) % 24;
    const minute = Number(parts.minute);
    return {
      year,
      month,
      day,
      dateStr: `${parts.year}-${parts.month}-${parts.day}`,
      isoWeekday: INTL_SHORT_TO_ISO[parts.weekday] || 1,
      minutes: hour * 60 + minute
    };
  } catch {
    const year = date.getFullYear();
    const month = date.getMonth() + 1;
    const day = date.getDate();
    const weekDay = date.getDay();
    return {
      year,
      month,
      day,
      dateStr: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      isoWeekday: weekDay === 0 ? 7 : weekDay,
      minutes: date.getHours() * 60 + date.getMinutes()
    };
  }
}

export function voucherDateDeadline(endsOn) {
  const target = new Date(endsOn);
  target.setUTCHours(23, 59, 59, 999);
  let estimate = new Date(target);
  for (let i = 0; i < 3; i++) {
    const local = getZonedNowParts(estimate);
    const shown = Date.UTC(local.year, local.month - 1, local.day, 0, local.minutes, 59, 999);
    const correction = target.getTime() - shown;
    if (correction === 0) break;
    estimate = new Date(estimate.getTime() + correction);
  }
  return estimate;
}

function parseDateOnlyParts(rawValue) {
  if (!rawValue) return null;
  const iso = rawValue instanceof Date
    ? rawValue.toISOString().slice(0, 10)
    : String(rawValue).trim().slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
    dateStr: iso
  };
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function calculateAgeOnParts(birthParts, todayParts) {
  if (!birthParts || !todayParts) return null;
  let age = todayParts.year - birthParts.year;
  if (
    todayParts.month < birthParts.month ||
    (todayParts.month === birthParts.month && todayParts.day < birthParts.day)
  ) {
    age -= 1;
  }
  return age;
}

function matchesBirthdayWindow(birthParts, todayParts, windowType = 'DAY') {
  if (!birthParts || !todayParts) return false;

  if (windowType === 'MONTH') {
    return birthParts.month === todayParts.month;
  }

  const normalizeBirthdayDay = (year) => {
    if (birthParts.month === 2 && birthParts.day === 29 && !isLeapYear(year)) {
      return 28;
    }
    return birthParts.day;
  };

  if (windowType === 'WEEK') {
    const todayUtc = Date.UTC(todayParts.year, todayParts.month - 1, todayParts.day);
    const weekStartUtc = todayUtc - (todayParts.isoWeekday - 1) * 86400000;
    const weekEndUtc = weekStartUtc + 6 * 86400000;

    for (const candidateYear of [todayParts.year - 1, todayParts.year, todayParts.year + 1]) {
      const candidateUtc = Date.UTC(
        candidateYear,
        birthParts.month - 1,
        normalizeBirthdayDay(candidateYear)
      );
      if (candidateUtc >= weekStartUtc && candidateUtc <= weekEndUtc) {
        return true;
      }
    }
    return false;
  }

  const effectiveDay = normalizeBirthdayDay(todayParts.year);
  return birthParts.month === todayParts.month && effectiveDay === todayParts.day;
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

export async function checkVoucherEligibility(voucher, now = new Date(), txClient = prisma, { allowGroup = false, allowGroupStep = false } = {}) {
  if (!voucher) {
    return { valid: false, reason: 'Voucher não encontrado.' };
  }

  if ((isGroupStep(voucher) && !allowGroupStep) || (voucher.benefitType === 'companion_entry' && !allowGroup)) {
    return { valid: false, reason: 'Este voucher é exclusivo do check-in em grupo.' };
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

export async function evaluateClientCriteria(voucher, client, now = new Date(), txClient = prisma) {
  const rules = voucher?.rules || {};
  const criteriaType = rules.clientCriteriaType || 'NONE';

  if (criteriaType === 'NONE') {
    return { eligible: true, criteriaType: 'NONE', criteriaLabel: null };
  }

  if (!client) {
    return {
      eligible: false,
      criteriaType,
      reason: 'Este benefício exige a identificação de um cliente cadastrado (@username).'
    };
  }

  const maxUsesPerClient = parseInt(rules.maxUsesPerClient, 10);
  if (!Number.isNaN(maxUsesPerClient) && maxUsesPerClient > 0 && client.id) {
    const clientUsedCount = await txClient.couponRedemption.count({
      where: {
        couponId: voucher.id,
        checkIn: {
          clientAccountId: client.id,
          status: { not: 'CANCELLED' }
        }
      }
    });

    if (clientUsedCount >= maxUsesPerClient) {
      return {
        eligible: false,
        criteriaType,
        reason: 'Este cliente já atingiu o limite de usos para este benefício.'
      };
    }
  }

  const todayParts = getZonedNowParts(now);

  if (criteriaType === 'BIRTHDAY') {
    const birthParts = parseDateOnlyParts(client.birthDate);
    if (!birthParts) {
      return {
        eligible: false,
        criteriaType,
        reason: 'Cliente não possui data de nascimento cadastrada.'
      };
    }

    const windowType = ['DAY', 'WEEK', 'MONTH'].includes(rules.birthdayWindow)
      ? rules.birthdayWindow
      : 'DAY';

    if (!matchesBirthdayWindow(birthParts, todayParts, windowType)) {
      return {
        eligible: false,
        criteriaType,
        reason: 'Cliente fora do período de aniversário para este benefício.'
      };
    }

    const labelMap = {
      DAY: 'Aniversariante do Dia',
      WEEK: 'Aniversariante da Semana',
      MONTH: 'Aniversariante do Mês'
    };

    return {
      eligible: true,
      criteriaType,
      criteriaLabel: labelMap[windowType]
    };
  }

  if (criteriaType === 'AGE_RANGE') {
    const birthParts = parseDateOnlyParts(client.birthDate);
    if (!birthParts) {
      return {
        eligible: false,
        criteriaType,
        reason: 'Cliente não possui data de nascimento cadastrada.'
      };
    }

    const age = calculateAgeOnParts(birthParts, todayParts);
    const minAge = rules.minAge !== null && rules.minAge !== undefined && rules.minAge !== ''
      ? parseInt(rules.minAge, 10)
      : null;
    const maxAge = rules.maxAge !== null && rules.maxAge !== undefined && rules.maxAge !== ''
      ? parseInt(rules.maxAge, 10)
      : null;

    if (minAge !== null && !Number.isNaN(minAge) && age < minAge) {
      return {
        eligible: false,
        criteriaType,
        reason: `Benefício exclusivo para clientes a partir de ${minAge} anos.`
      };
    }

    if (maxAge !== null && !Number.isNaN(maxAge) && age > maxAge) {
      return {
        eligible: false,
        criteriaType,
        reason: `Benefício exclusivo para clientes até ${maxAge} anos.`
      };
    }

    let criteriaLabel = 'Benefício por Faixa Etária';
    if (minAge !== null && maxAge !== null) criteriaLabel = `Faixa Etária (${minAge} a ${maxAge} anos)`;
    else if (minAge !== null) criteriaLabel = `Faixa Etária (${minAge}+ anos)`;
    else if (maxAge !== null) criteriaLabel = `Faixa Etária (até ${maxAge} anos)`;

    return {
      eligible: true,
      criteriaType,
      criteriaLabel
    };
  }

  if (criteriaType === 'SIGNUP_PERIOD') {
    if (!client.createdAt) {
      return {
        eligible: false,
        criteriaType,
        reason: 'Data de cadastro do cliente indisponível.'
      };
    }

    const signupParts = getZonedNowParts(new Date(client.createdAt));
    const startStr = rules.signupStartDate ? String(rules.signupStartDate).slice(0, 10) : '';
    const endStr = rules.signupEndDate ? String(rules.signupEndDate).slice(0, 10) : '';

    if (startStr && signupParts.dateStr < startStr) {
      return {
        eligible: false,
        criteriaType,
        reason: 'Cadastro anterior ao período promocional.'
      };
    }

    if (endStr && signupParts.dateStr > endStr) {
      return {
        eligible: false,
        criteriaType,
        reason: 'Cadastro posterior ao período promocional.'
      };
    }

    return {
      eligible: true,
      criteriaType,
      criteriaLabel: 'Benefício por Período de Cadastro'
    };
  }

  return { eligible: true, criteriaType: 'NONE', criteriaLabel: null };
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
  let admissionGroupSize = null;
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
      admissionGroupSize = groupSize(rules.groupSize);
      const primaryDiscountPercent = Number(rules.primaryDiscountPercent || 0);
      if (primaryDiscountPercent > 0) {
        discountAmount = Number(((entryPrice * Math.min(100, primaryDiscountPercent)) / 100).toFixed(2));
      }
      const companionPercent = Number(rules.companionDiscountPercent ?? 100);
      badgeLabel = admissionGroupSize === 2
        ? companionPercent === 100 ? 'Dupla (2ª grátis)' : `Dupla (2ª: ${companionPercent}%)`
        : `Grupo de ${admissionGroupSize} pessoas`;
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
    admissionGroupSize,
    freeItems,
    bonusItems,
    badgeLabel
  };
}

export async function findEligibleAutoVouchersForClient({
  unitId,
  client,
  entryPrice = 0,
  lockerPrice = 0,
  consumptionSubtotal = 0,
  now = new Date(),
  txClient = prisma
}) {
  if (!unitId || !client) return [];

  const candidates = await txClient.coupon.findMany({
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
          product: { select: { id: true, name: true, price: true } }
        }
      },
      _count: {
        select: { couponRedemptionRecords: true }
      }
    },
    orderBy: { createdAt: 'desc' }
  });

  const eligibleList = [];

  for (const voucher of candidates) {
    const rules = voucher.rules || {};
    const criteriaType = rules.clientCriteriaType || 'NONE';
    if (criteriaType === 'NONE') continue;

    const baseCheck = await checkVoucherEligibility(voucher, now, txClient);
    if (!baseCheck.valid) continue;

    const clientCheck = await evaluateClientCriteria(voucher, client, now, txClient);
    if (!clientCheck.eligible) continue;

    const effect = calculateVoucherEffect(voucher, {
      entryPrice,
      lockerPrice,
      consumptionSubtotal
    });

    eligibleList.push({
      voucher,
      effect,
      criteriaType: clientCheck.criteriaType,
      criteriaLabel: clientCheck.criteriaLabel,
      description: String(rules.description || '').trim()
    });
  }

  eligibleList.sort((a, b) => {
    const vipA = a.voucher.benefitType === 'vip' ? 1 : 0;
    const vipB = b.voucher.benefitType === 'vip' ? 1 : 0;
    if (vipA !== vipB) return vipB - vipA;
    if (b.effect.discountAmount !== a.effect.discountAmount) {
      return b.effect.discountAmount - a.effect.discountAmount;
    }
    return (b.effect.freeItems?.length || 0) - (a.effect.freeItems?.length || 0);
  });

  return eligibleList;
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
        companionOfCheckInId: checkInId,
        description: rules.description || ''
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
    const rules = voucher.rules || {};
    if (rules.clientCriteriaType && rules.clientCriteriaType !== 'NONE') {
      continue;
    }

    const check = await checkVoucherEligibility(voucher, now);
    if (check.valid) {
      const buyQty = parseInt(rules.buyQty, 10) || 1;
      const getQty = parseInt(rules.getQty, 10) || 1;

      activeList.push({
        id: voucher.id,
        name: voucher.name,
        description: String(rules.description || '').trim(),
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
