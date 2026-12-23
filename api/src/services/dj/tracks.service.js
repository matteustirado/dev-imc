import { z } from 'zod';
import prisma from '../../config/db.js';
import { validateTrackTiming } from './trackTiming.js';
import { lookupSponsorTiming } from './sponsorTiming.js';
import { extractYoutubeId, fetchYoutubeMetadata } from './youtube.service.js';

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const weekdaysSchema = z
  .array(z.number().int().min(0).max(6))
  .max(7)
  .nullable()
  .optional();

export const inspectTrackSchema = z.object({
  url: z.string().trim().min(5, 'Informe a URL ou ID do vídeo no YouTube.')
});

export const createTrackSchema = z.object({
  youtubeUrl: z.string().trim().min(5, 'Informe a URL do YouTube.'),
  title: z.string().trim().min(1, 'Informe o título da música.').max(255),
  artist: z.string().trim().min(1, 'Informe o artista.').max(255),
  thumbnailUrl: z.string().trim().url().nullable().optional(),
  durationSec: z.number().int().min(1).max(21600).optional(),
  startSec: z.number().int().min(0).optional(),
  endSec: z.number().int().min(1).nullable().optional(),
  kind: z.enum(['MUSIC', 'COMMERCIAL']).optional(),
  manualGainDb: z.number().min(-12).max(12).optional(),
  allowedWeekdays: weekdaysSchema,
  startsOn: z.string().regex(DATE_ONLY_REGEX).nullable().optional(),
  endsOn: z.string().regex(DATE_ONLY_REGEX).nullable().optional(),
  allowInJukebox: z.boolean().optional()
});

export const updateTrackSchema = z.object({
  title: z.string().trim().min(1).max(255).optional(),
  artist: z.string().trim().min(1).max(255).optional(),
  status: z.enum(['ACTIVE', 'UNAVAILABLE', 'ARCHIVED']).optional(),
  startSec: z.number().int().min(0).optional(),
  endSec: z.number().int().min(1).nullable().optional(),
  manualGainDb: z.number().min(-12).max(12).optional(),
  allowedWeekdays: weekdaysSchema,
  startsOn: z.string().regex(DATE_ONLY_REGEX).nullable().optional(),
  endsOn: z.string().regex(DATE_ONLY_REGEX).nullable().optional(),
  allowInJukebox: z.boolean().optional()
});

