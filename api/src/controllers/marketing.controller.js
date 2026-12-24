import crypto from 'crypto';
import { programmingSchema } from '../utils/siteProgramming.js';
import prisma from '../config/db.js';
import { invalidatePublicSiteCache } from './publicSite.controller.js';
import { invalidateNowPlayingCache } from '../services/dj/conductor.service.js';
import { getVoucherCreatorNames } from '../services/voucherAttribution.service.js';
import { processSiteImageBufferToWebp } from '../utils/fileSecurity.js';
import {
  uploadProcessedWebp,
  extractMediaKey,
  deleteMediaKey,
  resolvePublicMediaUrl
} from '../services/storage.service.js';
import {
  DEFAULT_SITE_CONFIG,
  ensureLocalized,
  sanitizeExternalUrl,
  buildPublicPricing,
  formatCouponForPublicSite,
  sanitizePostBlocks,
  formatRioIsoTimestamp
} from '../utils/siteDefaults.js';
import {
  translateFromPortuguese,
  translateBatchFromPortuguese
} from '../services/translation.service.js';

const VALID_POST_CATEGORIES = new Set(['EVENTOS', 'NOVIDADES', 'GUIA']);
const VALID_POST_STATUSES = new Set(['DRAFT', 'PUBLISHED', 'ARCHIVED']);
const VALID_CONTACT_STATUSES = new Set(['RECEIVED', 'READ', 'REPLIED', 'ARCHIVED']);

const ALLOWED_SOCIAL_PLATFORMS = new Set([
  'instagram',
  'x',
  'tiktok',
  'whatsapp',
  'threads',
  'google_reviews',
  'spotify',
  'youtube',
  'facebook',
  'website'
]);

const ALLOWED_MAP_VARIANTS = new Set([
  'auto',
  'day-clear',
  'day-rain',
  'night-clear',
  'night-rain',
  'day-cold',
  'night-cold'
]);

function slugify(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90);
}

async function resolveUniquePostSlug(rawSlug, excludePostId = null) {
  const base = slugify(rawSlug) || `post-${crypto.randomBytes(3).toString('hex')}`;
  let candidate = base;

  for (let i = 0; i < 30; i++) {
    const existing = await prisma.sitePost.findUnique({
      where: { slug: candidate },
      select: { id: true }
    });
    if (!existing || existing.id === excludePostId) {
      return candidate;
    }
    candidate = `${base}-${i + 2}`;
  }

  return `${base}-${crypto.randomBytes(2).toString('hex')}`;
}

function sanitizeMediaUrlInput(rawUrl) {
  const str = String(rawUrl || '').trim();
  if (!str) return '';
  if (str.startsWith('/api/media/') || str.startsWith('/assets/')) return str;
  const mediaIdx = str.indexOf('/api/media/');
  if (mediaIdx !== -1) return str.slice(mediaIdx);
  return sanitizeExternalUrl(str);
}

function sanitizeHeroSlides(rawSlides) {
  if (!Array.isArray(rawSlides)) return DEFAULT_SITE_CONFIG.hero.slides;
  const cleaned = rawSlides
    .map((slide, idx) => {
      if (!slide || typeof slide !== 'object') return null;
      const text = ensureLocalized(slide.text);
      if (!text.pt && !text.en && !text.es) return null;
      return {
        id: String(slide.id || `slide-${idx + 1}`).trim().slice(0, 48),
        text
      };
    })
    .filter(Boolean);

  return cleaned.length > 0 ? cleaned : DEFAULT_SITE_CONFIG.hero.slides;
}

