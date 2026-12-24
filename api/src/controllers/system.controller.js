import prisma from '../config/db.js';
import { syncUnitCashLimitAlerts } from '../services/cashLimitAlert.service.js';
import { parseCardFeeRate } from '../services/financeSettings.service.js';
import { readMoney } from '../services/financialIntegrity.service.js';
import { updatePublicPricingVisibility } from '../services/publicPricingVisibility.service.js';
import { dispatchNotification } from '../services/notification.service.js';
import { normalizeReceiptAddress, prepareReceiptLogo } from '../services/receiptBranding.service.js';
import {
  parseTimeToMinutes,
  formatMinutesToTime,
  parseDecimalInput,
  parseWeekdaysField
} from '../services/pricing.service.js';
import { invalidatePublicSiteCache } from './publicSite.controller.js';

function formatRulesSnapshot(settings, rules) {
  return JSON.stringify({
    basePrice: settings ? Number(parseFloat(settings.basePrice || 0).toFixed(2)) : null,
    singlePriceEnabled: settings?.singlePriceEnabled === true,
    immediateDiscountActive: Boolean(settings?.immediateDiscountActive),
    immediateDiscountValue: settings?.immediateDiscountValue ? Number(parseFloat(settings.immediateDiscountValue).toFixed(2)) : null,
    rules: (rules || [])
      .map((r) => ({
        kind: r.kind,
        weekdays: r.weekdays || '',
        start: r.startsAtMinute ?? null,
        end: r.endsAtMinute ?? null,
        date: r.eventDate ? new Date(r.eventDate).toISOString().split('T')[0] : '',
        name: r.name || '',
        price: Number(parseFloat(r.price || 0).toFixed(2))
      }))
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))
  });
}

export const getSystemSettings = async (req, res) => {
  try {
    const unitId = req.user.unitId;

    let settings = await prisma.unitSettings.findUnique({
      where: { unitId }
    });

    if (!settings) {
      settings = await prisma.unitSettings.create({
        data: {
          unitId,
          companyName: "Ipanema Men's Club",
          basePrice: 50.0,
          nfcEnabled: true
        }
      });
    }

    const priceRules = await prisma.admissionPriceRule.findMany({
      where: { unitId },
      orderBy: [{ startsAtMinute: 'asc' }, { eventDate: 'asc' }]
    });

    const formattedData = {
      companyName: settings.companyName || '',
      cnpj: settings.cnpj || '',
      address: settings.address || '',
      contactPhone: settings.contactPhone || '',
      companyLogoBase64: settings.companyLogoBase64 || null,

      basePrice: settings.basePrice.toString(),
      publicPricingVisible: settings.publicPricingVisible === true,
      singlePriceEnabled: settings.singlePriceEnabled === true,
      immediateDiscountActive: settings.immediateDiscountActive,
      immediateDiscountValue: settings.immediateDiscountValue?.toString() || '',

      lostCardFeeActive: settings.lostCardFeeActive,
      lostCardFeeValue: settings.lostCardFeeValue?.toString() || '',
      consumptionLimitActive: settings.consumptionLimitActive,
      consumptionLimitValue: settings.consumptionLimitValue?.toString() || '',
      serviceTaxActive: settings.serviceTaxActive,
      pixKey: settings.pixKey || '',
      cardFeePassThrough: settings.cardFeePassThrough,
      ...(['ADMIN','DEVELOPER'].includes(req.user.role) ? {debitCardFeeRate: settings.debitCardFeeRate?.toString() ?? '', creditCardFeeRate: settings.creditCardFeeRate?.toString() ?? ''} : {}),
      cashDrawerLimitActive: settings.cashDrawerLimitActive,
      cashDrawerLimitValue: settings.cashDrawerLimitValue?.toString() || '',

      nfcEnabled: settings.nfcEnabled,
      returnsEnabled: settings.returnsEnabled,
      returnTimeLimit: settings.returnTimeLimit?.toString() || '',
      selfServiceEnabled: settings.selfServiceEnabled,
      autoPrintEnabled: settings.autoPrintEnabled,
      cashDrawerPulse: settings.cashDrawerPulse,

      managerPinForCancel: settings.managerPinForCancel,
      cancelToleranceTime: settings.cancelToleranceTime?.toString() || '',
      managerPinForBleed: settings.managerPinForBleed,
      stockRuptureAlert: settings.stockRuptureAlert?.toString() || '',

      scheduleRules: [],
      holidayWindows: [],
      holidayDates: []
    };

    for (const rule of priceRules) {
      if (rule.kind === 'WEEKDAY_TIME_WINDOW') {
        formattedData.scheduleRules.push({
          id: rule.id,
          name: rule.name || '',
          weekdays: parseWeekdaysField(rule.weekdays),
          start: formatMinutesToTime(rule.startsAtMinute),
          end: formatMinutesToTime(rule.endsAtMinute),
          price: Number(parseFloat(rule.price)).toFixed(2).replace('.', ',')
        });
      } else if (rule.kind === 'HOLIDAY_WINDOW') {
        formattedData.holidayWindows.push({
          id: rule.id,
          start: formatMinutesToTime(rule.startsAtMinute),
          end: formatMinutesToTime(rule.endsAtMinute),
          price: Number(parseFloat(rule.price)).toFixed(2).replace('.', ',')
        });
      } else if ((rule.kind === 'HOLIDAY_DATE' || rule.kind === 'SPECIAL_DATE') && rule.eventDate) {
        formattedData.holidayDates.push({
          id: rule.id,
          date: new Date(rule.eventDate).toISOString().split('T')[0],
          name: rule.name || ''
        });
      }
    }

    formattedData.holidayDates.sort((a, b) => a.date.localeCompare(b.date));

    return res.json({ settings: formattedData });
  } catch (error) {
    console.error('Erro ao buscar configurações:', error);
    return res.status(500).json({ error: 'Erro ao buscar configurações.' });
  }
};

