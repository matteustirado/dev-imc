import { recordReportMetric, validPageView } from '../services/reportMetrics.service.js';
import crypto from 'crypto';
import { publicProgramming } from '../utils/siteProgramming.js';
import prisma from '../config/db.js';
import { validatePdfBuffer } from '../utils/fileSecurity.js';
import { verifiedPublicSubmitter } from '../utils/publicSubmitter.js';
import {
  uploadPrivateResume,
  deletePrivateResumeKey,
  resolvePublicMediaUrl
} from '../services/storage.service.js';
import {
  registerPublicEventClient,
  broadcastPublicSiteUpdate
} from '../services/publicEvents.service.js';
import {
  getPublicNowPlaying as fetchPublicNowPlaying,
  invalidateNowPlayingCache
} from '../services/dj/conductor.service.js';
import {
  DEFAULT_SITE_CONFIG,
  getRioDateString,
  formatRioIsoTimestamp,
  sanitizeExternalUrl,
  ensureLocalized,
  buildPublicPricing,
  formatCouponForPublicSite,
  sanitizePostBlocks
} from '../utils/siteDefaults.js';

const OCCUPANCY_CACHE_TTL_MS = 15 * 1000;
const SITE_DATA_CACHE_TTL_MS = 30 * 1000;

let cachedDefaultUnitId = null;
let occupancyCache = { expiresAt: 0, payload: null };
let siteDataCache = { expiresAt: 0, baseUrl: '', payload: null };

export function invalidatePublicSiteCache(scope = 'all') {
  siteDataCache = { expiresAt: 0, baseUrl: '', payload: null };
  occupancyCache = { expiresAt: 0, payload: null };
  invalidateNowPlayingCache();
  broadcastPublicSiteUpdate(scope);
}

export const streamPublicEvents = (req, res) => {
  registerPublicEventClient(req, res);
};

export async function resolvePublicUnitId() {
  if (process.env.PUBLIC_UNIT_ID) return process.env.PUBLIC_UNIT_ID;
  if (cachedDefaultUnitId) return cachedDefaultUnitId;

  const unit = await prisma.unit.findFirst({
    where: { isActive: true },
    orderBy: { createdAt: 'asc' },
    select: { id: true }
  });

  if (!unit) return null;
  cachedDefaultUnitId = unit.id;
  return unit.id;
}