function sanitizeSpaces(rawSpaces) {
  if (!Array.isArray(rawSpaces) || rawSpaces.length === 0) {
    return DEFAULT_SITE_CONFIG.spaces;
  }

  const byId = new Map();
  for (const item of rawSpaces) {
    if (item && typeof item === 'object' && item.id) {
      byId.set(item.id, item);
    }
  }

  return DEFAULT_SITE_CONFIG.spaces.map((defaultSpace) => {
    const incoming = byId.get(defaultSpace.id) || {};
    const incomingOverview = incoming.overview || {};

    const base = {
      id: defaultSpace.id,
      shortName: ensureLocalized(incoming.shortName, defaultSpace.shortName.pt, defaultSpace.shortName.en, defaultSpace.shortName.es),
      mobileShortName: ensureLocalized(incoming.mobileShortName, defaultSpace.mobileShortName.pt, defaultSpace.mobileShortName.en, defaultSpace.mobileShortName.es),
      overview: {
        eyebrow: ensureLocalized(incomingOverview.eyebrow, defaultSpace.overview.eyebrow.pt, defaultSpace.overview.eyebrow.en, defaultSpace.overview.eyebrow.es),
        title: ensureLocalized(incomingOverview.title, defaultSpace.overview.title.pt, defaultSpace.overview.title.en, defaultSpace.overview.title.es),
        description: ensureLocalized(incomingOverview.description, defaultSpace.overview.description.pt, defaultSpace.overview.description.en, defaultSpace.overview.description.es),
        tags: Array.isArray(incomingOverview.tags)
          ? incomingOverview.tags.map((t) => ensureLocalized(t)).filter((t) => Boolean(t.pt))
          : defaultSpace.overview.tags,
        ctaLabel: ensureLocalized(incomingOverview.ctaLabel, defaultSpace.overview.ctaLabel.pt, defaultSpace.overview.ctaLabel.en, defaultSpace.overview.ctaLabel.es)
      }
    };

    if (defaultSpace.id === 'drinks') {
      return {
        ...base,
        detailTitle: ensureLocalized(incoming.detailTitle, defaultSpace.detailTitle.pt, defaultSpace.detailTitle.en, defaultSpace.detailTitle.es),
        detailDescription: ensureLocalized(incoming.detailDescription, defaultSpace.detailDescription.pt, defaultSpace.detailDescription.en, defaultSpace.detailDescription.es),
        items: Array.isArray(incoming.items)
          ? incoming.items
              .map((drink, idx) => {
                if (!drink || typeof drink !== 'object') return null;
                const name = ensureLocalized(drink.name);
                if (!name.pt) return null;
                return {
                  id: String(drink.id || slugify(name.pt) || `drink-${idx + 1}`).slice(0, 64),
                  type: drink.type === 'classic' ? 'classic' : 'signature',
                  name,
                  ingredients: ensureLocalized(drink.ingredients),
                  imageUrl: sanitizeMediaUrlInput(drink.imageUrl || ''),
                  imageAlt: ensureLocalized(drink.imageAlt, name.pt, name.en, name.es)
                };
              })
              .filter(Boolean)
          : []
      };
    }

    return {
      ...base,
      areaSqm: ensureLocalized(incoming.areaSqm, defaultSpace.areaSqm.pt, defaultSpace.areaSqm.en, defaultSpace.areaSqm.es),
      hours: ensureLocalized(incoming.hours, defaultSpace.hours.pt, defaultSpace.hours.en, defaultSpace.hours.es),
      zones: Array.isArray(incoming.zones)
        ? incoming.zones
            .map((zone, idx) => {
              if (!zone || typeof zone !== 'object') return null;
              const title = ensureLocalized(zone.title);
              if (!title.pt) return null;
              return {
                id: String(zone.id || slugify(title.pt) || `zone-${idx + 1}`).slice(0, 64),
                shortLabel: ensureLocalized(zone.shortLabel, title.pt, title.en, title.es),
                title,
                description: ensureLocalized(zone.description),
                atmosphere: ensureLocalized(zone.atmosphere),
                tags: Array.isArray(zone.tags)
                  ? zone.tags.map((t) => ensureLocalized(t)).filter((t) => Boolean(t.pt))
                  : [],
                imageUrl: sanitizeMediaUrlInput(zone.imageUrl || ''),
                imageAlt: ensureLocalized(zone.imageAlt, title.pt, title.en, title.es)
              };
            })
            .filter(Boolean)
        : []
    };
  });
}

function sanitizeSocialLinks(rawLinks) {
  if (!Array.isArray(rawLinks)) return DEFAULT_SITE_CONFIG.socialLinks;
  return rawLinks
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const platform = String(item.platform || '').trim().toLowerCase();
      if (!ALLOWED_SOCIAL_PLATFORMS.has(platform)) return null;
      return {
        id: String(item.id || `soc_${platform}`).slice(0, 48),
        platform,
        url: sanitizeExternalUrl(item.url || ''),
        enabled: item.enabled !== false,
        label: ensureLocalized(item.label, platform)
      };
    })
    .filter(Boolean);
}

