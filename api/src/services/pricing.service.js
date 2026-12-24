import prisma from '../config/db.js';

export const WEEKDAY_KEYS = ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB', 'DOM'];

const INTL_WEEKDAY_MAP = {
  Sun: 'DOM',
  Mon: 'SEG',
  Tue: 'TER',
  Wed: 'QUA',
  Thu: 'QUI',
  Fri: 'SEX',
  Sat: 'SAB'
};

const WEEKDAY_KEY_TO_NUM = {
  DOM: 1,
  SEG: 2,
  TER: 3,
  QUA: 4,
  QUI: 5,
  SEX: 6,
  SAB: 7
};

export function parseTimeToMinutes(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function formatMinutesToTime(minutes) {
  if (minutes === null || minutes === undefined || Number.isNaN(Number(minutes))) return '';
  const total = Math.max(0, Math.min(1439, parseInt(minutes, 10)));
  const h = String(Math.floor(total / 60)).padStart(2, '0');
  const m = String(total % 60).padStart(2, '0');
  return `${h}:${m}`;
}

export function parseDecimalInput(rawValue, fallback = 0) {
  if (rawValue === null || rawValue === undefined || rawValue === '') return fallback;
  const normalized = String(rawValue).trim().replace(',', '.');
  const parsed = parseFloat(normalized);
  return Number.isNaN(parsed) ? fallback : Number(parsed.toFixed(2));
}

export function parseWeekdaysField(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map((d) => String(d).trim().toUpperCase()).filter((d) => WEEKDAY_KEYS.includes(d));
  }
  return String(raw)
    .split(',')
    .map((d) => d.trim().toUpperCase())
    .filter((d) => WEEKDAY_KEYS.includes(d));
}

export function isMinuteInWindow(nowMin, startMin, endMin) {
  if (startMin === null || startMin === undefined || endMin === null || endMin === undefined) {
    return false;
  }
  if (startMin <= endMin) {
    return nowMin >= startMin && nowMin <= endMin;
  }
  return nowMin >= startMin || nowMin <= endMin;
}

function getZonedDateContext(date = new Date(), timeZone = 'America/Sao_Paulo') {
  let parts;
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: timeZone || 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    });
    parts = Object.fromEntries(formatter.formatToParts(date).map((p) => [p.type, p.value]));
  } catch {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const days = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB'];
    const prev = new Date(Date.UTC(y, date.getMonth(), date.getDate() - 1));
    return {
      todayStr: `${y}-${m}-${d}`,
      yesterdayStr: prev.toISOString().split('T')[0],
      weekdayKey: days[date.getDay()],
      weekdayNum: date.getDay() + 1,
      minutes: date.getHours() * 60 + date.getMinutes()
    };
  }

  const year = Number(parts.year);
  const month = Number(parts.month);
  const day = Number(parts.day);
  const hour = Number(parts.hour) % 24;
  const minute = Number(parts.minute);
  const weekdayKey = INTL_WEEKDAY_MAP[parts.weekday] || 'DOM';

  const prevDateUtc = new Date(Date.UTC(year, month - 1, day - 1));

  return {
    todayStr: `${parts.year}-${parts.month}-${parts.day}`,
    yesterdayStr: prevDateUtc.toISOString().split('T')[0],
    weekdayKey,
    weekdayNum: WEEKDAY_KEY_TO_NUM[weekdayKey] || 1,
    minutes: hour * 60 + minute
  };
}

function formatRuleEventDate(eventDate) {
  if (!eventDate) return '';
  return new Date(eventDate).toISOString().split('T')[0];
}