function parseDateOnly(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  const parsed = new Date(`${raw}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatDateOnly(value) {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function normalizeWeekdays(raw) {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const unique = Array.from(new Set(raw.map(Number).filter((d) => d >= 0 && d <= 6))).sort((a, b) => a - b);
  if (unique.length === 0 || unique.length === 7) return null;
  return unique;
}

export function formatDjTrack(record) {
  return {
    id: record.id,
    unitId: record.unitId,
    youtubeId: record.youtubeId,
    youtubeUrl: record.youtubeUrl,
    title: record.title,
    artist: record.artist,
    thumbnailUrl: record.thumbnailUrl || null,
    durationSec: record.durationSec,
    startSec: record.startSec ?? 0,
    endSec: record.endSec ?? null,
    kind: record.kind,
    status: record.status,
    loudnessDb: record.loudnessDb !== null && record.loudnessDb !== undefined ? Number(record.loudnessDb) : null,
    manualGainDb: Number(record.manualGainDb || 0),
    allowedWeekdays: Array.isArray(record.allowedWeekdays) ? record.allowedWeekdays : null,
    startsOn: formatDateOnly(record.startsOn),
    endsOn: formatDateOnly(record.endsOn),
    allowInJukebox: Boolean(record.allowInJukebox),
    playCount: record.playCount || 0,
    lastPlayedAt: record.lastPlayedAt,
    playlistsCount: record._count?.playlistItems ?? 0,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt
  };
}

export async function inspectYoutubeTrack({ unitId, url }) {
  const parsed = inspectTrackSchema.safeParse({ url });
  if (!parsed.success) {
    throw { status: 400, message: parsed.error.issues[0]?.message || 'URL inválida.' };
  }

  const metadata = await fetchYoutubeMetadata(parsed.data.url);

  const existing = await prisma.djTrack.findUnique({
    where: {
      unitId_youtubeId: {
        unitId,
        youtubeId: metadata.youtubeId
      }
    },
    select: { id: true, title: true, artist: true, status: true }
  });

  return {
    metadata: { ...metadata, timingSuggestion: await lookupSponsorTiming(metadata.youtubeId, metadata.durationSec) },
    alreadyExists: Boolean(existing),
    existingTrack: existing || null
  };
}

export async function listUnitTracks({ unitId, filters = {} }) {
  const where = { unitId };

  if (filters.status && ['ACTIVE', 'UNAVAILABLE', 'ARCHIVED'].includes(filters.status)) {
    where.status = filters.status;
  }
  if (filters.kind && ['MUSIC', 'COMMERCIAL'].includes(filters.kind)) {
    where.kind = filters.kind;
  }
  if (filters.allowInJukebox === 'true') {
    where.allowInJukebox = true;
  } else if (filters.allowInJukebox === 'false') {
    where.allowInJukebox = false;
  }

  const tracks = await prisma.djTrack.findMany({
    where,
    include: {
      _count: {
        select: { playlistItems: true }
      }
    },
    orderBy: [{ createdAt: 'desc' }]
  });

  const formatted = tracks.map(formatDjTrack);

  const weekdayFilter =
    filters.weekday !== undefined && filters.weekday !== '' && !Number.isNaN(Number(filters.weekday))
      ? Number(filters.weekday)
      : null;

  const filteredByWeekday =
    weekdayFilter !== null
      ? formatted.filter((t) => !t.allowedWeekdays || t.allowedWeekdays.includes(weekdayFilter))
      : formatted;

  const counts = {
    total: formatted.length,
    active: formatted.filter((t) => t.status === 'ACTIVE').length,
    unavailable: formatted.filter((t) => t.status === 'UNAVAILABLE').length,
    archived: formatted.filter((t) => t.status === 'ARCHIVED').length,
    jukeboxAllowed: formatted.filter((t) => t.status === 'ACTIVE' && t.allowInJukebox).length
  };

  return {
    tracks: filteredByWeekday,
    counts
  };
}

export async function createUnitTrack({ unitId, actorId, payload }) {
  const parsed = createTrackSchema.safeParse(payload);
  if (!parsed.success) {
    throw {
      status: 400,
      message: parsed.error.issues[0]?.message || 'Dados inválidos para cadastro da faixa.'
    };
  }

  const data = parsed.data;
  const youtubeId = extractYoutubeId(data.youtubeUrl);
  if (!youtubeId) {
    throw { status: 400, message: 'URL ou ID do YouTube inválido.' };
  }

  const existing = await prisma.djTrack.findUnique({
    where: { unitId_youtubeId: { unitId, youtubeId } },
    select: { id: true }
  });

  if (existing) {
    throw { status: 409, message: 'Este vídeo já está cadastrado no acervo desta unidade.' };
  }

  let resolvedDuration = data.durationSec;
  let resolvedThumb = data.thumbnailUrl ?? null;

  if (!resolvedDuration || !resolvedThumb) {
    const meta = await fetchYoutubeMetadata(youtubeId);
    resolvedDuration = resolvedDuration || meta.durationSec;
    resolvedThumb = resolvedThumb || meta.thumbnailUrl;
  }

  const timing = validateTrackTiming(resolvedDuration, data.startSec ?? 0, data.endSec ?? null);
  const startsOn = parseDateOnly(data.startsOn);
  const endsOn = parseDateOnly(data.endsOn);
  if (startsOn && endsOn && endsOn < startsOn) {
    throw { status: 400, message: 'A data de término não pode ser anterior à data de início.' };
  }

  const created = await prisma.$transaction(async (tx) => {
    const track = await tx.djTrack.create({
      data: {
        unitId,
        youtubeId,
        youtubeUrl: `https://www.youtube.com/watch?v=${youtubeId}`,
        title: data.title,
        artist: data.artist,
        thumbnailUrl: resolvedThumb,
        durationSec: resolvedDuration,
        ...timing,
        kind: data.kind || 'MUSIC',
        status: 'ACTIVE',
        manualGainDb: Number((data.manualGainDb ?? 0).toFixed(2)),
        allowedWeekdays: normalizeWeekdays(data.allowedWeekdays),
        startsOn,
        endsOn,
        allowInJukebox: true,
        createdById: actorId
      },
      include: {
        _count: { select: { playlistItems: true } }
      }
    });

    await tx.auditEvent.create({
      data: {
        unitId,
        actorId,
        action: 'DJ_TRACK_CREATED',
        entityType: 'DjTrack',
        entityId: track.id,
        details: {
          youtubeId: track.youtubeId,
          artist: track.artist,
          title: track.title
        }
      }
    });

    return track;
  });

  return formatDjTrack(created);
}