function sanitizeLocation(rawLoc) {
  const def = DEFAULT_SITE_CONFIG.location;
  const src = rawLoc && typeof rawLoc === 'object' ? rawLoc : {};
  const rawVariant = String(src.mapVariant || 'auto').trim();
  const mapVariant = ALLOWED_MAP_VARIANTS.has(rawVariant) ? rawVariant : 'auto';
  const rawMin = Number(src.occupancyMinThreshold);
  const occupancyMinThreshold = Number.isFinite(rawMin)
    ? Math.max(0, Math.min(500, Math.floor(rawMin)))
    : 10;

  return {
    eyebrow: ensureLocalized(src.eyebrow, def.eyebrow.pt, def.eyebrow.en, def.eyebrow.es),
    title: ensureLocalized(src.title, def.title.pt, def.title.en, def.title.es),
    shortAddress: ensureLocalized(src.shortAddress, def.shortAddress.pt, def.shortAddress.en, def.shortAddress.es),
    neighborhoodNote: ensureLocalized(src.neighborhoodNote, def.neighborhoodNote.pt, def.neighborhoodNote.en, def.neighborhoodNote.es),
    address: ensureLocalized(src.address, def.address.pt, def.address.en, def.address.es),
    hours: ensureLocalized(src.hours, def.hours.pt, def.hours.en, def.hours.es),
    adultNotice: ensureLocalized(src.adultNotice, def.adultNotice.pt, def.adultNotice.en, def.adultNotice.es),
    mapsUrl: sanitizeExternalUrl(src.mapsUrl || def.mapsUrl),
    wazeUrl: sanitizeExternalUrl(src.wazeUrl || def.wazeUrl),
    mapVariant,
    occupancyMinThreshold,
    occupancyForceShow: Boolean(src.occupancyForceShow)
  };
}

function sanitizeLegal(rawLegal) {
  const def = DEFAULT_SITE_CONFIG.legal.privacyPolicy;
  const src = rawLegal?.privacyPolicy && typeof rawLegal.privacyPolicy === 'object'
    ? rawLegal.privacyPolicy
    : {};

  const sections = Array.isArray(src.sections)
    ? src.sections
        .map((sec, idx) => {
          if (!sec || typeof sec !== 'object') return null;
          const heading = ensureLocalized(sec.heading);
          if (!heading.pt) return null;
          return {
            id: String(sec.id || `section-${idx + 1}`).slice(0, 48),
            heading,
            body: ensureLocalized(sec.body),
            bullets: Array.isArray(sec.bullets)
              ? sec.bullets.map((b) => ensureLocalized(b)).filter((b) => Boolean(b.pt))
              : []
          };
        })
        .filter(Boolean)
    : def.sections;

  return {
    privacyPolicy: {
      updatedAt: formatRioIsoTimestamp(),
      title: ensureLocalized(src.title, def.title.pt, def.title.en, def.title.es),
      intro: ensureLocalized(src.intro, def.intro.pt, def.intro.en, def.intro.es),
      sections,
      footerNote: ensureLocalized(src.footerNote, def.footerNote.pt, def.footerNote.en, def.footerNote.es)
    }
  };
}

export const translateMarketingText = async (req, res) => {
  try {
    const body = req.body || {};

    if (body.texts && typeof body.texts === 'object' && !Array.isArray(body.texts)) {
      const result = await translateBatchFromPortuguese(body.texts);
      return res.json(result);
    }

    const rawText = String(body.text || '').trim();
    if (!rawText) {
      return res.status(400).json({ error: 'Informe um texto em português para traduzir.' });
    }

    const result = await translateFromPortuguese(rawText);
    return res.json(result);
  } catch (error) {
    console.error('[Marketing Translate Error]', error);
    return res.status(500).json({ error: 'Erro interno ao traduzir texto.' });
  }
};

