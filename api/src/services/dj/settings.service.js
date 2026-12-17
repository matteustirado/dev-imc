import { z } from 'zod';
import prisma from '../../config/db.js';
import {
  syncImageField,
  deleteMediaKey,
  resolvePublicMediaUrl
} from '../storage.service.js';

const RIO_TIMEZONE = 'America/Sao_Paulo';

export const djSettingsUpdateSchema = z.object({
  djEnabled: z.boolean().optional(),
  jukeboxEnabled: z.boolean().optional(),
  jukeboxStartMinute: z.number().int().min(0).max(1439).nullable().optional(),
  jukeboxEndMinute: z.number().int().min(0).max(1439).nullable().optional(),
  jukeboxProductId: z.string().uuid().nullable().optional(),
  trackCooldownMin: z.number().int().min(0).max(240).optional(),
  artistCooldownMin: z.number().int().min(0).max(240).optional(),
  maxRequestsPerWindow: z.number().int().min(1).max(50).optional(),
  requestWindowMin: z.number().int().min(5).max(360).optional(),
  screenBannerEnabled: z.boolean().optional(),
  screenBannerUrl: z.string().nullable().optional(),
  screenBannerPosition: z.enum(['top', 'bottom']).optional()
});

function getCurrentRioMinute(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: RIO_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(date);

  const hour = Number(parts.find((p) => p.type === 'hour')?.value || 0);
  const minute = Number(parts.find((p) => p.type === 'minute')?.value || 0);
  return hour * 60 + minute;
}

export function isJukeboxWindowOpen(settings, now = new Date()) {
  if (!settings?.djEnabled || !settings?.jukeboxEnabled) return false;

  const start = settings.jukeboxStartMinute;
  const end = settings.jukeboxEndMinute;

  if (start === null || start === undefined || end === null || end === undefined) {
    return true;
  }

  const currentMinute = getCurrentRioMinute(now);

  if (start === end) return true;
  if (start < end) {
    return currentMinute >= start && currentMinute < end;
  }

  // Janela que cruza a meia-noite (ex.: 20:00 -> 05:00)
  return currentMinute >= start || currentMinute < end;
}

export function formatDjSettings(record, req = null) {
  return {
    id: record.id,
    unitId: record.unitId,
    djEnabled: Boolean(record.djEnabled),
    jukeboxEnabled: Boolean(record.jukeboxEnabled),
    jukeboxStartMinute: record.jukeboxStartMinute,
    jukeboxEndMinute: record.jukeboxEndMinute,
    jukeboxWindowOpenNow: isJukeboxWindowOpen(record),
    jukeboxProductId: record.jukeboxProductId || null,
    jukeboxProduct: record.jukeboxProduct
      ? {
          id: record.jukeboxProduct.id,
          name: record.jukeboxProduct.name,
          price: Number(parseFloat(record.jukeboxProduct.price || 0).toFixed(2)),
          isFree: Boolean(record.jukeboxProduct.isFree),
          isActive: Boolean(record.jukeboxProduct.isActive)
        }
      : null,
    trackCooldownMin: record.trackCooldownMin,
    artistCooldownMin: record.artistCooldownMin,
    maxRequestsPerWindow: record.maxRequestsPerWindow,
    requestWindowMin: record.requestWindowMin,
    screenBannerEnabled: Boolean(record.screenBannerEnabled),
    screenBannerUrl: record.screenBannerUrl
      ? req
        ? resolvePublicMediaUrl(req, record.screenBannerUrl)
        : record.screenBannerUrl
      : null,
    screenBannerPosition: record.screenBannerPosition === 'top' ? 'top' : 'bottom',
    updatedAt: record.updatedAt
  };
}

export async function getOrCreateDjSettings(unitId) {
  return prisma.djSettings.upsert({
    where: { unitId },
    update: {},
    create: { unitId },
    include: {
      jukeboxProduct: {
        select: { id: true, name: true, price: true, isFree: true, isActive: true }
      }
    }
  });
}

