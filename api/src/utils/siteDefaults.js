import { parseWeekdaysField } from '../services/pricing.service.js';
import { NUM_TO_WEEKDAY, formatMinutesToTime } from '../services/voucherEngine.service.js';

export const RIO_TIMEZONE = 'America/Sao_Paulo';

export function getRioDateString(date = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: RIO_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  return formatter.format(date);
}

export function formatRioIsoTimestamp(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: RIO_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).formatToParts(date);

  const get = (type) => parts.find((p) => p.type === type)?.value || '00';
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}:${get('second')}-03:00`;
}

export function sanitizeExternalUrl(rawUrl) {
  const str = String(rawUrl || '').trim();
  if (!str) return '';
  try {
    const parsed = new URL(str);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function ensureLocalized(value, fallbackPt = '', fallbackEn = '', fallbackEs = '') {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const pt = String(value.pt ?? fallbackPt ?? '').trim();
    const en = String(value.en ?? fallbackEn ?? pt).trim();
    const es = String(value.es ?? fallbackEs ?? pt).trim();
    return { pt, en, es };
  }
  const base = String(value ?? fallbackPt ?? '').trim();
  return {
    pt: base,
    en: String(fallbackEn || base).trim(),
    es: String(fallbackEs || base).trim()
  };
}

export const DEFAULT_SITE_CONFIG = {
  media: {
    posterUrl: '',
    actBackdrops: {
      inicio: '',
      'space-1': '',
      'space-2': '',
      drinks: '',
      novidades: '',
      contato: '',
      'como-chegar': ''
    }
  },
  legal: {
    privacyPolicy: {
      updatedAt: '2026-12-13T10:00:00-03:00',
      title: {
        pt: 'Política de Privacidade e Cookies',
        en: 'Privacy & Cookies Policy',
        es: 'Política de Privacidad y Cookies'
      },
      intro: {
        pt: 'Utilizamos cookies essenciais e dados de cadastro exclusivamente para operar o portal de clientes, emissão de convites e segurança da casa.',
        en: 'We use essential cookies and account details exclusively to operate the guest portal, invite claims, and venue security.',
        es: 'Utilizamos cookies esenciales y datos de registro exclusivamente para operar el portal de clientes, emisión de invitaciones y seguridad del club.'
      },
      sections: [
        {
          id: 'cookies-def',
          heading: {
            pt: '1. O que são cookies?',
            en: '1. What are cookies?',
            es: '1. ¿Qué son las cookies?'
          },
          body: {
            pt: 'Cookies são pequenos arquivos armazenados no seu navegador para lembrar sua verificação +18, idioma selecionado e sessão ativa.',
            en: 'Cookies are small files stored in your browser to remember your 18+ verification, selected language, and active session.',
            es: 'Las cookies son pequeños archivos guardados en su navegador para recordar su verificación +18, idioma seleccionado y sesión activa.'
          },
          bullets: [
            {
              pt: 'Garantir o funcionamento seguro da barreira +18 e da área Minha Conta.',
              en: 'Ensure secure operation of the 18+ gate and My Account area.',
              es: 'Garantizar el funcionamiento seguro de la barrera +18 y del área Mi Cuenta.'
            }
          ]
        }
      ],
      footerNote: {
        pt: 'Para exercer seus direitos previstos na LGPD, procure a recepção ou utilize o formulário de contato.',
        en: 'To exercise your data privacy rights under LGPD, please contact reception or use our contact form.',
        es: 'Para ejercer sus derechos previstos en la LGPD, consulte en recepción o utilice el formulario de contacto.'
      }
    }
  },
  hero: {
    slides: [
      {
        id: 'slide-1',
        text: {
          pt: 'Sauna, cruising bar e boate no coração de Ipanema, aberto 24 horas.',
          en: 'Sauna, cruising bar, and nightclub in the heart of Ipanema, open 24 hours.',
          es: 'Sauna, cruising bar y discoteca en el corazón de Ipanema, abierto las 24 horas.'
        }
      }
    ]
  },
  spaces: [
    {
      id: 'space-1',
      shortName: { pt: 'Saunas & Piscina', en: 'Saunas & Pool', es: 'Saunas y Piscina' },
      mobileShortName: { pt: 'Saunas', en: 'Saunas', es: 'Saunas' },
      areaSqm: { pt: '320 m²', en: '320 m²', es: '320 m²' },
      hours: { pt: '24 horas', en: '24 hours', es: '24 horas' },
      overview: {
        eyebrow: { pt: 'Nosso Espaço · 01', en: 'Our Space · 01', es: 'Nuestro Espacio · 01' },
        title: { pt: 'Saunas & Piscina.', en: 'Saunas & Pool.', es: 'Saunas y Piscina.' },
        description: {
          pt: 'Estrutura completa de relaxamento com saunas seca e a vapor, piscina aquecida e deck.',
          en: 'Complete relaxation area with dry and steam saunas, heated pool, and deck.',
          es: 'Estructura completa de relajación con saunas seca y de vapor, piscina climatizada y deck.'
        },
        tags: [
          { pt: 'Piscina aquecida', en: 'Heated pool', es: 'Piscina climatizada' },
          { pt: 'Sauna seca e a vapor', en: 'Dry & steam saunas', es: 'Sauna seca y de vapor' }
        ],
        ctaLabel: { pt: 'Fazer tour virtual', en: 'Take virtual tour', es: 'Hacer tour virtual' }
      },
      zones: []
    },
    {
      id: 'space-2',
      shortName: { pt: 'Lounge & Bar', en: 'Lounge & Bar', es: 'Lounge y Bar' },
      mobileShortName: { pt: 'Lounge', en: 'Lounge', es: 'Lounge' },
      areaSqm: { pt: '260 m²', en: '260 m²', es: '260 m²' },
      hours: { pt: '24 horas', en: '24 hours', es: '24 horas' },
      overview: {
        eyebrow: { pt: 'Nosso Espaço · 02', en: 'Our Space · 02', es: 'Nuestro Espacio · 02' },
        title: { pt: 'Lounge & Bar.', en: 'Lounge & Bar.', es: 'Lounge y Bar.' },
        description: {
          pt: 'Ambiente climatizado, bar completo e programação musical em clima intimista.',
          en: 'Air-conditioned lounge, full bar, and curated music in an intimate atmosphere.',
          es: 'Ambiente climatizado, bar completo y programación musical en un clima íntimo.'
        },
        tags: [
          { pt: 'Bar 24h', en: '24h Bar', es: 'Bar 24h' }
        ],
        ctaLabel: { pt: 'Explorar ambientes', en: 'Explore areas', es: 'Explorar ambientes' }
      },
      zones: []
    },
    {
      id: 'drinks',
      shortName: { pt: 'Nossos Drinks', en: 'Our Drinks', es: 'Nuestros Tragos' },
      mobileShortName: { pt: 'Drinks', en: 'Drinks', es: 'Tragos' },
      detailTitle: { pt: 'Carta de Drinks', en: 'Drink Menu', es: 'Carta de Tragos' },
      detailDescription: {
        pt: 'Coquetelaria autoral e clássicos preparados na hora pelos nossos bartenders.',
        en: 'Signature cocktails and timeless classics crafted to order by our bartenders.',
        es: 'Coctelería de autor y clásicos preparados al momento por nuestros bartenders.'
      },
      overview: {
        eyebrow: { pt: 'Coquetelaria · 03', en: 'Cocktails · 03', es: 'Coctelería · 03' },
        title: { pt: 'Nossos Drinks.', en: 'Our Drinks.', es: 'Nuestros Tragos.' },
        description: {
          pt: 'Seleção autoral inspirada em Ipanema e clássicos internacionais.',
          en: 'Signature selection inspired by Ipanema alongside international classics.',
          es: 'Selección de autor inspirada en Ipanema junto a clásicos internacionales.'
        },
        tags: [
          { pt: 'Autorais', en: 'Signature', es: 'De autor' },
          { pt: 'Clássicos', en: 'Classics', es: 'Clásicos' }
        ],
        ctaLabel: { pt: 'Ver carta de drinks', en: 'View drink menu', es: 'Ver carta de tragos' }
      },
      items: []
    }
  ],
  socialLinks: [
    {
      id: 'soc_instagram',
      platform: 'instagram',
      url: 'https://instagram.com/ipanemamensclub',
      enabled: true,
      label: { pt: 'Instagram', en: 'Instagram', es: 'Instagram' }
    }
  ],
  location: {
    eyebrow: { pt: 'Localização · Ipanema', en: 'Location · Ipanema', es: 'Ubicación · Ipanema' },
    title: { pt: 'Rua Farme de Amoedo, 118.', en: '118 Farme de Amoedo St.', es: 'Calle Farme de Amoedo, 118.' },
    shortAddress: { pt: 'Rua Farme de Amoedo, 118', en: '118 Farme de Amoedo St.', es: 'Calle Farme de Amoedo, 118' },
    neighborhoodNote: {
      pt: 'A poucos passos do Metrô Nossa Senhora da Paz e da Praia de Ipanema.',
      en: 'Steps away from Nossa Senhora da Paz Metro Station and Ipanema Beach.',
      es: 'A pocos pasos del Metro Nossa Senhora da Paz y de la Playa de Ipanema.'
    },
    address: {
      pt: 'Rua Farme de Amoedo, 118 · Ipanema, Rio de Janeiro',
      en: '118 Farme de Amoedo St. · Ipanema, Rio de Janeiro',
      es: 'Calle Farme de Amoedo, 118 · Ipanema, Río de Janeiro'
    },
    hours: {
      pt: 'Todos os dias · Operação 24 horas',
      en: 'Every day · Open 24 hours',
      es: 'Todos los días · Abierto las 24 horas'
    },
    adultNotice: {
      pt: 'Entrada exclusiva para maiores de 18 anos com documento oficial.',
      en: 'Adults only (18+) with valid official photo ID.',
      es: 'Acceso exclusivo para mayores de 18 años con documento oficial.'
    },
    mapsUrl: 'https://maps.google.com/?q=Rua+Farme+de+Amoedo+118+Ipanema+Rio+de+Janeiro',
    wazeUrl: 'https://waze.com/ul?q=Rua%20Farme%20de%20Amoedo%20118%20Ipanema'
  }
};

function mapWeekdayTokenToJsDay(token) {
  if (typeof token === 'number' && Number.isInteger(token)) {
    if (token === 7) return 0;
    if (token >= 0 && token <= 6) return token;
    return null;
  }

  const clean = String(token || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

  if (!clean) return null;
  if (/^\d+$/.test(clean)) {
    const num = parseInt(clean, 10);
    if (num === 7) return 0;
    if (num >= 0 && num <= 6) return num;
    return null;
  }

  if (clean.startsWith('dom') || clean.startsWith('sun')) return 0;
  if (clean.startsWith('seg') || clean.startsWith('mon')) return 1;
  if (clean.startsWith('ter') || clean.startsWith('tue')) return 2;
  if (clean.startsWith('qua') || clean.startsWith('wed')) return 3;
  if (clean.startsWith('qui') || clean.startsWith('thu')) return 4;
  if (clean.startsWith('sex') || clean.startsWith('fri')) return 5;
  if (clean.startsWith('sab') || clean.startsWith('sat')) return 6;
  return null;
}

function minuteMatchesWindow(minute, startMin, endMin) {
  if (startMin === null || startMin === undefined || endMin === null || endMin === undefined) {
    return true;
  }
  if (startMin <= endMin) {
    return minute >= startMin && minute <= endMin;
  }
  return minute >= startMin || minute <= endMin;
}

function resolvePriceForSlot(rules, targetJsDays, probeMinute, basePrice) {
  for (const rule of rules) {
    if (rule.kind !== 'WEEKDAY_TIME_WINDOW') continue;
    const rawDays = parseWeekdaysField(rule.weekdays);
    const jsDays = rawDays.map(mapWeekdayTokenToJsDay).filter((d) => d !== null);
    const matchesDay = targetJsDays.some((d) => jsDays.includes(d));
    if (!matchesDay) continue;
    if (minuteMatchesWindow(probeMinute, rule.startsAtMinute, rule.endsAtMinute)) {
      return Number(parseFloat(rule.price).toFixed(2));
    }
  }
  return basePrice;
}

function resolveHolidayPriceForSlot(rules, probeMinute, fallbackPrice) {
  for (const rule of rules) {
    if (rule.kind !== 'HOLIDAY_WINDOW') continue;
    if (minuteMatchesWindow(probeMinute, rule.startsAtMinute, rule.endsAtMinute)) {
      return Number(parseFloat(rule.price).toFixed(2));
    }
  }
  return fallbackPrice;
}

export function buildPublicPricing(settings, priceRules = []) {
  const basePrice = Number(parseFloat(settings?.basePrice ?? 0).toFixed(2));

  const holidays = Array.from(
    new Set(
      priceRules
        .filter((r) => (r.kind === 'HOLIDAY_DATE' || r.kind === 'SPECIAL_DATE') && r.eventDate)
        .map((r) => new Date(r.eventDate).toISOString().split('T')[0])
    )
  ).sort();

  const DAY_PROBE = 10 * 60;
  const NIGHT_PROBE = 20 * 60;

  const monWedDay = resolvePriceForSlot(priceRules, [1, 2, 3], DAY_PROBE, basePrice);
  const monWedNight = resolvePriceForSlot(priceRules, [1, 2, 3], NIGHT_PROBE, basePrice);

  const thuSunDay = resolvePriceForSlot(priceRules, [4, 5, 6, 0], DAY_PROBE, basePrice);
  const thuSunNight = resolvePriceForSlot(priceRules, [4, 5, 6, 0], NIGHT_PROBE, basePrice);

  const holidayDay = resolveHolidayPriceForSlot(priceRules, DAY_PROBE, thuSunDay);
  const holidayNight = resolveHolidayPriceForSlot(priceRules, NIGHT_PROBE, thuSunNight);

  return {
    holidays,
    groups: [
      {
        id: 'mon_wed',
        slots: [
          { id: 'day', price: monWedDay },
          { id: 'night', price: monWedNight }
        ]
      },
      {
        id: 'thu_sun',
        slots: [
          { id: 'day', price: thuSunDay },
          { id: 'night', price: thuSunNight }
        ]
      },
      {
        id: 'holidays',
        slots: [
          { id: 'day', price: holidayDay },
          { id: 'night', price: holidayNight }
        ]
      }
    ]
  };
}

function buildDefaultCouponLabels(coupon) {
  const value = Number(parseFloat(coupon.value || 0).toFixed(2));
  const benefitType = coupon.benefitType || 'percent';
  const appliesTo = coupon.appliesTo || 'ENTRY';

  const targetLabels = {
    ENTRY: { pt: 'Entrada', en: 'Entry', es: 'Entrada' },
    LOCKER: { pt: 'Armário', en: 'Locker', es: 'Casillero' },
    CONSUMPTION: { pt: 'Consumo', en: 'Bar & Kitchen', es: 'Consumo' },
    TOTAL: { pt: 'Conta Total', en: 'Full Tab', es: 'Cuenta Total' }
  };

  const badge = targetLabels[appliesTo] || targetLabels.ENTRY;

  let shortTitle;
  let discountLabel;

  if (benefitType === 'vip') {
    shortTitle = { pt: 'VIP', en: 'VIP', es: 'VIP' };
    discountLabel = {
      pt: `Cortesia na ${badge.pt.toLowerCase()}`,
      en: `Complimentary ${badge.en.toLowerCase()}`,
      es: `Cortesía en ${badge.es.toLowerCase()}`
    };
  } else if (benefitType === 'percent') {
    const pct = `${value}% OFF`;
    shortTitle = { pt: pct, en: pct, es: pct };
    discountLabel = {
      pt: `${pct} na ${badge.pt.toLowerCase()}`,
      en: `${pct} ${badge.en.toLowerCase()}`,
      es: `${pct} en ${badge.es.toLowerCase()}`
    };
  } else if (benefitType === 'fixed') {
    const label = `R$ ${value.toFixed(0)} OFF`;
    shortTitle = { pt: label, en: label, es: label };
    discountLabel = {
      pt: `${label} na ${badge.pt.toLowerCase()}`,
      en: `${label} off ${badge.en.toLowerCase()}`,
      es: `${label} en ${badge.es.toLowerCase()}`
    };
  } else if (benefitType === 'fixed_price') {
    const label = `R$ ${value.toFixed(0)}`;
    shortTitle = { pt: label, en: label, es: label };
    discountLabel = {
      pt: `${badge.pt} por ${label}`,
      en: `${badge.en} for ${label}`,
      es: `${badge.es} por ${label}`
    };
  } else {
    const fallbackName = coupon.name || 'Convite Especial';
    shortTitle = { pt: fallbackName, en: fallbackName, es: fallbackName };
    discountLabel = { pt: fallbackName, en: fallbackName, es: fallbackName };
  }

  let miniSubtitle = {
    pt: 'Válido na data selecionada',
    en: 'Valid on selected date',
    es: 'Válido en la fecha seleccionada'
  };

  if (coupon.startsAtMinute !== null && coupon.endsAtMinute !== null) {
    const startStr = formatMinutesToTime(coupon.startsAtMinute);
    const endStr = formatMinutesToTime(coupon.endsAtMinute);
    miniSubtitle = {
      pt: `Válido das ${startStr} às ${endStr}`,
      en: `Valid from ${startStr} to ${endStr}`,
      es: `Válido de ${startStr} a ${endStr}`
    };
  } else if (coupon.endsAtMinute !== null) {
    const endStr = formatMinutesToTime(coupon.endsAtMinute);
    miniSubtitle = {
      pt: `Válido até as ${endStr}`,
      en: `Valid until ${endStr}`,
      es: `Válido hasta las ${endStr}`
    };
  }

  return {
    badge,
    shortTitle,
    miniSubtitle,
    title: ensureLocalized(coupon.name || discountLabel.pt, coupon.name || discountLabel.pt, discountLabel.en, discountLabel.es),
    discountLabel,
    rules: {
      pt: 'Apresente o código nominal na recepção junto ao documento oficial com foto. Uso pessoal e intransferível.',
      en: 'Present the nominal code at reception along with an official photo ID. Personal and non-transferable.',
      es: 'Presente el código nominal en recepción junto con documento oficial con foto. Uso personal e intransferible.'
    }
  };
}

export function extractCouponJsWeekdays(coupon) {
  const siteMeta = coupon.siteMeta || {};
  const metaWeekdays = Array.isArray(siteMeta.weekdays)
    ? Array.from(
        new Set(siteMeta.weekdays.map(mapWeekdayTokenToJsDay).filter((d) => d !== null))
      ).sort((a, b) => a - b)
    : [];

  const ruleWeekdays =
    coupon.validityType === 'semanal' && Array.isArray(coupon.weekDays) && coupon.weekDays.length > 0
      ? Array.from(
          new Set(
            coupon.weekDays
              .map((w) => mapWeekdayTokenToJsDay(NUM_TO_WEEKDAY[w.weekday] || w.weekday))
              .filter((d) => d !== null)
          )
        ).sort((a, b) => a - b)
      : [];

  if (ruleWeekdays.length > 0) {
    if (metaWeekdays.length > 0 && metaWeekdays.length < 7) {
      const intersection = ruleWeekdays.filter((d) => metaWeekdays.includes(d));
      if (intersection.length > 0) {
        return intersection;
      }
    }
    return ruleWeekdays;
  }

  if (metaWeekdays.length > 0) {
    return metaWeekdays;
  }

  return [0, 1, 2, 3, 4, 5, 6];
}

export function extractCouponSpecificDates(coupon) {
  const siteMeta = coupon.siteMeta || {};
  if (Array.isArray(siteMeta.specificDates) && siteMeta.specificDates.length > 0) {
    return siteMeta.specificDates
      .map((d) => String(d || '').trim())
      .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
      .sort();
  }

  if (coupon.validityType === 'pontual' && coupon.startsOn) {
    return [new Date(coupon.startsOn).toISOString().split('T')[0]];
  }

  return [];
}

export function formatCouponForPublicSite(coupon) {
  const defaults = buildDefaultCouponLabels(coupon);
  const meta = coupon.siteMeta || {};

  return {
    id: coupon.id,
    badge: meta.badge ? ensureLocalized(meta.badge, defaults.badge.pt, defaults.badge.en, defaults.badge.es) : defaults.badge,
    shortTitle: meta.shortTitle ? ensureLocalized(meta.shortTitle, defaults.shortTitle.pt, defaults.shortTitle.en, defaults.shortTitle.es) : defaults.shortTitle,
    miniSubtitle: meta.miniSubtitle ? ensureLocalized(meta.miniSubtitle, defaults.miniSubtitle.pt, defaults.miniSubtitle.en, defaults.miniSubtitle.es) : defaults.miniSubtitle,
    title: meta.title ? ensureLocalized(meta.title, defaults.title.pt, defaults.title.en, defaults.title.es) : defaults.title,
    discountLabel: meta.discountLabel ? ensureLocalized(meta.discountLabel, defaults.discountLabel.pt, defaults.discountLabel.en, defaults.discountLabel.es) : defaults.discountLabel,
    rules: meta.rules ? ensureLocalized(meta.rules, defaults.rules.pt, defaults.rules.en, defaults.rules.es) : defaults.rules,
    weekdays: extractCouponJsWeekdays(coupon),
    specificDates: extractCouponSpecificDates(coupon)
  };
}

export function sanitizePostBlocks(blocks, resolveUrlFn = (u) => u) {
  if (!Array.isArray(blocks)) return [];

  return blocks
    .map((block) => {
      if (!block || typeof block !== 'object') return null;

      switch (block.type) {
        case 'heading':
          return {
            type: 'heading',
            level: block.level === 3 ? 3 : 2,
            text: ensureLocalized(block.text)
          };
        case 'paragraph':
          return {
            type: 'paragraph',
            text: ensureLocalized(block.text)
          };
        case 'image':
          return {
            type: 'image',
            url: resolveUrlFn(block.url || ''),
            alt: ensureLocalized(block.alt),
            caption: block.caption ? ensureLocalized(block.caption) : undefined
          };
        case 'gallery':
          return {
            type: 'gallery',
            items: (Array.isArray(block.items) ? block.items : []).slice(0, 3).map((item) => ({
              url: resolveUrlFn(item?.url || ''),
              alt: ensureLocalized(item?.alt),
              caption: item?.caption ? ensureLocalized(item.caption) : undefined
            }))
          };
        case 'list':
          return {
            type: 'list',
            ordered: Boolean(block.ordered),
            items: (Array.isArray(block.items) ? block.items : []).map((item) => ensureLocalized(item))
          };
        case 'quote':
          return {
            type: 'quote',
            text: ensureLocalized(block.text),
            author: block.author ? ensureLocalized(block.author) : undefined
          };
        case 'callout':
          return {
            type: 'callout',
            tone: ['gold', 'info', 'warning'].includes(block.tone) ? block.tone : 'gold',
            title: ensureLocalized(block.title),
            text: ensureLocalized(block.text)
          };
        case 'info_grid':
          return {
            type: 'info_grid',
            items: (Array.isArray(block.items) ? block.items : []).map((item) => ({
              label: ensureLocalized(item?.label),
              value: ensureLocalized(item?.value)
            }))
          };
        case 'button': {
          const safeUrl = sanitizeExternalUrl(block.url);
          if (!safeUrl) return null;
          return {
            type: 'button',
            variant: block.variant === 'glass' ? 'glass' : 'gold',
            label: ensureLocalized(block.label),
            url: safeUrl
          };
        }
        case 'divider':
          return { type: 'divider' };
        default:
          return null;
      }
    })
    .filter(Boolean);
}