export const uploadMarketingMedia = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    if (!req.file?.buffer) {
      return res.status(400).json({ error: 'Selecione uma imagem (JPEG, PNG ou WebP).' });
    }

    const webpBuffer = await processSiteImageBufferToWebp(req.file.buffer, {
      maxWidth: 1920,
      quality: 82
    });

    const uploaded = await uploadProcessedWebp({
      buffer: webpBuffer,
      unitId,
      folder: 'site'
    });

    return res.status(201).json({
      url: uploaded.value,
      publicUrl: resolvePublicMediaUrl(req, uploaded.value),
      key: uploaded.uploadedKey
    });
  } catch (error) {
    if (error?.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('[Marketing Media Upload Error]', error);
    return res.status(500).json({ error: 'Erro interno ao enviar imagem.' });
  }
};

export const getMarketingSiteConfig = async (req, res) => {
  try {
    const unitId = req.user.unitId;

    const [siteConfig, unitSettings, priceRules, openCheckIns] = await Promise.all([
      prisma.siteConfig.findUnique({ where: { unitId } }),
      prisma.unitSettings.findUnique({ where: { unitId } }),
      prisma.admissionPriceRule.findMany({
        where: { unitId },
        orderBy: [{ startsAtMinute: 'asc' }, { eventDate: 'asc' }]
      }),
      prisma.checkIn.count({
        where: { status: 'OPEN', shift: { unitId } }
      })
    ]);

    return res.json({
      config: {
        occupancyVisible: siteConfig ? Boolean(siteConfig.occupancyVisible) : true,
        nowPlayingVisible: siteConfig ? Boolean(siteConfig.nowPlayingVisible) : false,
        legal: siteConfig?.legal || DEFAULT_SITE_CONFIG.legal,
        programming: Array.isArray(siteConfig?.programming) ? siteConfig.programming : [],
        heroSlides:
          Array.isArray(siteConfig?.heroSlides) && siteConfig.heroSlides.length > 0
            ? siteConfig.heroSlides
            : DEFAULT_SITE_CONFIG.hero.slides,
        spaces:
          Array.isArray(siteConfig?.spaces) && siteConfig.spaces.length > 0
            ? siteConfig.spaces
            : DEFAULT_SITE_CONFIG.spaces,
        socialLinks:
          Array.isArray(siteConfig?.socialLinks)
            ? siteConfig.socialLinks
            : DEFAULT_SITE_CONFIG.socialLinks,
        location: {
          ...DEFAULT_SITE_CONFIG.location,
          ...(siteConfig?.location || {})
        },
        updatedAt: siteConfig?.updatedAt || null
      },
      livePreview: {
        pricing: buildPublicPricing(unitSettings, priceRules),
        occupancyCount: openCheckIns
      }
    });
  } catch (error) {
    console.error('[Marketing SiteConfig Get Error]', error);
    return res.status(500).json({ error: 'Erro interno ao carregar configurações do site.' });
  }
};

export const updateMarketingSiteConfig = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actor = req.user;
    const body = req.body || {};

    const existing = await prisma.siteConfig.findUnique({ where: { unitId } });

    const programming = body.programming === undefined ? null : programmingSchema.safeParse(body.programming);
    if (programming && !programming.success) return res.status(400).json({ error: programming.error.issues[0]?.message || "Programação inválida." });
    const payload = {
      occupancyVisible:
        body.occupancyVisible !== undefined
          ? Boolean(body.occupancyVisible)
          : (existing ? existing.occupancyVisible : true),
      nowPlayingVisible:
        body.nowPlayingVisible !== undefined
          ? Boolean(body.nowPlayingVisible)
          : (existing ? existing.nowPlayingVisible : false),
      legal: body.legal !== undefined ? sanitizeLegal(body.legal) : (existing?.legal || DEFAULT_SITE_CONFIG.legal),
      heroSlides:
        body.heroSlides !== undefined
          ? sanitizeHeroSlides(body.heroSlides)
          : (existing?.heroSlides || DEFAULT_SITE_CONFIG.hero.slides),
      spaces:
        body.spaces !== undefined
          ? sanitizeSpaces(body.spaces)
          : (existing?.spaces || DEFAULT_SITE_CONFIG.spaces),
      socialLinks:
        body.socialLinks !== undefined
          ? sanitizeSocialLinks(body.socialLinks)
          : (existing?.socialLinks || DEFAULT_SITE_CONFIG.socialLinks),
      location:
        body.location !== undefined
          ? sanitizeLocation(body.location)
          : (existing?.location || DEFAULT_SITE_CONFIG.location),
      ...(programming ? { programming: programming.data } : {}),
      updatedById: actor.id
    };

    const saved = await prisma.$transaction(async (tx) => {
      const record = await tx.siteConfig.upsert({
        where: { unitId },
        create: { unitId, ...payload },
        update: programming && Object.keys(body).every(key => key === "programming") ? { programming: programming.data, updatedById: actor.id } : payload
      });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId: actor.id,
          action: 'MARKETING_SITE_CONFIG_UPDATED',
          entityType: 'SiteConfig',
          entityId: record.id,
          details: {
            sectionsUpdated: Object.keys(body).slice(0, 15)
          }
        }
      });

      return record;
    });

    invalidatePublicSiteCache();
    invalidateNowPlayingCache(unitId);
    req.app.get('io')?.toUnit?.(unitId,'marketing_site_config_updated',{});

    return res.json({
      success: true,
      updatedAt: saved.updatedAt
    });
  } catch (error) {
    console.error('[Marketing SiteConfig Save Error]', error);
    return res.status(500).json({ error: 'Erro interno ao salvar configurações do site.' });
  }
};