export async function updateUnitDjSettings({ unitId, actorId, payload }) {
  const parsed = djSettingsUpdateSchema.safeParse(payload);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    throw {
      status: 400,
      message: firstIssue?.message || 'Parâmetros inválidos para configuração do Modo DJ.'
    };
  }

  const data = parsed.data;
  const existing = await getOrCreateDjSettings(unitId);

  const nextStart =
    data.jukeboxStartMinute !== undefined ? data.jukeboxStartMinute : existing.jukeboxStartMinute;
  const nextEnd =
    data.jukeboxEndMinute !== undefined ? data.jukeboxEndMinute : existing.jukeboxEndMinute;

  if ((nextStart === null) !== (nextEnd === null)) {
    throw {
      status: 400,
      message: 'Informe tanto o horário de início quanto o de término da Jukebox, ou deixe ambos vazios para 24h.'
    };
  }

  if (data.jukeboxProductId) {
    const product = await prisma.product.findFirst({
      where: {
        id: data.jukeboxProductId,
        unitId,
        isActive: true
      },
      select: { id: true }
    });

    if (!product) {
      throw {
        status: 400,
        message: 'Produto selecionado para "Pedido de Música" não foi encontrado ou está inativo nesta unidade.'
      };
    }
  }

  let bannerSync = null;
  if (data.screenBannerUrl !== undefined) {
    bannerSync = await syncImageField({
      incoming: data.screenBannerUrl,
      existing: existing.screenBannerUrl,
      unitId,
      folder: 'branding'
    });
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const record = await tx.djSettings.update({
        where: { unitId },
        data: {
          ...(data.djEnabled !== undefined ? { djEnabled: data.djEnabled } : {}),
          ...(data.jukeboxEnabled !== undefined ? { jukeboxEnabled: data.jukeboxEnabled } : {}),
          ...(data.jukeboxStartMinute !== undefined ? { jukeboxStartMinute: data.jukeboxStartMinute } : {}),
          ...(data.jukeboxEndMinute !== undefined ? { jukeboxEndMinute: data.jukeboxEndMinute } : {}),
          ...(data.jukeboxProductId !== undefined ? { jukeboxProductId: data.jukeboxProductId } : {}),
          ...(data.trackCooldownMin !== undefined ? { trackCooldownMin: data.trackCooldownMin } : {}),
          ...(data.artistCooldownMin !== undefined ? { artistCooldownMin: data.artistCooldownMin } : {}),
          ...(data.maxRequestsPerWindow !== undefined ? { maxRequestsPerWindow: data.maxRequestsPerWindow } : {}),
          ...(data.requestWindowMin !== undefined ? { requestWindowMin: data.requestWindowMin } : {}),
          ...(data.screenBannerEnabled !== undefined ? { screenBannerEnabled: data.screenBannerEnabled } : {}),
          ...(bannerSync ? { screenBannerUrl: bannerSync.value } : {}),
          ...(data.screenBannerPosition !== undefined ? { screenBannerPosition: data.screenBannerPosition } : {}),
          updatedById: actorId
        },
        include: {
          jukeboxProduct: {
            select: { id: true, name: true, price: true, isFree: true, isActive: true }
          }
        }
      });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: 'DJ_SETTINGS_UPDATED',
          entityType: 'DjSettings',
          entityId: record.id,
          details: {
            djEnabled: record.djEnabled,
            jukeboxEnabled: record.jukeboxEnabled,
            jukeboxStartMinute: record.jukeboxStartMinute,
            jukeboxEndMinute: record.jukeboxEndMinute,
            jukeboxProductId: record.jukeboxProductId,
            screenBannerEnabled: record.screenBannerEnabled
          }
        }
      });

      return record;
    });

    if (bannerSync?.oldKeyToDelete) {
      await deleteMediaKey(bannerSync.oldKeyToDelete);
    }

    return updated;
  } catch (error) {
    if (bannerSync?.uploadedKey) {
      await deleteMediaKey(bannerSync.uploadedKey);
    }
    throw error;
  }
}

export async function listUnitJukeboxProducts(unitId) {
  const products = await prisma.product.findMany({
    where: {
      unitId,
      isActive: true
    },
    select: {
      id: true,
      name: true,
      price: true,
      isFree: true,
      fulfillmentStation: true,
      category: {
        select: { name: true }
      }
    },
    orderBy: { name: 'asc' }
  });

  return products.map((p) => ({
    id: p.id,
    name: p.name,
    price: Number(parseFloat(p.price || 0).toFixed(2)),
    isFree: Boolean(p.isFree),
    fulfillmentStation: p.fulfillmentStation,
    categoryName: p.category?.name || 'Geral'
  }));
}
