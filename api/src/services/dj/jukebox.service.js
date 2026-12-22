import { hasActiveBlock, blockFields } from '../clientBlockValidity.service.js';
import { formatClientAvatarForStaff } from '../clientAvatar.service.js';
import { z } from 'zod';
import { quotaRetryAt, remainingWaitMinutes, rememberCooldown } from './jukeboxAvailability.js';
import prisma from '../../config/db.js';
import { getRioDateString } from '../../utils/siteDefaults.js';
import {
  getOrCreateDjSettings,
  formatDjSettings,
  isJukeboxWindowOpen
} from './settings.service.js';
import { syncNextTrackAfterExternalChange } from './conductor.service.js';
import {
  emitConsumptionUpdated,
  emitToDjControllers,
  getConnectedDisplayCount
} from './djNotifier.service.js';

const RIO_TIMEZONE = 'America/Sao_Paulo';

export const jukeboxRequestSchema = z.object({
  checkInId: z.string().uuid('Comanda inválida.'),
  trackId: z.string().uuid('Música inválida.')
});

export const jukeboxSuggestionSchema = z.object({
  artist: z.string().trim().min(1, 'Informe o nome do artista.').max(180),
  title: z.string().trim().min(1, 'Informe o nome da música.').max(180),
  whatsapp: z.string().trim().max(32).nullable().optional()
});

function toCents(value) {
  return Math.round((Number(value) || 0) * 100);
}

function fromCents(cents) {
  return Number((cents / 100).toFixed(2));
}