export async function updateUnitTrack({ unitId, actorId, trackId, payload }) {
  const parsed = updateTrackSchema.safeParse(payload);
  if (!parsed.success) {
    throw {
      status: 400,
      message: parsed.error.issues[0]?.message || 'Dados inválidos para atualização da faixa.'
    };
  }

  const existing = await prisma.djTrack.findFirst({
    where: { id: trackId, unitId }
  });

  if (!existing) {
    throw { status: 404, message: 'Faixa não encontrada no acervo desta unidade.' };
  }

  const data = parsed.data;
  const timing = validateTrackTiming(existing.durationSec, data.startSec ?? existing.startSec, data.endSec !== undefined ? data.endSec : existing.endSec);
  const nextStartsOn = data.startsOn !== undefined ? parseDateOnly(data.startsOn) : existing.startsOn;
  const nextEndsOn = data.endsOn !== undefined ? parseDateOnly(data.endsOn) : existing.endsOn;

  if (nextStartsOn && nextEndsOn && nextEndsOn < nextStartsOn) {
    throw { status: 400, message: 'A data de término não pode ser anterior à data de início.' };
  }

  const updated = await prisma.$transaction(async (tx) => {
    const track = await tx.djTrack.update({
      where: { id: existing.id },
      data: {
        ...timing,
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.artist !== undefined ? { artist: data.artist } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(data.manualGainDb !== undefined ? { manualGainDb: Number(data.manualGainDb.toFixed(2)) } : {}),
        ...(data.allowedWeekdays !== undefined ? { allowedWeekdays: normalizeWeekdays(data.allowedWeekdays) } : {}),
        ...(data.startsOn !== undefined ? { startsOn: nextStartsOn } : {}),
        ...(data.endsOn !== undefined ? { endsOn: nextEndsOn } : {}),
        allowInJukebox: true
      },
      include: {
        _count: { select: { playlistItems: true } }
      }
    });

    await tx.auditEvent.create({
      data: {
        unitId,
        actorId,
        action: 'DJ_TRACK_UPDATED',
        entityType: 'DjTrack',
        entityId: track.id,
        details: {
          artist: track.artist,
          title: track.title,
          status: track.status,
          manualGainDb: Number(track.manualGainDb),
          allowInJukebox: track.allowInJukebox
        }
      }
    });

    return track;
  });

  return formatDjTrack(updated);
}

export async function deleteUnitTrack({ unitId, actorId, trackId }) {
  const existing = await prisma.djTrack.findFirst({
    where: { id: trackId, unitId }
  });

  if (!existing) {
    throw { status: 404, message: 'Faixa não encontrada no acervo desta unidade.' };
  }

  const playbackState = await prisma.djPlaybackState.findUnique({
    where: { unitId },
    select: { currentTrackId: true, isPlaying: true }
  });

  if (playbackState?.isPlaying && playbackState.currentTrackId === existing.id) {
    throw {
      status: 409,
      message: 'Esta música está tocando agora no telão. Pule a faixa ou arquive-a antes de excluir.'
    };
  }

  await prisma.$transaction(async (tx) => {
    const queueReferences = await tx.djQueueItem.count({where:{unitId,trackId:existing.id}});
    if(queueReferences) throw {status:409,message:'A música possui histórico de pedidos. Arquive a faixa para preservar os registros.'};

    await tx.djTrack.delete({
      where: { id: existing.id }
    });

    await tx.auditEvent.create({
      data: {
        unitId,
        actorId,
        action: 'DJ_TRACK_DELETED',
        entityType: 'DjTrack',
        entityId: existing.id,
        details: {
          youtubeId: existing.youtubeId,
          artist: existing.artist,
          title: existing.title
        }
      }
    });
  });

  return { id: existing.id };
}