function formatPostForMarketing(post) {
  return {
    id: post.id,
    slug: post.slug,
    category: post.category,
    status: post.status,
    title: ensureLocalized(post.title),
    excerpt: post.excerpt ? ensureLocalized(post.excerpt) : ensureLocalized(''),
    coverImageUrl: post.coverImageUrl || '',
    coverImageAlt: post.coverImageAlt ? ensureLocalized(post.coverImageAlt) : ensureLocalized(''),
    blocks: Array.isArray(post.blocks) ? post.blocks : [],
    ctaCampaignId: post.ctaCampaignId || null,
    ctaCampaignName: post.ctaCampaign?.name || null,
    ctaLabel: post.ctaLabel ? ensureLocalized(post.ctaLabel) : ensureLocalized(''),
    publishedAt: post.publishedAt,
    author: post.author ? { id: post.author.id, name: post.author.name } : null,
    createdAt: post.createdAt,
    updatedAt: post.updatedAt
  };
}

export const getMarketingPosts = async (req, res) => {
  try {
    const unitId = req.user.unitId;

    const posts = await prisma.sitePost.findMany({
      where: { unitId },
      include: {
        author: { select: { id: true, name: true } },
        ctaCampaign: { select: { id: true, name: true, code: true, isActive: true, publishOnSite: true } }
      },
      orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }]
    });

    const counts = {
      ALL: posts.length,
      PUBLISHED: posts.filter((p) => p.status === 'PUBLISHED').length,
      DRAFT: posts.filter((p) => p.status === 'DRAFT').length,
      ARCHIVED: posts.filter((p) => p.status === 'ARCHIVED').length
    };

    return res.json({
      posts: posts.map(formatPostForMarketing),
      counts
    });
  } catch (error) {
    console.error('[Marketing Posts List Error]', error);
    return res.status(500).json({ error: 'Erro interno ao listar publicações.' });
  }
};