export async function resolveAdmissionPricing(unitId, now = new Date(), txClient = prisma) {
  const [unit, existingSettings, priceRules] = await Promise.all([
    txClient.unit.findUnique({ where: { id: unitId }, select: { timezone: true } }),
    txClient.unitSettings.findUnique({ where: { unitId } }),
    txClient.admissionPriceRule.findMany({ where: { unitId } })
  ]);

  let settings = existingSettings;
  if (!settings) {
    settings = await txClient.unitSettings.create({
      data: {
        unitId,
        basePrice: 50.0,
        nfcEnabled: true
      }
    });
  }

  const { todayStr, yesterdayStr, weekdayKey, weekdayNum, minutes: nowMin } = getZonedDateContext(
    now,
    unit?.timezone || 'America/Sao_Paulo'
  );

  const holidayDates = priceRules.filter(
    (r) => (r.kind === 'HOLIDAY_DATE' || r.kind === 'SPECIAL_DATE') && r.eventDate
  );
  const holidayWindows = priceRules.filter((r) => r.kind === 'HOLIDAY_WINDOW');
  const scheduleRules = priceRules.filter((r) => r.kind === 'WEEKDAY_TIME_WINDOW');

  let price = parseFloat(settings.basePrice) || 0;
  let matched = settings.singlePriceEnabled === true;
  let ruleLabel = matched ? 'Preço único' : 'Tarifa Base';

  const todayHoliday = holidayDates.find((r) => formatRuleEventDate(r.eventDate) === todayStr);
  if (!matched && todayHoliday) {
    const matchedHolidayWindow = holidayWindows.find((w) =>
      isMinuteInWindow(nowMin, w.startsAtMinute, w.endsAtMinute)
    );

    if (matchedHolidayWindow) {
      price = parseFloat(matchedHolidayWindow.price);
      ruleLabel = `Feriado${todayHoliday.name ? ` (${todayHoliday.name})` : ''} · ${formatMinutesToTime(matchedHolidayWindow.startsAtMinute)}–${formatMinutesToTime(matchedHolidayWindow.endsAtMinute)}`;
      matched = true;
    } else if (parseFloat(todayHoliday.price) > 0) {
      price = parseFloat(todayHoliday.price);
      ruleLabel = todayHoliday.name || 'Feriado / Especial';
      matched = true;
    }
  }

  if (!matched) {
    const yesterdayHoliday = holidayDates.find((r) => formatRuleEventDate(r.eventDate) === yesterdayStr);
    if (yesterdayHoliday) {
      const carryoverWindow =
        holidayWindows.find(
          (w) =>
            w.startsAtMinute !== null &&
            w.endsAtMinute !== null &&
            w.startsAtMinute > w.endsAtMinute &&
            nowMin <= w.endsAtMinute
        ) ||
        holidayWindows.find(
          (w) =>
            w.startsAtMinute !== null &&
            w.endsAtMinute !== null &&
            w.startsAtMinute === 0 &&
            w.endsAtMinute <= 359 &&
            nowMin <= w.endsAtMinute
        );

      if (carryoverWindow) {
        price = parseFloat(carryoverWindow.price);
        ruleLabel = `Feriado${yesterdayHoliday.name ? ` (${yesterdayHoliday.name})` : ''} · até ${formatMinutesToTime(carryoverWindow.endsAtMinute)}`;
        matched = true;
      } else if (parseFloat(yesterdayHoliday.price) > 0 && nowMin <= 359) {
        price = parseFloat(yesterdayHoliday.price);
        ruleLabel = `${yesterdayHoliday.name || 'Feriado'} · até 05:59`;
        matched = true;
      }
    }
  }

  if (!matched) {
    const matchedSchedule = scheduleRules.find((r) => {
      const days = parseWeekdaysField(r.weekdays);
      return days.includes(weekdayKey) && isMinuteInWindow(nowMin, r.startsAtMinute, r.endsAtMinute);
    });

    if (matchedSchedule) {
      price = parseFloat(matchedSchedule.price);
      const prefix = matchedSchedule.name ? `${matchedSchedule.name} · ` : `${weekdayKey} · `;
      ruleLabel = `${prefix}${formatMinutesToTime(matchedSchedule.startsAtMinute)}–${formatMinutesToTime(matchedSchedule.endsAtMinute)}`;
      matched = true;
    }
  }

  if (!matched) {
    const legacyTimeRule = priceRules.find(
      (r) => r.kind === 'TIME_WINDOW' && isMinuteInWindow(nowMin, r.startsAtMinute, r.endsAtMinute)
    );
    if (legacyTimeRule) {
      price = parseFloat(legacyTimeRule.price);
      ruleLabel = `Lote ${formatMinutesToTime(legacyTimeRule.startsAtMinute)}–${formatMinutesToTime(legacyTimeRule.endsAtMinute)}`;
      matched = true;
    } else {
      const legacyWeekdayRule = priceRules.find((r) => r.kind === 'WEEKDAY' && r.weekday === weekdayNum);
      if (legacyWeekdayRule) {
        price = parseFloat(legacyWeekdayRule.price);
        ruleLabel = 'Tarifa do Dia';
        matched = true;
      }
    }
  }

  const baseEntryPrice = Number(price.toFixed(2));
  let finalEntryPrice = baseEntryPrice;

  if (settings.immediateDiscountActive && settings.immediateDiscountValue) {
    const pct = Math.min(100, Math.max(0, parseFloat(settings.immediateDiscountValue) || 0));
    if (pct > 0) {
      finalEntryPrice = Number((finalEntryPrice * (1 - pct / 100)).toFixed(2));
      ruleLabel = `${ruleLabel} · -${pct}% Imediato`;
    }
  }

  const nfcEnabled = Boolean(settings.nfcEnabled);
  const wristbandDeposit =
    nfcEnabled && settings.lostCardFeeActive ? parseFloat(settings.lostCardFeeValue || 0) : 0;

  return {
    settings,
    baseEntryPrice,
    entryPrice: finalEntryPrice,
    priceRuleLabel: ruleLabel,
    nfcEnabled,
    returnsEnabled: Boolean(settings.returnsEnabled),
    wristbandDeposit
  };
}