function normalizeArtist(raw) {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function getRioWeekday(date = new Date()) {
  const weekdayStr = new Intl.DateTimeFormat('en-US', {
    timeZone: RIO_TIMEZONE,
    weekday: 'short'
  }).format(date);
  const map = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return map[weekdayStr] ?? 0;
}

function formatDateOnly(value) {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function isTrackEligibleForJukebox(track, now = new Date()) {
  if (!track || track.status !== 'ACTIVE') return false;

  if (Array.isArray(track.allowedWeekdays) && track.allowedWeekdays.length > 0) {
    const todayWeekday = getRioWeekday(now);
    if (!track.allowedWeekdays.includes(todayWeekday)) return false;
  }

  const todayStr = getRioDateString(now);
  const startsOn = formatDateOnly(track.startsOn);
  const endsOn = formatDateOnly(track.endsOn);

  if (startsOn && todayStr < startsOn) return false;
  if (endsOn && todayStr > endsOn) return false;

  return true;
}

async function computeCooldownSets(tx, unitId, settings, now = new Date()) {
  const trackCooldownMs = Math.max(0, Number(settings.trackCooldownMin || 0)) * 60 * 1000;
  const artistCooldownMs = Math.max(0, Number(settings.artistCooldownMin || 0)) * 60 * 1000;
  const maxLookbackMs = Math.max(trackCooldownMs, artistCooldownMs);

  const trackCutoff = trackCooldownMs > 0 ? new Date(now.getTime() - trackCooldownMs) : null;
  const artistCutoff = artistCooldownMs > 0 ? new Date(now.getTime() - artistCooldownMs) : null;
  const maxCutoff = maxLookbackMs > 0 ? new Date(now.getTime() - maxLookbackMs) : null;

  const [playback, pendingQueue, recentQueue, recentlyPlayedTracks] = await Promise.all([
    tx.djPlaybackState.findUnique({
      where: { unitId },
      select: {
        isPlaying: true,
        currentTrackId: true,
        currentTrack: { select: { id: true, artist: true } }
      }
    }),
    tx.djQueueItem.findMany({
      where: { unitId, status: 'PENDING' },
      select: {
        trackId: true,
        track: { select: { artist: true } }
      }
    }),
    maxCutoff
      ? tx.djQueueItem.findMany({
          where: {
            unitId,
            status: { in: ['PLAYING', 'PLAYED'] },
            OR: [{ startedAt: { gte: maxCutoff } }, { createdAt: { gte: maxCutoff } }]
          },
          select: {
            trackId: true,
            startedAt: true,
            createdAt: true,
            track: { select: { artist: true } }
          }
        })
      : Promise.resolve([]),
    maxCutoff
      ? tx.djTrack.findMany({
          where: {
            unitId,
            lastPlayedAt: { gte: maxCutoff }
          },
          select: { id: true, artist: true, lastPlayedAt: true }
        })
      : Promise.resolve([])
  ]);

  const blockedTrackReasons = new Map();
  const blockedArtistReasons = new Map();
  const blockedTrackUntil = new Map();
  const blockedArtistUntil = new Map();

  if (playback?.isPlaying && playback.currentTrackId) {
    blockedTrackReasons.set(playback.currentTrackId, 'PLAYING_NOW');
    if (artistCooldownMs > 0 && playback.currentTrack?.artist) {
      blockedArtistReasons.set(normalizeArtist(playback.currentTrack.artist), 'ARTIST_COOLDOWN');
    }
  }

  for (const item of pendingQueue) {
    if (!blockedTrackReasons.has(item.trackId)) {
      blockedTrackReasons.set(item.trackId, 'IN_QUEUE');
    }
    if (artistCooldownMs > 0 && item.track?.artist) {
      const key = normalizeArtist(item.track.artist);
      if (!blockedArtistReasons.has(key)) {
        blockedArtistReasons.set(key, 'ARTIST_COOLDOWN');
      }
    }
  }

  for (const item of recentQueue) {
    const refTime = item.startedAt || item.createdAt;
    if (trackCutoff && refTime >= trackCutoff) {
      rememberCooldown(blockedTrackReasons, blockedTrackUntil, item.trackId, 'TRACK_COOLDOWN', refTime.getTime() + trackCooldownMs);
    }
    if (artistCutoff && refTime >= artistCutoff && item.track?.artist) {
      rememberCooldown(blockedArtistReasons, blockedArtistUntil, normalizeArtist(item.track.artist), 'ARTIST_COOLDOWN', refTime.getTime() + artistCooldownMs);
    }
  }

  for (const track of recentlyPlayedTracks) {
    if (trackCutoff && track.lastPlayedAt >= trackCutoff) {
      rememberCooldown(blockedTrackReasons, blockedTrackUntil, track.id, 'TRACK_COOLDOWN', track.lastPlayedAt.getTime() + trackCooldownMs);
    }
    if (artistCutoff && track.lastPlayedAt >= artistCutoff) {
      rememberCooldown(blockedArtistReasons, blockedArtistUntil, normalizeArtist(track.artist), 'ARTIST_COOLDOWN', track.lastPlayedAt.getTime() + artistCooldownMs);
    }
  }

  return { blockedTrackReasons, blockedArtistReasons, blockedTrackUntil, blockedArtistUntil };
}

export async function getJukeboxBootstrap(unitId, req = null) {
  const now = new Date();
  const [settingsRecord, unitSettings, playback, pendingQueue, allTracks] = await Promise.all([
    getOrCreateDjSettings(unitId),
    prisma.unitSettings.findUnique({
      where: { unitId },
      select: { nfcEnabled: true, companyName: true }
    }),
    prisma.djPlaybackState.findUnique({
      where: { unitId },
      include: {
        currentTrack: {
          select: {
            id: true,
            title: true,
            artist: true,
            thumbnailUrl: true,
            durationSec: true
          }
        },
        activePlaylist: { select: { id: true, name: true, color: true } },
        manualPlaylist: { select: { id: true, name: true, color: true } }
      }
    }),
    prisma.djQueueItem.findMany({
      where: { unitId, status: 'PENDING' },
      include: {
        track: {
          select: {
            id: true,
            title: true,
            artist: true,
            thumbnailUrl: true,
            durationSec: true
          }
        }
      },
      orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
      take: 30
    }),
    prisma.djTrack.findMany({
      where: {
        unitId,
        status: 'ACTIVE'
      },
      orderBy: [{ artist: 'asc' }, { title: 'asc' }]
    })
  ]);

  const { blockedTrackReasons, blockedArtistReasons, blockedTrackUntil, blockedArtistUntil } = await computeCooldownSets(
    prisma,
    unitId,
    settingsRecord,
    now
  );

  const formattedSettings = formatDjSettings(settingsRecord, req);
  const isWindowOpen = isJukeboxWindowOpen(settingsRecord, now);
  const eligibleTracks = allTracks
    .filter((t) => isTrackEligibleForJukebox(t, now))
    .map((track) => {
      const trackReason = blockedTrackReasons.get(track.id) || null;
      const artistReason = blockedArtistReasons.get(normalizeArtist(track.artist)) || null;
      const blockReason = trackReason || artistReason || null;
      return {
        id: track.id,
        youtubeId: track.youtubeId,
        title: track.title,
        artist: track.artist,
        thumbnailUrl: track.thumbnailUrl || null,
        durationSec: track.durationSec || 0,
        playCount: track.playCount || 0,
        blockReason,
        blockUntilMs: (trackReason ? blockedTrackUntil.get(track.id) : blockedArtistUntil.get(normalizeArtist(track.artist))) || null
      };
    });

  const effectivePlaylist = playback?.manualPlaylist || playback?.activePlaylist || null;
  const displayCount = getConnectedDisplayCount(unitId);

  return {
    serverNowMs: now.getTime(),
    nfcEnabled: unitSettings?.nfcEnabled ?? true,
    companyName: unitSettings?.companyName || null,
    isWindowOpen,
    displayOnline: displayCount > 0,
    settings: formattedSettings,
    nowPlaying: playback?.guestDjEndsAt > now && playback.guestDjName ? { isPlaying: false, guestDj: { name: playback.guestDjName, endsAt: playback.guestDjEndsAt }, track: { title: playback.guestDjName, artist: 'DJ ao vivo', thumbnailUrl: null } } : playback?.currentTrack
      ? {
          isPlaying: Boolean(playback.isPlaying),
          startedAt: playback.startedAt ? playback.startedAt.toISOString() : null,
          track: playback.currentTrack,
          playlistName: effectivePlaylist?.name || null
        }
      : null,
    queue: pendingQueue.map((item, idx) => ({
      id: item.id,
      position: idx + 1,
      source: item.source,
      requesterName: item.requesterName || null,
      track: item.track
    })),
    tracks: eligibleTracks
  };
}

export async function lookupJukeboxCustomer({ unitId, rawIdentifier }) {
  const clean = String(rawIdentifier || '').trim();
  if (!clean || clean.length > 64) {
    throw {
      status: 400,
      message: 'Informe a pulseira NFC, código da comanda, @username ou número do armário.'
    };
  }

  const upperIdentifier = clean.toUpperCase();
  const normalizedUsername = clean.replace(/^@+/, '').toLowerCase();

  const orFilters = [
    { comandaCode: upperIdentifier },
    { wristband: { nfcUid: clean } },
    { wristband: { nfcUid: upperIdentifier } },
    { wristband: { number: clean } },
    { wristband: { number: upperIdentifier } },
    { locker: { number: clean, unitId } },
    { player: { dcode: upperIdentifier } }
  ];

  if (normalizedUsername) {
    orFilters.push({
      clientAccount: {
        is: {
          username: normalizedUsername,
          unitId
        }
      }
    });
  }

  const [checkIn, djSettings, unitSettings] = await Promise.all([
    prisma.checkIn.findFirst({
      where: {
        status: 'OPEN',
        shift: { unitId },
        OR: orFilters
      },
      orderBy: { createdAt: 'desc' },
      include: {
        player: true,
        clientAccount: {
          select: {
            id: true,
            username: true,
            avatarUrl: true,
            ...blockFields
          }
        },
        wristband: true,
        locker: true,
        orders: {
          where: { status: 'UNPAID' },
          include: {
            items: {
              where: { voidedAt: null },
              select: { totalPrice: true }
            }
          }
        }
      }
    }),
    getOrCreateDjSettings(unitId),
    prisma.unitSettings.findUnique({ where: { unitId } })
  ]);

  if (!checkIn) {
    throw {
      status: 404,
      message: 'Nenhuma comanda ativa encontrada para este identificador ou @username.'
    };
  }

  if (checkIn.consumptionBlocked || hasActiveBlock(checkIn.clientAccount) || hasActiveBlock(checkIn.player)) {
    throw { status: 403, message: 'Sua comanda está bloqueada para pedidos. Procure a recepção.' };
  }
  const nowMs = Date.now();
  const windowMs = Math.max(5, Number(djSettings.requestWindowMin || 30)) * 60000;
  const windowCutoff = new Date(nowMs - windowMs);

  const requestRows = await prisma.djQueueItem.findMany({
    where: {
      unitId,
      checkInId: checkIn.id,
      source: 'JUKEBOX',
      status: { in: ['PENDING', 'PLAYING', 'PLAYED'] },
      createdAt: { gte: windowCutoff }
    },
    select: { createdAt: true },
    orderBy: { createdAt: 'asc' }
  });
  const usedRequests = requestRows.length;
  const maxRequests = Math.max(1, Number(djSettings.maxRequestsPerWindow || 5));
  const retryAt = quotaRetryAt(requestRows, maxRequests, windowMs);
  if (retryAt !== null) {
    const wait = remainingWaitMinutes(retryAt, nowMs);
    throw { status: 429, message: `Você atingiu o limite de ${maxRequests} pedidos. Aguarde ${wait} min para pedir novamente.` };
  }

  let jukeboxProduct = null;
  if (djSettings.jukeboxProductId) {
    jukeboxProduct = await prisma.product.findFirst({
      where: { id: djSettings.jukeboxProductId, unitId, isActive: true },
      select: { id: true, name: true, price: true, vipPrice: true, isFree: true }
    });
  }

  const isVip = checkIn.type === 'VIP';
  const requestPriceCents = !jukeboxProduct || jukeboxProduct.isFree
    ? 0
    : toCents(
        isVip && jukeboxProduct.vipPrice !== null
          ? parseFloat(jukeboxProduct.vipPrice)
          : parseFloat(jukeboxProduct.price)
      );

  let consumptionCents = 0;
  for (const order of checkIn.orders || []) {
    for (const item of order.items || []) {
      consumptionCents += toCents(parseFloat(item.totalPrice || 0));
    }
  }

  const limitActive = Boolean(unitSettings?.consumptionLimitActive && unitSettings?.consumptionLimitValue);
  const limitCents = limitActive ? toCents(parseFloat(unitSettings.consumptionLimitValue)) : null;
  const remainingLimitCents = limitActive ? Math.max(0, limitCents - consumptionCents) : null;

  const remainingRequests = Math.max(0, maxRequests - usedRequests);
  if (limitActive && requestPriceCents > (remainingLimitCents ?? 0)) {
    throw { status: 403, message: 'Limite de consumo atingido. Procure a recepção para continuar.' };
  }

  return {
    checkInId: checkIn.id,
    comandaCode: checkIn.comandaCode,
    guestName: checkIn.player?.nickname || 'Cliente',
    clientUsername: checkIn.clientAccount?.username || null,
    clientAvatarUrl: formatClientAvatarForStaff(checkIn.clientAccount?.avatarUrl, unitId, checkIn.clientAccount?.id),
    isVip,
    clientAccountBlocked: hasActiveBlock(checkIn.clientAccount),
    consumptionBlocked: Boolean(checkIn.consumptionBlocked || hasActiveBlock(checkIn.clientAccount) || hasActiveBlock(checkIn.player)),
    wristbandNumber: checkIn.wristband?.number || null,
    lockerNumber: checkIn.locker?.number || null,
    requestPrice: fromCents(requestPriceCents),
    requestProductName: jukeboxProduct?.name || null,
    quota: {
      used: usedRequests,
      max: maxRequests,
      remaining: remainingRequests,
      windowMin: djSettings.requestWindowMin
    },
    consumptionLimit: {
      active: limitActive,
      remaining: remainingLimitCents !== null ? fromCents(remainingLimitCents) : null,
      exceededForRequest:
        limitActive && requestPriceCents > 0 && requestPriceCents > (remainingLimitCents ?? 0)
    }
  };
}

export async function submitJukeboxRequest({ unitId, actorId, payload }) {
  const parsed = jukeboxRequestSchema.safeParse(payload);
  if (!parsed.success) {
    throw {
      status: 400,
      message: parsed.error.issues[0]?.message || 'Dados inválidos para pedido na Jukebox.'
    };
  }

  const { checkInId, trackId } = parsed.data;
  const now = new Date();
  const settings = await getOrCreateDjSettings(unitId);

  if (!settings.djEnabled || !settings.jukeboxEnabled || !isJukeboxWindowOpen(settings, now)) {
    throw {
      status: 403,
      message: 'A Jukebox está em Modo Descanso no momento. Você pode enviar uma sugestão!'
    };
  }

  const outcome = await prisma.$transaction(async (tx) => {
    const [checkIn, track, unitSettings] = await Promise.all([
      tx.checkIn.findFirst({
        where: { id: checkInId, status: 'OPEN', shift: { unitId } },
        include: {
          player: true,
          clientAccount: { select: { id: true, ...blockFields } },
          orders: {
            where: { status: 'UNPAID' },
            include: {
              items: {
                where: { voidedAt: null },
                select: { totalPrice: true }
              }
            }
          }
        }
      }),
      tx.djTrack.findFirst({
        where: { id: trackId, unitId }
      }),
      tx.unitSettings.findUnique({ where: { unitId } })
    ]);

    if (!checkIn) {
      throw { status: 404, message: 'Comanda ativa não encontrada. Identifique-se novamente.' };
    }

    if (checkIn.consumptionBlocked || hasActiveBlock(checkIn.clientAccount) || hasActiveBlock(checkIn.player)) {
      throw { status: 403, message: 'Sua conta está temporariamente bloqueada. Procure a recepção.' };
    }

    if (!isTrackEligibleForJukebox(track, now)) {
      throw { status: 400, message: 'Esta música não está disponível para pedidos na Jukebox hoje.' };
    }

    const windowMin = Math.max(5, Number(settings.requestWindowMin || 30));
    const maxRequests = Math.max(1, Number(settings.maxRequestsPerWindow || 5));
    const windowCutoff = new Date(now.getTime() - windowMin * 60 * 1000);

    const usedInWindow = await tx.djQueueItem.count({
      where: {
        unitId,
        checkInId: checkIn.id,
        source: 'JUKEBOX',
        status: { in: ['PENDING', 'PLAYING', 'PLAYED'] },
        createdAt: { gte: windowCutoff }
      }
    });

    if (usedInWindow >= maxRequests) {
      throw {
        status: 429,
        message: `Você atingiu o limite de ${maxRequests} pedidos a cada ${windowMin} minutos. Aguarde um pouco para pedir novamente.`
      };
    }

    const { blockedTrackReasons, blockedArtistReasons, blockedTrackUntil, blockedArtistUntil } = await computeCooldownSets(
      tx,
      unitId,
      settings,
      now
    );

    const trackBlock = blockedTrackReasons.get(track.id);
    if (trackBlock === 'PLAYING_NOW') {
      throw { status: 409, message: 'Esta música já está tocando agora no telão.' };
    }
    if (trackBlock === 'IN_QUEUE') {
      throw { status: 409, message: 'Esta música já está aguardando na fila.' };
    }
    if (trackBlock === 'TRACK_COOLDOWN') {
      throw {
        status: 409,
        message: `Esta música tocou recentemente. Aguarde ${remainingWaitMinutes(blockedTrackUntil.get(track.id), now.getTime())} min para pedir novamente.`
      };
    }

    const artistBlock = blockedArtistReasons.get(normalizeArtist(track.artist));
    if (artistBlock === 'ARTIST_COOLDOWN') {
      throw {
        status: 409,
        message: blockedArtistUntil.has(normalizeArtist(track.artist))
          ? `Este artista tocou recentemente. Aguarde ${remainingWaitMinutes(blockedArtistUntil.get(normalizeArtist(track.artist)), now.getTime())} min.`
          : 'Este artista está tocando ou na fila. Aguarde a reprodução terminar.'
      };
    }

    let createdOrderId = null;
    let createdOrderItemId = null;
    let chargedCents = 0;

    if (settings.jukeboxProductId) {
      const product = await tx.product.findFirst({
        where: { id: settings.jukeboxProductId, unitId, isActive: true },
        select: { id: true, name: true, price: true, vipPrice: true, isFree: true }
      });

      if (product) {
        const isVip = checkIn.type === 'VIP';
        chargedCents = product.isFree
          ? 0
          : toCents(
              isVip && product.vipPrice !== null
                ? parseFloat(product.vipPrice)
                : parseFloat(product.price)
            );

        if (chargedCents > 0 && (checkIn.consumptionBlocked || hasActiveBlock(checkIn.player))) {
          throw {
            status: 403,
            message: 'Sua comanda está bloqueada para novos lançamentos. Procure a recepção.'
          };
        }

        if (
          chargedCents > 0 &&
          unitSettings?.consumptionLimitActive &&
          unitSettings?.consumptionLimitValue
        ) {
          let existingCents = 0;
          for (const order of checkIn.orders || []) {
            for (const item of order.items || []) {
              existingCents += toCents(parseFloat(item.totalPrice || 0));
            }
          }
          const limitCents = toCents(parseFloat(unitSettings.consumptionLimitValue));
          if (existingCents + chargedCents > limitCents) {
            throw {
              status: 403,
              message: 'Limite de consumo da comanda excedido. Procure a recepção.'
            };
          }
        }

        const openShift = await tx.shift.findFirst({
          where: { unitId, status: 'OPEN' },
          orderBy: { openedAt: 'desc' },
          select: { id: true }
        });

        const targetShiftId = openShift?.id || checkIn.shiftId;
        const unitPrice = fromCents(chargedCents);

        const order = await tx.order.create({
          data: {
            checkInId: checkIn.id,
            shiftId: targetShiftId,
            userId: actorId,
            totalAmount: unitPrice,
            status: 'UNPAID'
          }
        });

        const orderItem = await tx.orderItem.create({
          data: {
            orderId: order.id,
            productId: product.id,
            quantity: 1,
            unitPrice,
            totalPrice: unitPrice,
            labelSnapshot: product.name,
            note: `Jukebox: ${track.artist} - ${track.title}`.slice(0, 200),
            fulfillmentStation: 'NONE',
            fulfillmentStatus: 'NONE',
            consumedAt: now
          }
        });

        createdOrderId = order.id;
        createdOrderItemId = orderItem.id;
      }
    }

    const requesterName = String(checkIn.player?.nickname || 'Cliente').slice(0, 120);

    const queueItem = await tx.djQueueItem.create({
      data: {
        unitId,
        trackId: track.id,
        source: 'JUKEBOX',
        status: 'PENDING',
        priority: 50,
        checkInId: checkIn.id,
        orderId: createdOrderId,
        orderItemId: createdOrderItemId,
        requestedById: actorId,
        requesterName
      },
      include: {
        track: {
          select: {
            id: true,
            title: true,
            artist: true,
            thumbnailUrl: true,
            durationSec: true
          }
        }
      }
    });

    const pendingCount = await tx.djQueueItem.count({
      where: {
        unitId,
        status: 'PENDING',
        OR: [
          { priority: { gt: queueItem.priority } },
          {
            priority: queueItem.priority,
            createdAt: { lte: queueItem.createdAt }
          }
        ]
      }
    });

    await tx.auditEvent.create({
      data: {
        unitId,
        actorId,
        action: 'DJ_JUKEBOX_REQUEST_CREATED',
        entityType: 'DjQueueItem',
        entityId: queueItem.id,
        details: {
          checkInId: checkIn.id,
          comandaCode: checkIn.comandaCode,
          trackId: track.id,
          artist: track.artist,
          title: track.title,
          orderId: createdOrderId,
          chargedAmount: fromCents(chargedCents)
        }
      }
    });

    return {
      queueItem,
      queuePosition: pendingCount,
      chargedAmount: fromCents(chargedCents),
      remainingRequests: Math.max(0, maxRequests - (usedInWindow + 1)),
      comandaCode: checkIn.comandaCode,
      guestName: requesterName,
      checkInId: checkIn.id,
      orderCreated: Boolean(createdOrderId)
    };
  });

  if (outcome.orderCreated) {
    emitConsumptionUpdated(unitId, {
      source: 'dj_jukebox_request',
      checkInId: outcome.checkInId
    });
  }

  await syncNextTrackAfterExternalChange(unitId, 'jukebox_request').catch((err) => {
    console.error('[DJ Jukebox SyncNext Error]', err);
  });

  return {
    queueItemId: outcome.queueItem.id,
    queuePosition: outcome.queuePosition,
    track: outcome.queueItem.track,
    chargedAmount: outcome.chargedAmount,
    remainingRequests: outcome.remainingRequests,
    comandaCode: outcome.comandaCode,
    guestName: outcome.guestName
  };
}

export async function submitJukeboxSuggestion({ unitId, payload }) {
  const parsed = jukeboxSuggestionSchema.safeParse(payload);
  if (!parsed.success) {
    throw {
      status: 400,
      message: parsed.error.issues[0]?.message || 'Preencha artista e música para enviar a sugestão.'
    };
  }

  const cleanWhatsapp = String(parsed.data.whatsapp || '')
    .replace(/[^\d+()\-\s]/g, '')
    .trim()
    .slice(0, 32) || null;

  const created = await prisma.djSuggestion.create({
    data: {
      unitId,
      artist: parsed.data.artist,
      title: parsed.data.title,
      whatsapp: cleanWhatsapp,
      status: 'NEW'
    }
  });

  emitToDjControllers(unitId, 'dj_suggestions_updated', {
    action: 'created',
    suggestionId: created.id
  });

  return created;
}