export const saveMarketingPost = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actor = req.user;
    const postId = req.params.id || req.body?.id || null;
    const body = req.body || {};

    const title = ensureLocalized(body.title);
    if (!title.pt) {
      return res.status(400).json({ error: 'O título em português da publicação é obrigatório.' });
    }

    const rawCategory = String(body.category || 'NOVIDADES').trim().toUpperCase();
    const category = VALID_POST_CATEGORIES.has(rawCategory) ? rawCategory : 'NOVIDADES';

    const rawStatus = String(body.status || 'DRAFT').trim().toUpperCase();
    const status = VALID_POST_STATUSES.has(rawStatus) ? rawStatus : 'DRAFT';

    let existing = null;
    if (postId) {
      existing = await prisma.sitePost.findFirst({ where: { id: postId, unitId } });
      if (!existing) {
        return res.status(404).json({ error: 'Publicação não encontrada.' });
      }
    }

    const slug = await resolveUniquePostSlug(body.slug || existing?.slug || title.pt, existing?.id || null);

    let ctaCampaignId = body.ctaCampaignId ? String(body.ctaCampaignId).trim() : null;
    if (ctaCampaignId) {
      const validCampaign = await prisma.coupon.findFirst({
        where: { id: ctaCampaignId, unitId, parentCouponId: null },
        select: { id: true }
      });
      if (!validCampaign) {
        ctaCampaignId = null;
      }
    }

    const coverImageUrl = sanitizeMediaUrlInput(body.coverImageUrl || '') || null;
    const oldCoverKey =
      existing?.coverImageUrl && existing.coverImageUrl !== coverImageUrl
        ? extractMediaKey(existing.coverImageUrl, unitId)
        : null;

    const blocks = sanitizePostBlocks(body.blocks || [], sanitizeMediaUrlInput);
    const excerpt = ensureLocalized(body.excerpt);
    const coverImageAlt = ensureLocalized(body.coverImageAlt, title.pt, title.en, title.es);
    const ctaLabel = body.ctaLabel ? ensureLocalized(body.ctaLabel) : null;

    let publishedAt = existing?.publishedAt || null;
    if (body.publishedAt) {
      const parsedDate = new Date(body.publishedAt);
      if (!Number.isNaN(parsedDate.getTime())) {
        publishedAt = parsedDate;
      }
    } else if (status === 'PUBLISHED' && !publishedAt) {
      publishedAt = new Date();
    }

    const saved = await prisma.$transaction(async (tx) => {
      const dataPayload = {
        slug,
        category,
        status,
        title,
        excerpt,
        coverImageUrl,
        coverImageAlt,
        blocks,
        ctaCampaignId,
        ctaLabel,
        publishedAt
      };

      const record = existing
        ? await tx.sitePost.update({
            where: { id: existing.id },
            data: dataPayload,
            include: {
              author: { select: { id: true, name: true } },
              ctaCampaign: { select: { id: true, name: true } }
            }
          })
        : await tx.sitePost.create({
            data: {
              unitId,
              authorId: actor.id,
              ...dataPayload
            },
            include: {
              author: { select: { id: true, name: true } },
              ctaCampaign: { select: { id: true, name: true } }
            }
          });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId: actor.id,
          action: existing ? 'MARKETING_POST_UPDATED' : 'MARKETING_POST_CREATED',
          entityType: 'SitePost',
          entityId: record.id,
          details: { slug: record.slug, category, status }
        }
      });

      return record;
    });

    if (oldCoverKey) {
      await deleteMediaKey(oldCoverKey);
    }

    invalidatePublicSiteCache();

    return res.status(existing ? 200 : 201).json({
      success: true,
      post: formatPostForMarketing(saved)
    });
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'Já existe uma publicação com este slug.' });
    }
    console.error('[Marketing Post Save Error]', error);
    return res.status(500).json({ error: 'Erro interno ao salvar publicação.' });
  }
};

export const deleteMarketingPost = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actor = req.user;
    const { id } = req.params;

    const existing = await prisma.sitePost.findFirst({ where: { id, unitId } });
    if (!existing) {
      return res.status(404).json({ error: 'Publicação não encontrada.' });
    }

    const coverKey = extractMediaKey(existing.coverImageUrl, unitId);

    await prisma.$transaction(async (tx) => {
      await tx.sitePost.delete({ where: { id: existing.id } });
      await tx.auditEvent.create({
        data: {
          unitId,
          actorId: actor.id,
          action: 'MARKETING_POST_DELETED',
          entityType: 'SitePost',
          entityId: existing.id,
          details: { slug: existing.slug }
        }
      });
    });

    if (coverKey) {
      await deleteMediaKey(coverKey);
    }

    invalidatePublicSiteCache();

    return res.json({ success: true });
  } catch (error) {
    console.error('[Marketing Post Delete Error]', error);
    return res.status(500).json({ error: 'Erro interno ao excluir publicação.' });
  }
};