export const updateSystemSettings = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actor = req.user;
    const data = req.body || {};

    const [previousSettings, previousRules] = await Promise.all([
      prisma.unitSettings.findUnique({ where: { unitId } }),
      prisma.admissionPriceRule.findMany({ where: { unitId } })
    ]);

    if (data.publicPricingVisible !== undefined && typeof data.publicPricingVisible !== 'boolean') return res.status(400).json({ error: 'Informe uma visibilidade válida.' });
    if (data.singlePriceEnabled !== undefined && typeof data.singlePriceEnabled !== "boolean") return res.status(400).json({ error: "Informe um modo de tarifa válido." });
    const prevSnapshot = formatRulesSnapshot(previousSettings, previousRules);

    const previousLogo = previousSettings?.companyLogoBase64 || null;
    const incomingLogo = data.companyLogoBase64;
    const companyLogoBase64 = incomingLogo === undefined || incomingLogo === previousLogo
      ? previousLogo
      : incomingLogo === null || incomingLogo === '' ? null : await prepareReceiptLogo(incomingLogo);

    const newBasePrice = parseDecimalInput(data.basePrice, 0);
    if ((data.singlePriceEnabled ?? previousSettings?.singlePriceEnabled) && (!/^\d+(?:[.,]\d{1,2})?$/.test(String(data.basePrice ?? "").trim()) || !Number.isFinite(newBasePrice) || newBasePrice > 9999999999.99)) return res.status(400).json({ error: "Informe o preço único válido." });
    const immediateDiscountVal =
      data.immediateDiscountValue !== '' && data.immediateDiscountValue !== null && data.immediateDiscountValue !== undefined
        ? parseDecimalInput(data.immediateDiscountValue, null)
        : null;

    if (data.cashDrawerLimitActive !== undefined && typeof data.cashDrawerLimitActive !== "boolean") return res.status(400).json({ error: "Informe um estado válido para o limite de caixa." });
    const nextCashLimitActive = data.cashDrawerLimitActive ?? previousSettings?.cashDrawerLimitActive ?? false;
    const rawCashLimit = data.cashDrawerLimitValue === undefined ? previousSettings?.cashDrawerLimitValue : data.cashDrawerLimitValue;
    const cashLimitChanged = data.cashDrawerLimitActive !== undefined || data.cashDrawerLimitValue !== undefined;
    const nextCashLimit = rawCashLimit === null || rawCashLimit === undefined || rawCashLimit === "" ? null : (cashLimitChanged ? readMoney(String(rawCashLimit), {max: 9999999999.99}) : Number(rawCashLimit));
    if (cashLimitChanged && nextCashLimitActive && !(nextCashLimit > 0)) return res.status(400).json({error: "Informe um limite de dinheiro em caixa maior que zero."});
    const settingsPayload = {
      companyName: data.companyName,
      cnpj: data.cnpj,
      address: normalizeReceiptAddress(data.address),
      contactPhone: data.contactPhone,
      companyLogoBase64,
      basePrice: newBasePrice,
      ...(data.singlePriceEnabled === undefined ? {} : { singlePriceEnabled: data.singlePriceEnabled }),
      immediateDiscountActive: Boolean(data.immediateDiscountActive),
      immediateDiscountValue: immediateDiscountVal,
      lostCardFeeActive: Boolean(data.lostCardFeeActive),
      lostCardFeeValue: data.lostCardFeeValue ? parseDecimalInput(data.lostCardFeeValue, null) : null,
      consumptionLimitActive: Boolean(data.consumptionLimitActive),
      consumptionLimitValue: data.consumptionLimitValue ? parseDecimalInput(data.consumptionLimitValue, null) : null,
      serviceTaxActive: Boolean(data.serviceTaxActive),
      pixKey: data.pixKey,
      cardFeePassThrough: Boolean(data.cardFeePassThrough),
      ...(data.debitCardFeeRate === undefined ? {} : {debitCardFeeRate: parseCardFeeRate(data.debitCardFeeRate)}),
      ...(data.creditCardFeeRate === undefined ? {} : {creditCardFeeRate: parseCardFeeRate(data.creditCardFeeRate)}),
      ...(data.cashDrawerLimitActive === undefined ? {} : {cashDrawerLimitActive: nextCashLimitActive}),
      ...(data.cashDrawerLimitValue === undefined ? {} : {cashDrawerLimitValue: nextCashLimit}),
      nfcEnabled: Boolean(data.nfcEnabled),
      returnsEnabled: Boolean(data.returnsEnabled),
      returnTimeLimit: data.returnTimeLimit ? parseInt(data.returnTimeLimit, 10) : null,
      selfServiceEnabled: Boolean(data.selfServiceEnabled),
      autoPrintEnabled: Boolean(data.autoPrintEnabled),
      cashDrawerPulse: Boolean(data.cashDrawerPulse),
      managerPinForCancel: Boolean(data.managerPinForCancel),
      cancelToleranceTime: data.cancelToleranceTime ? parseInt(data.cancelToleranceTime, 10) : null,
      managerPinForBleed: Boolean(data.managerPinForBleed),
      stockRuptureAlert: data.stockRuptureAlert ? parseInt(data.stockRuptureAlert, 10) : null
    };

    const preservePriceRules = data.preservePriceRules === true;
    const rulesToCreate = [];

    for (const rule of data.scheduleRules || []) {
      const days = parseWeekdaysField(rule.weekdays);
      const startMin = parseTimeToMinutes(rule.start);
      const endMin = parseTimeToMinutes(rule.end);
      const price = parseDecimalInput(rule.price, NaN);

      if (days.length > 0 && startMin !== null && endMin !== null && !Number.isNaN(price) && price >= 0) {
        rulesToCreate.push({
          unitId,
          kind: 'WEEKDAY_TIME_WINDOW',
          weekdays: days.join(','),
          startsAtMinute: startMin,
          endsAtMinute: endMin,
          name: String(rule.name || '').trim() || null,
          price
        });
      }
    }

    for (const win of data.holidayWindows || []) {
      const startMin = parseTimeToMinutes(win.start);
      const endMin = parseTimeToMinutes(win.end);
      const price = parseDecimalInput(win.price, NaN);

      if (startMin !== null && endMin !== null && !Number.isNaN(price) && price >= 0) {
        rulesToCreate.push({
          unitId,
          kind: 'HOLIDAY_WINDOW',
          startsAtMinute: startMin,
          endsAtMinute: endMin,
          price
        });
      }
    }

    const seenHolidayDates = new Set();
    for (const hd of data.holidayDates || []) {
      const cleanDate = String(hd.date || '').trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate) || seenHolidayDates.has(cleanDate)) continue;
      seenHolidayDates.add(cleanDate);

      rulesToCreate.push({
        unitId,
        kind: 'HOLIDAY_DATE',
        eventDate: new Date(`${cleanDate}T00:00:00.000Z`),
        name: String(hd.name || '').trim() || 'Feriado',
        price: 0
      });
    }

    if (data.preservePriceRules === false) {
      const requestedCount = (data.scheduleRules || []).length + (data.holidayWindows || []).length + (data.holidayDates || []).length;
      if (rulesToCreate.length !== requestedCount || rulesToCreate.some(rule => rule.eventDate && !Number.isFinite(rule.eventDate.getTime()))) return res.status(400).json({ error: 'Revise as regras de tarifa e datas especiais antes de salvar.' });
    }

    await prisma.$transaction(async (tx) => {
      await tx.unitSettings.upsert({
        where: { unitId },
        create: { unitId, ...settingsPayload },
        update: settingsPayload
      });

      if (data.publicPricingVisible !== undefined) await updatePublicPricingVisibility(tx, { unitId, actorId: actor.id, visible: data.publicPricingVisible });
      if (!preservePriceRules) await tx.admissionPriceRule.deleteMany({ where: { unitId } });

      if (!preservePriceRules && rulesToCreate.length > 0) {
        await tx.admissionPriceRule.createMany({ data: rulesToCreate });
      }
    });


    invalidatePublicSiteCache();

    const nextSnapshot = formatRulesSnapshot({ ...previousSettings, ...settingsPayload }, preservePriceRules ? previousRules : rulesToCreate);
    const pricingChanged = prevSnapshot !== nextSnapshot;

    const io = req.app.get('io');
    if (data.cashDrawerLimitActive !== undefined || data.cashDrawerLimitValue !== undefined) await syncUnitCashLimitAlerts({io,unitId});
    if (io) {
      io.emit('system_settings_updated', { unitId });
      io.emit('new_checkin', { unitId, source: 'pricing_updated' });
    }

    if (pricingChanged) {
      const formattedPrice = newBasePrice.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
      await dispatchNotification({
        io,
        unitId,
        category: 'PRICING',
        severity: 'WARNING',
        title: 'Tabela de Preços Atualizada',
        body: `${actor.name} atualizou as regras de precificação (tarifa base: ${formattedPrice}). As próximas entradas já usarão a nova tabela.`,
        metadata: {
          basePrice: newBasePrice,
          scheduleRulesCount: rulesToCreate.filter((r) => r.kind === 'WEEKDAY_TIME_WINDOW').length,
          holidayDatesCount: rulesToCreate.filter((r) => r.kind === 'HOLIDAY_DATE').length
        },
        createdById: actor.id,
        targetRoles: ['RECEPTION', 'SUPERVISOR', 'ADMIN'],
        excludeUserId: actor.id
      });
    }

    return res.json({ success: true });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('Erro ao salvar configurações:', error);
    return res.status(500).json({ error: 'Erro interno ao salvar configurações.' });
  }
};
export const setPublicPricingVisibility = async (req, res) => {
  try {
    const visible = await prisma.$transaction(tx => updatePublicPricingVisibility(tx, {
      unitId: req.user.unitId, actorId: req.user.id, visible: req.body?.visible
    }));
    invalidatePublicSiteCache();
    return res.json({ visible });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error('Erro ao alterar publicação de preços:', error);
    return res.status(500).json({ error: 'Não foi possível alterar a publicação dos preços.' });
  }
};