function generateProtocol(prefix) {
  const datePart = getRioDateString().replace(/-/g, '');
  const randomPart = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}-${datePart}-${randomPart}`;
}

function normalizeEmail(raw) {
  return String(raw || '').trim().toLowerCase();
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function resolveSpacesTree(req, rawSpaces, productMap = new Map()) {
  const source = Array.isArray(rawSpaces) && rawSpaces.length > 0 ? rawSpaces : DEFAULT_SITE_CONFIG.spaces;

  return source.map((space) => {
    const next = { ...space };
    if (Array.isArray(space.zones)) {
      next.zones = space.zones.map((zone) => ({
        ...zone,
        imageUrl: resolvePublicMediaUrl(req, zone?.imageUrl || '')
      }));
    }
    if (Array.isArray(space.items)) {
      next.items = space.items.map((item) => {
        const linkedProduct = item?.catalogProductId
          ? productMap.get(String(item.catalogProductId))
          : null;

        return {
          ...item,
          imageUrl: resolvePublicMediaUrl(req, item?.imageUrl || ''),
          catalogData: linkedProduct
            ? {
                productId: linkedProduct.id,
                productName: linkedProduct.name,
                categoryName: linkedProduct.category?.name || '',
                description: linkedProduct.description || '',
                allergyAlert: linkedProduct.allergyAlert || '',
                ingredients: (linkedProduct.ingredients || [])
                  .map((ing) => String(ing?.name || '').trim())
                  .filter(Boolean)
              }
            : null
        };
      });
    }
    return next;
  });
}

function resolveSocialLinks(rawLinks) {
  const source = Array.isArray(rawLinks) ? rawLinks : DEFAULT_SITE_CONFIG.socialLinks;
  return source
    .filter((item) => item && item.enabled !== false)
    .map((item) => ({
      id: item.id || `soc_${item.platform}`,
      platform: item.platform,
      url: sanitizeExternalUrl(item.url),
      enabled: true,
      label: ensureLocalized(item.label, item.platform)
    }))
    .filter((item) => Boolean(item.url));
}

export const getPublicSiteData = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const unitId = await resolvePublicUnitId();
    if (!unitId) {
      return res.status(503).json({
        code: 'UNIT_UNAVAILABLE',
        message: 'Unidade principal não configurada.',
        details: {}
      });
    }

    const baseKey = String(process.env.PUBLIC_API_URL || req.get('host') || '');
    const nowMs = Date.now();
    if (siteDataCache.payload && siteDataCache.expiresAt > nowMs && siteDataCache.baseUrl === baseKey) {
      return res.json(siteDataCache.payload);
    }

    const todayStr = getRioDateString();
    const todayStartUtc = new Date(`${todayStr}T00:00:00.000Z`);

    const [siteConfig, unitSettings, priceRules, rawCoupons] = await Promise.all([
      prisma.siteConfig.findUnique({ where: { unitId } }),
      prisma.unitSettings.findUnique({ where: { unitId } }),
      prisma.admissionPriceRule.findMany({
        where: { unitId },
        orderBy: [{ startsAtMinute: 'asc' }, { eventDate: 'asc' }]
      }),
      prisma.coupon.findMany({
        where: {
          unitId,
          publishOnSite: true,
          isActive: true,
          parentCouponId: null,
          OR: [
            { endsOn: null },
            { endsOn: { gte: todayStartUtc } }
          ]
        },
        include: {
          weekDays: true,
          _count: {
            select: {
              campaignClaims: true,
              couponRedemptionRecords: true
            }
          }
        },
        orderBy: { createdAt: 'desc' }
      })
    ]);

    const rawSpaces = Array.isArray(siteConfig?.spaces) && siteConfig.spaces.length > 0
      ? siteConfig.spaces
      : DEFAULT_SITE_CONFIG.spaces;

    const linkedProductIds = [
      ...new Set(
        rawSpaces.flatMap((space) =>
          Array.isArray(space?.items)
            ? space.items
                .map((item) => (item?.catalogProductId ? String(item.catalogProductId).trim() : ''))
                .filter(Boolean)
            : []
        )
      )
    ];

    const linkedProducts = linkedProductIds.length > 0
      ? await prisma.product.findMany({
          where: {
            unitId,
            id: { in: linkedProductIds },
            isActive: true
          },
          select: {
            id: true,
            name: true,
            description: true,
            allergyAlert: true,
            category: { select: { name: true } },
            ingredients: {
              orderBy: { position: 'asc' },
              select: { name: true }
            }
          }
        })
      : [];

    const productMap = new Map(linkedProducts.map((p) => [p.id, p]));

    const activeCoupons = rawCoupons
      .filter((coupon) => {
        if (coupon.usageLimit !== null && coupon.usageLimit !== undefined) {
          const used = Math.max(
            coupon._count?.campaignClaims ?? 0,
            coupon._count?.couponRedemptionRecords ?? 0
          );
          if (used >= coupon.usageLimit) return false;
        }
        return true;
      })
      .map(formatCouponForPublicSite);

    const payload = {
      legal: siteConfig?.legal || DEFAULT_SITE_CONFIG.legal,
      hero: {
        slides:
          Array.isArray(siteConfig?.heroSlides) && siteConfig.heroSlides.length > 0
            ? siteConfig.heroSlides
            : DEFAULT_SITE_CONFIG.hero.slides
      },
      pricing: buildPublicPricing(unitSettings, priceRules, { publicView: true }),
      spaces: resolveSpacesTree(req, siteConfig?.spaces, productMap),
      programming: publicProgramming(siteConfig?.programming, url => resolvePublicMediaUrl(req, url)),
      socialLinks: resolveSocialLinks(siteConfig?.socialLinks),
      location: {
        ...DEFAULT_SITE_CONFIG.location,
        ...(siteConfig?.location || {})
      },
      activeCoupons
    };

    siteDataCache = {
      expiresAt: nowMs + SITE_DATA_CACHE_TTL_MS,
      baseUrl: baseKey,
      payload
    };

    return res.json(payload);
  } catch (error) {
    console.error('[Public Site Data Error]', error);
    return res.status(500).json({
      code: 'INTERNAL_ERROR',
      message: 'Erro ao carregar dados públicos do site.',
      details: {}
    });
  }
};

export const getPublicOccupancy = async (_req, res) => {
  try {
    const unitId = await resolvePublicUnitId();
    if (!unitId) {
      return res.json({
        count: 0,
        visible: false,
        forceShow: false,
        minThreshold: 10,
        updatedAt: formatRioIsoTimestamp()
      });
    }

    const nowMs = Date.now();
    if (occupancyCache.payload && occupancyCache.expiresAt > nowMs) {
      return res.json(occupancyCache.payload);
    }

    const [siteConfig, openCheckInsCount] = await Promise.all([
      prisma.siteConfig.findUnique({
        where: { unitId },
        select: { occupancyVisible: true, location: true }
      }),
      prisma.checkIn.count({
        where: {
          status: 'OPEN',
          shift: { unitId }
        }
      })
    ]);

    const visible = siteConfig ? Boolean(siteConfig.occupancyVisible) : true;
    const loc = siteConfig?.location && typeof siteConfig.location === 'object' ? siteConfig.location : {};
    const rawMin = Number(loc.occupancyMinThreshold);
    const minThreshold = Number.isFinite(rawMin) ? Math.max(0, Math.floor(rawMin)) : 10;
    const forceShow = Boolean(loc.occupancyForceShow);

    const payload = {
      count: visible ? openCheckInsCount : 0,
      visible,
      forceShow,
      minThreshold,
      updatedAt: formatRioIsoTimestamp()
    };

    occupancyCache = {
      expiresAt: nowMs + OCCUPANCY_CACHE_TTL_MS,
      payload
    };

    return res.json(payload);
  } catch (error) {
    console.error('[Public Occupancy Error]', error);
    return res.status(500).json({
      code: 'INTERNAL_ERROR',
      message: 'Erro ao consultar lotação atual.',
      details: {}
    });
  }
};

export const getPublicNowPlaying = async (_req, res) => {
  try {
    const unitId = await resolvePublicUnitId();
    const payload = await fetchPublicNowPlaying(unitId);
    return res.json(payload);
  } catch (error) {
    console.error('[Public NowPlaying Error]', error);
    return res.status(500).json({
      code: 'INTERNAL_ERROR',
      message: 'Erro ao consultar música tocando agora.',
      details: {}
    });
  }
};

const CATEGORY_QUERY_MAP = {
  eventos: 'EVENTOS',
  novidades: 'NOVIDADES',
  guia: 'GUIA'
};

function formatPostSummary(req, post) {
  return {
    id: post.id,
    slug: post.slug,
    category: String(post.category || 'NOVIDADES').toLowerCase(),
    title: ensureLocalized(post.title),
    excerpt: post.excerpt ? ensureLocalized(post.excerpt) : ensureLocalized(''),
    coverImageUrl: resolvePublicMediaUrl(req, post.coverImageUrl || ''),
    coverImageAlt: post.coverImageAlt ? ensureLocalized(post.coverImageAlt) : ensureLocalized(post.title),
    publishedAt: formatRioIsoTimestamp(post.publishedAt || post.createdAt),
    cta:
      post.ctaCampaign && post.ctaCampaign.isActive && post.ctaCampaign.publishOnSite
        ? {
            campaignId: post.ctaCampaign.id,
            label: post.ctaLabel
              ? ensureLocalized(post.ctaLabel)
              : {
                  pt: 'Garantir convite',
                  en: 'Claim invite',
                  es: 'Solicitar invitación'
                }
          }
        : null
  };
}

export const getPublicPosts = async (req, res) => {
  try {
    const unitId = await resolvePublicUnitId();
    if (!unitId) {
      return res.json({ posts: [], total: 0, page: 1, limit: 12, totalPages: 0 });
    }

    const rawCategory = String(req.query.category || 'todos').trim().toLowerCase();
    const mappedCategory = CATEGORY_QUERY_MAP[rawCategory] || null;
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(12, Math.max(1, parseInt(req.query.limit, 10) || 12));
    const skip = (page - 1) * limit;
    const now = new Date();

    const where = {
      unitId,
      status: 'PUBLISHED',
      OR: [{ publishedAt: null }, { publishedAt: { lte: now } }],
      ...(mappedCategory ? { category: mappedCategory } : {})
    };

    const [total, records] = await Promise.all([
      prisma.sitePost.count({ where }),
      prisma.sitePost.findMany({
        where,
        include: {
          ctaCampaign: {
            select: { id: true, isActive: true, publishOnSite: true }
          }
        },
        orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: limit
      })
    ]);

    const posts = records.map((p) => formatPostSummary(req, p));

    return res.json({
      posts,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit)
    });
  } catch (error) {
    console.error('[Public Posts Error]', error);
    return res.status(500).json({
      code: 'INTERNAL_ERROR',
      message: 'Erro ao carregar publicações.',
      details: {}
    });
  }
};

export const getPublicPostBySlug = async (req, res) => {
  try {
    const unitId = await resolvePublicUnitId();
    const slug = String(req.params.slug || '').trim().toLowerCase();

    if (!unitId || !slug) {
      return res.status(404).json({
        code: 'POST_NOT_FOUND',
        message: 'Publicação não encontrada.',
        details: {}
      });
    }

    const now = new Date();
    const post = await prisma.sitePost.findFirst({
      where: {
        unitId,
        slug,
        status: 'PUBLISHED',
        OR: [{ publishedAt: null }, { publishedAt: { lte: now } }]
      },
      include: {
        ctaCampaign: {
          select: { id: true, isActive: true, publishOnSite: true }
        }
      }
    });

    if (!post) {
      return res.status(404).json({
        code: 'POST_NOT_FOUND',
        message: 'Publicação não encontrada.',
        details: {}
      });
    }

    return res.json({
      ...formatPostSummary(req, post),
      blocks: sanitizePostBlocks(post.blocks, (url) => resolvePublicMediaUrl(req, url))
    });
  } catch (error) {
    console.error('[Public Post Detail Error]', error);
    return res.status(500).json({
      code: 'INTERNAL_ERROR',
      message: 'Erro ao carregar a publicação.',
      details: {}
    });
  }
};

export const submitContactMessage = async (req, res) => {
  try {
    const unitId = await resolvePublicUnitId();
    if (!unitId) {
      return res.status(503).json({
        code: 'UNIT_UNAVAILABLE',
        message: 'Serviço temporariamente indisponível.',
        details: {}
      });
    }

    const body = req.body || {};
    const fullName = String(body.fullName || '').trim().slice(0, 140);
    const email = normalizeEmail(body.email).slice(0, 160);
    const ddi = String(body.ddi || '').trim().slice(0, 12) || null;
    const phone = String(body.phone || '').trim().slice(0, 32) || null;
    const fullPhone = String(body.fullPhone || '').trim().slice(0, 48) || null;
    const topic = String(body.topic || '').trim().slice(0, 80);
    const message = String(body.message || '').trim().slice(0, 4000);
    const rawLocale = String(body.locale || req.headers['accept-language'] || 'pt').trim().toLowerCase().slice(0, 2);
    const locale = ['pt', 'en', 'es'].includes(rawLocale) ? rawLocale : 'pt';
    const { clientId, username } = verifiedPublicSubmitter(req.client, unitId);

    if (fullName.length < 2) {
      return res.status(400).json({
        code: 'VALIDATION_ERROR',
        message: 'Informe seu nome completo.',
        details: { field: 'fullName' }
      });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({
        code: 'VALIDATION_ERROR',
        message: 'Informe um e-mail válido.',
        details: { field: 'email' }
      });
    }
    if (!topic) {
      return res.status(400).json({
        code: 'VALIDATION_ERROR',
        message: 'Selecione o assunto da mensagem.',
        details: { field: 'topic' }
      });
    }
    if (message.length < 5) {
      return res.status(400).json({
        code: 'VALIDATION_ERROR',
        message: 'Escreva sua mensagem antes de enviar.',
        details: { field: 'message' }
      });
    }

    const protocol = generateProtocol('CNT');

    const created = await prisma.siteContactMessage.create({
      data: {
        unitId,
        protocol,
        fullName,
        email,
        ddi,
        phone,
        fullPhone,
        topic,
        message,
        locale,
        clientId,
        username,
        status: 'RECEIVED'
      }
    });

    const io = req.app.get('io');
    if (io) {
      io.emit('site_contact_updated', { unitId, id: created.id });
    }

    return res.status(201).json({
      id: created.id,
      protocol: created.protocol,
      status: created.status,
      createdAt: formatRioIsoTimestamp(created.createdAt)
    });
  } catch (error) {
    console.error('[Public Contact Error]', error);
    return res.status(500).json({
      code: 'INTERNAL_ERROR',
      message: 'Erro ao registrar sua mensagem. Tente novamente.',
      details: {}
    });
  }
};

export const submitCareerApplication = async (req, res) => {
  let uploadedResumeKey = null;

  try {
    const unitId = await resolvePublicUnitId();
    if (!unitId) {
      return res.status(503).json({
        code: 'UNIT_UNAVAILABLE',
        message: 'Serviço temporariamente indisponível.',
        details: {}
      });
    }

    const body = req.body || {};
    const file = req.file;

    const fullName = String(body.fullName || '').trim().slice(0, 140);
    const email = normalizeEmail(body.email).slice(0, 160);
    const ddi = String(body.ddi || '').trim().slice(0, 12) || null;
    const phone = String(body.phone || '').trim().slice(0, 32) || null;
    const fullPhone = String(body.fullPhone || '').trim().slice(0, 48) || null;
    const area = String(body.area || '').trim().slice(0, 80);
    const message = String(body.message || '').trim().slice(0, 3000) || null;
    const rawLocale = String(body.locale || req.headers['accept-language'] || 'pt').trim().toLowerCase().slice(0, 2);
    const locale = ['pt', 'en', 'es'].includes(rawLocale) ? rawLocale : 'pt';
    const { clientId, username } = verifiedPublicSubmitter(req.client, unitId);

    if (fullName.length < 2) {
      return res.status(400).json({
        code: 'VALIDATION_ERROR',
        message: 'Informe seu nome completo.',
        details: { field: 'fullName' }
      });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({
        code: 'VALIDATION_ERROR',
        message: 'Informe um e-mail válido.',
        details: { field: 'email' }
      });
    }
    if (!area) {
      return res.status(400).json({
        code: 'VALIDATION_ERROR',
        message: 'Selecione a área de interesse.',
        details: { field: 'area' }
      });
    }

    const pdfCheck = await validatePdfBuffer(file?.buffer);
    if (!pdfCheck.ok) {
      return res.status(pdfCheck.status).json({
        code: pdfCheck.code,
        message: pdfCheck.message,
        details: {}
      });
    }

    const uploaded = await uploadPrivateResume({
      buffer: pdfCheck.buffer,
      unitId
    });
    uploadedResumeKey = uploaded.key;

    const protocol = generateProtocol('CAR');
    const safeOriginalName = String(file.originalname || 'curriculo.pdf')
      .replace(/[^\w.\-\s()]/g, '_')
      .slice(0, 120);

    const created = await prisma.careerApplication.create({
      data: {
        unitId,
        protocol,
        fullName,
        email,
        ddi,
        phone,
        fullPhone,
        area,
        message,
        locale,
        clientId,
        username,
        resumeKey: uploaded.key,
        resumeOriginalName: safeOriginalName,
        resumeSize: pdfCheck.buffer.length,
        status: 'RECEIVED'
      }
    });

    const io = req.app.get('io');
    if (io) {
      io.emit('recruitment_updated', { unitId, id: created.id });
    }

    return res.status(201).json({
      id: created.id,
      protocol: created.protocol,
      status: created.status,
      createdAt: formatRioIsoTimestamp(created.createdAt)
    });
  } catch (error) {
    if (uploadedResumeKey) {
      await deletePrivateResumeKey(uploadedResumeKey);
    }
    if (error?.status) {
      return res.status(error.status).json({
        code: error.code || 'UPLOAD_ERROR',
        message: error.message,
        details: {}
      });
    }
    console.error('[Public Careers Error]', error);
    return res.status(500).json({
      code: 'INTERNAL_ERROR',
      message: 'Erro ao enviar sua candidatura. Tente novamente.',
      details: {}
    });
  }
};

export const recordPublicPageView=async(req,res)=>{
  const siteUrl=process.env.SITE_URL||'https://ipanemamensclub.rio';
  if(!validPageView(req.body,req.get('Origin'),req.get('Sec-Fetch-Site'),siteUrl))return res.status(400).end();
  try {
    const unitId=await resolvePublicUnitId();
    if(!unitId)return res.status(503).end();
    const ok=await recordReportMetric(prisma,{unitId,kind:'SITE_PAGE_VIEW',dimension:req.body.page});
    return res.status(ok?204:503).end();
  } catch {return res.status(503).end()}
};