export const getMarketingCoupons = async (req, res) => {
  try {
    const unitId = req.user.unitId;

    const coupons = await prisma.coupon.findMany({
      where: {
        unitId,
        parentCouponId: null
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
      orderBy: [{ publishOnSite: 'desc' }, { isActive: 'desc' }, { createdAt: 'desc' }]
    });

    const usedClaimsRaw = await prisma.clientVoucherClaim.groupBy({
      by: ['campaignCouponId'],
      where: {
        unitId,
        status: 'USED'
      },
      _count: { _all: true }
    });

    const usedMap = new Map(usedClaimsRaw.map((row) => [row.campaignCouponId, row._count._all]));

    const creatorNames = await getVoucherCreatorNames(prisma, unitId, coupons.map(({ id }) => id));
    const formatted = coupons.map((coupon) => {
      const publicPreview = formatCouponForPublicSite(coupon);
      return {
        id: coupon.id,
        name: coupon.name || '',
        createdByName: creatorNames.get(coupon.id) ?? null,
        code: coupon.code || '',
        triggerMode: coupon.triggerMode,
        appliesTo: coupon.appliesTo,
        benefitType: coupon.benefitType || 'percent',
        value: parseFloat(coupon.value || 0),
        validityType: coupon.validityType || 'indefinido',
        isActive: coupon.isActive,
        usageLimit: coupon.usageLimit,
        startsOn: coupon.startsOn ? new Date(coupon.startsOn).toISOString().split('T')[0] : '',
        endsOn: coupon.endsOn ? new Date(coupon.endsOn).toISOString().split('T')[0] : '',
        publishOnSite: Boolean(coupon.publishOnSite),
        siteDailyLimit: coupon.siteDailyLimit ?? '',
        siteMeta: {
          badge: publicPreview.badge,
          shortTitle: publicPreview.shortTitle,
          miniSubtitle: publicPreview.miniSubtitle,
          title: publicPreview.title,
          discountLabel: publicPreview.discountLabel,
          rules: publicPreview.rules,
          weekdays: publicPreview.weekdays,
          specificDates: publicPreview.specificDates
        },
        stats: {
          totalClaims: coupon._count?.campaignClaims ?? 0,
          usedClaims: usedMap.get(coupon.id) ?? 0,
          redemptions: coupon._count?.couponRedemptionRecords ?? 0
        }
      };
    });

    return res.json({ coupons: formatted });
  } catch (error) {
    console.error('[Marketing Coupons List Error]', error);
    return res.status(500).json({ error: 'Erro interno ao listar campanhas de cupons.' });
  }
};

export const updateMarketingCoupon = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actor = req.user;
    const { id } = req.params;
    const body = req.body || {};

    const existing = await prisma.coupon.findFirst({
      where: { id, unitId, parentCouponId: null }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Voucher não encontrado.' });
    }

    const publishOnSite =
      body.publishOnSite !== undefined ? Boolean(body.publishOnSite) : existing.publishOnSite;

    const rawDaily = body.siteDailyLimit;
    const siteDailyLimit =
      rawDaily === '' || rawDaily === null || rawDaily === undefined
        ? null
        : Math.max(1, parseInt(rawDaily, 10) || 1);

    let sanitizedSiteMeta = existing.siteMeta || null;
    if (body.siteMeta && typeof body.siteMeta === 'object') {
      const meta = body.siteMeta;
      const weekdays = Array.isArray(meta.weekdays)
        ? Array.from(
            new Set(
              meta.weekdays
                .map((d) => parseInt(d, 10))
                .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
            )
          ).sort((a, b) => a - b)
        : [0, 1, 2, 3, 4, 5, 6];

      const specificDates = Array.isArray(meta.specificDates)
        ? Array.from(
            new Set(
              meta.specificDates
                .map((d) => String(d || '').trim())
                .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
            )
          ).sort()
        : [];

      sanitizedSiteMeta = {
        badge: ensureLocalized(meta.badge),
        shortTitle: ensureLocalized(meta.shortTitle),
        miniSubtitle: ensureLocalized(meta.miniSubtitle),
        title: ensureLocalized(meta.title),
        discountLabel: ensureLocalized(meta.discountLabel),
        rules: ensureLocalized(meta.rules),
        weekdays,
        specificDates
      };
    }

    await prisma.$transaction(async (tx) => {
      await tx.coupon.update({
        where: { id: existing.id },
        data: {
          publishOnSite,
          siteDailyLimit,
          siteMeta: sanitizedSiteMeta
        }
      });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId: actor.id,
          action: 'MARKETING_COUPON_SITE_UPDATED',
          entityType: 'Coupon',
          entityId: existing.id,
          details: { publishOnSite, siteDailyLimit }
        }
      });
    });

    invalidatePublicSiteCache();

    const io = req.app.get('io');
    if (io) io.emit('vouchers_updated', { unitId });

    return res.json({ success: true });
  } catch (error) {
    console.error('[Marketing Coupon Update Error]', error);
    return res.status(500).json({ error: 'Erro interno ao atualizar configuração do cupom no site.' });
  }
};

export const getMarketingContacts = async (req, res) => {
  try {
    const unitId = req.user.unitId;

    const messages = await prisma.siteContactMessage.findMany({
      where: { unitId },
      include: {
        handledBy: { select: { id: true, name: true } }
      },
      orderBy: [{ createdAt: 'desc' }],
      take: 300
    });

    const counts = {
      ALL: messages.length,
      RECEIVED: 0,
      READ: 0,
      REPLIED: 0,
      ARCHIVED: 0
    };

    for (const msg of messages) {
      if (counts[msg.status] !== undefined) {
        counts[msg.status] += 1;
      }
    }

    return res.json({
      messages: messages.map((m) => ({
        id: m.id,
        protocol: m.protocol,
        fullName: m.fullName,
        email: m.email,
        ddi: m.ddi || '',
        phone: m.phone || '',
        fullPhone: m.fullPhone || '',
        topic: m.topic,
        message: m.message,
        locale: m.locale || 'pt',
        clientId: m.clientId || null,
        username: m.username || null,
        status: m.status,
        internalNotes: m.internalNotes || '',
        handledBy: m.handledBy ? { id: m.handledBy.id, name: m.handledBy.name } : null,
        createdAt: m.createdAt,
        updatedAt: m.updatedAt
      })),
      counts
    });
  } catch (error) {
    console.error('[Marketing Contacts List Error]', error);
    return res.status(500).json({ error: 'Erro interno ao listar mensagens de contato.' });
  }
};

export const updateMarketingContact = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actor = req.user;
    const { id } = req.params;
    const body = req.body || {};

    const existing = await prisma.siteContactMessage.findFirst({ where: { id, unitId } });
    if (!existing) {
      return res.status(404).json({ error: 'Mensagem de contato não encontrada.' });
    }

    const nextStatus = body.status ? String(body.status).trim().toUpperCase() : existing.status;
    if (!VALID_CONTACT_STATUSES.has(nextStatus)) {
      return res.status(400).json({ error: 'Status de contato inválido.' });
    }

    const nextNotes =
      body.internalNotes !== undefined
        ? String(body.internalNotes || '').trim().slice(0, 3000) || null
        : existing.internalNotes;

    const updated = await prisma.siteContactMessage.update({
      where: { id: existing.id },
      data: {
        status: nextStatus,
        internalNotes: nextNotes,
        handledById: actor.id
      },
      include: {
        handledBy: { select: { id: true, name: true } }
      }
    });

    const io = req.app.get('io');
    if (io) io.emit('site_contact_updated', { unitId, id: updated.id });

    return res.json({ success: true, message: updated });
  } catch (error) {
    console.error('[Marketing Contact Update Error]', error);
    return res.status(500).json({ error: 'Erro interno ao atualizar mensagem.' });
  }
};

export const deleteMarketingContact = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actor = req.user;
    const { id } = req.params;

    const existing = await prisma.siteContactMessage.findFirst({ where: { id, unitId } });
    if (!existing) {
      return res.status(404).json({ error: 'Mensagem de contato não encontrada.' });
    }

    await prisma.$transaction(async (tx) => {
      await tx.siteContactMessage.delete({ where: { id: existing.id } });
      await tx.auditEvent.create({
        data: {
          unitId,
          actorId: actor.id,
          action: 'MARKETING_CONTACT_DELETED',
          entityType: 'SiteContactMessage',
          entityId: existing.id,
          details: { protocol: existing.protocol, email: existing.email }
        }
      });
    });

    const io = req.app.get('io');
    if (io) io.emit('site_contact_updated', { unitId, id: existing.id, deleted: true });

    return res.json({ success: true });
  } catch (error) {
    console.error('[Marketing Contact Delete Error]', error);
    return res.status(500).json({ error: 'Erro interno ao excluir mensagem.' });
  }
};
