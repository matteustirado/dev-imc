import { z } from 'zod';
import prisma from '../../config/db.js';
import { processSiteImageBufferToWebp } from '../../utils/fileSecurity.js';
import { uploadProcessedWebp, deleteMediaKey, extractMediaKey } from '../storage.service.js';

const trackIdsSchema = z.array(z.string().uuid()).max(5000).optional();
const coverSchema = z.string().max(7 * 1024 * 1024).nullable().optional();

const COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

export const createPlaylistSchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome da playlist.').max(120),
  trackIds: trackIdsSchema,
  coverData: coverSchema,
  description: z.string().trim().max(500).nullable().optional(),
  color: z.string().regex(COLOR_REGEX, 'Cor inválida.').nullable().optional(),
  shuffle: z.boolean().optional(),
  isActive: z.boolean().optional()
});

export const updatePlaylistSchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome da playlist.').max(120).optional(),
  trackIds: trackIdsSchema,
  coverData: coverSchema,
  description: z.string().trim().max(500).nullable().optional(),
  color: z.string().regex(COLOR_REGEX, 'Cor inválida.').nullable().optional(),
  shuffle: z.boolean().optional(),
  isActive: z.boolean().optional()
});

export const addPlaylistItemsSchema = z.object({
  trackIds: z
    .array(z.string().uuid('ID de música inválido.'))
    .min(1, 'Selecione pelo menos uma música.')
    .max(200, 'Limite de 200 músicas por lote.')
});

export const reorderPlaylistItemsSchema = z.object({
  orderedTrackIds: z
    .array(z.string().uuid('ID de música inválido.'))
    .min(1, 'Informe a ordem das músicas.')
});

const PLAYLIST_INCLUDE = {
  items: {
    orderBy: [{ position: 'asc' }, { addedAt: 'asc' }],
    include: {
      track: {
        select: {
          id: true,
          youtubeId: true,
          youtubeUrl: true,
          title: true,
          artist: true,
          thumbnailUrl: true,
          durationSec: true,
          status: true,
          manualGainDb: true,
          allowInJukebox: true
        }
      }
    }
  }
};

export function formatDjPlaylist(record) {
  const items = (record.items || []).map((item, idx) => ({
    id: item.id,
    trackId: item.trackId,
    position: item.position ?? idx,
    addedAt: item.addedAt,
    track: item.track
      ? {
          id: item.track.id,
          youtubeId: item.track.youtubeId,
          youtubeUrl: item.track.youtubeUrl,
          title: item.track.title,
          artist: item.track.artist,
          thumbnailUrl: item.track.thumbnailUrl || null,
          durationSec: item.track.durationSec || 0,
          status: item.track.status,
          manualGainDb: Number(item.track.manualGainDb || 0),
          allowInJukebox: Boolean(item.track.allowInJukebox)
        }
      : null
  }));

  const activeItems = items.filter((i) => i.track?.status === 'ACTIVE');
  const unavailableItems = items.filter((i) => i.track && i.track.status !== 'ACTIVE');
  const totalDurationSec = activeItems.reduce((sum, i) => sum + (i.track?.durationSec || 0), 0);

  return {
    id: record.id,
    unitId: record.unitId,
    name: record.name,
    description: record.description || null,
    coverUrl: record.coverUrl || null,
    color: record.color || '#3b82f6',
    shuffle: true,
    isActive: Boolean(record.isActive),
    tracksCount: items.length,
    activeTracksCount: activeItems.length,
    unavailableTracksCount: unavailableItems.length,
    totalDurationSec,
    items,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt
  };
}

export async function listUnitPlaylists(unitId) {
  const [playlists, playbackState] = await Promise.all([
    prisma.djPlaylist.findMany({
      where: { unitId },
      include: PLAYLIST_INCLUDE,
      orderBy: [{ isActive: 'desc' }, { updatedAt: 'desc' }]
    }),
    prisma.djPlaybackState.findUnique({
      where: { unitId },
      select: {
        activePlaylistId: true,
        manualPlaylistId: true,
        isPlaying: true
      }
    })
  ]);

  const activePlaylistId = playbackState?.manualPlaylistId || playbackState?.activePlaylistId || null;

  return {
    playlists: playlists.map(formatDjPlaylist),
    activePlaylistId,
    isPlaying: Boolean(playbackState?.isPlaying)
  };
}

export async function createUnitPlaylist({ unitId, actorId, payload }) {
  const parsed = createPlaylistSchema.safeParse(payload);
  if (!parsed.success) {
    throw {
      status: 400,
      message: parsed.error.issues[0]?.message || 'Dados inválidos para criar playlist.'
    };
  }

  const data = parsed.data;

  const cover = await prepareCover(data.coverData, unitId);
  let created;
  try { created = await prisma.$transaction(async (tx) => {
    const playlist = await tx.djPlaylist.create({
      data: {
        unitId,
        name: data.name,
        description: data.description || null,
        color: data.color || '#3b82f6',
        shuffle: true,
        coverUrl: cover?.value ?? null,
        isActive: data.isActive ?? true
      },
      include: PLAYLIST_INCLUDE
    });

    await tx.auditEvent.create({
      data: {
        unitId,
        actorId,
        action: 'DJ_PLAYLIST_CREATED',
        entityType: 'DjPlaylist',
        entityId: playlist.id,
        details: {
          name: playlist.name,
          shuffle: playlist.shuffle
        }
      }
    });

    await replaceItems(tx, unitId, playlist.id, data.trackIds);
    return tx.djPlaylist.findUnique({ where: { id: playlist.id }, include: PLAYLIST_INCLUDE });
  }); } catch (error) { if (cover?.uploadedKey) await deleteMediaKey(cover.uploadedKey).catch(()=>{}); throw error; }
  return formatDjPlaylist(created);
}

export async function updateUnitPlaylist({ unitId, actorId, playlistId, payload }) {
  const parsed = updatePlaylistSchema.safeParse(payload);
  if (!parsed.success) {
    throw {
      status: 400,
      message: parsed.error.issues[0]?.message || 'Dados inválidos para atualizar playlist.'
    };
  }

  const existing = await prisma.djPlaylist.findFirst({
    where: { id: playlistId, unitId }
  });

  if (!existing) {
    throw { status: 404, message: 'Playlist não encontrada nesta unidade.' };
  }

  const data = parsed.data;

  if (data.isActive === false) {
    const playback = await prisma.djPlaybackState.findUnique({
      where: { unitId },
      select: { activePlaylistId: true, manualPlaylistId: true, isPlaying: true }
    });

    const isSelected =
      playback?.activePlaylistId === existing.id || playback?.manualPlaylistId === existing.id;

    if (isSelected && playback?.isPlaying) {
      throw {
        status: 409,
        message: 'Esta playlist está tocando no telão. Coloque outra playlist em atividade antes de desativá-la.'
      };
    }
  }

  const cover = await prepareCover(data.coverData, unitId);
  let updated;
  try { updated = await prisma.$transaction(async (tx) => {
    const playlist = await tx.djPlaylist.update({
      where: { id: existing.id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.description !== undefined ? { description: data.description || null } : {}),
        ...(data.color !== undefined ? { color: data.color || '#3b82f6' } : {}),
        shuffle: true,
        ...(data.coverData !== undefined ? { coverUrl: cover?.value ?? null } : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {})
      },
      include: PLAYLIST_INCLUDE
    });

    if (data.isActive === false) {
      await tx.djPlaybackState.updateMany({
        where: {
          unitId,
          OR: [{ activePlaylistId: existing.id }, { manualPlaylistId: existing.id }]
        },
        data: {
          activePlaylistId: null,
          manualPlaylistId: null
        }
      });
    }

    await tx.auditEvent.create({
      data: {
        unitId,
        actorId,
        action: 'DJ_PLAYLIST_UPDATED',
        entityType: 'DjPlaylist',
        entityId: playlist.id,
        details: {
          name: playlist.name,
          shuffle: playlist.shuffle,
          isActive: playlist.isActive
        }
      }
    });

    await replaceItems(tx, unitId, playlist.id, data.trackIds);
    return tx.djPlaylist.findUnique({ where: { id: playlist.id }, include: PLAYLIST_INCLUDE });
  }); } catch(error) { if(cover?.uploadedKey) await deleteMediaKey(cover.uploadedKey).catch(()=>{}); throw error; }
  if(data.coverData !== undefined) { const oldKey=extractMediaKey(existing.coverUrl,unitId); if(oldKey?.startsWith('dj-playlists/')) await deleteMediaKey(oldKey).catch(()=>{}); }
  return formatDjPlaylist(updated);
}

export async function deleteUnitPlaylist({ unitId, actorId, playlistId }) {
  const existing = await prisma.djPlaylist.findFirst({
    where: { id: playlistId, unitId }
  });

  if (!existing) {
    throw { status: 404, message: 'Playlist não encontrada nesta unidade.' };
  }

  const playback = await prisma.djPlaybackState.findUnique({
    where: { unitId },
    select: { activePlaylistId: true, manualPlaylistId: true, isPlaying: true }
  });

  const isSelected =
    playback?.activePlaylistId === existing.id || playback?.manualPlaylistId === existing.id;

  if (isSelected && playback?.isPlaying) {
    throw {
      status: 409,
      message: 'Esta playlist está tocando no telão. Coloque outra playlist em atividade antes de excluir.'
    };
  }

  await prisma.$transaction(async (tx) => {
    if (isSelected) {
      await tx.djPlaybackState.updateMany({
        where: { unitId },
        data: {
          ...(playback?.activePlaylistId === existing.id ? { activePlaylistId: null } : {}),
          ...(playback?.manualPlaylistId === existing.id ? { manualPlaylistId: null } : {})
        }
      });
    }

    await tx.djPlaylist.delete({
      where: { id: existing.id }
    });

    await tx.auditEvent.create({
      data: {
        unitId,
        actorId,
        action: 'DJ_PLAYLIST_DELETED',
        entityType: 'DjPlaylist',
        entityId: existing.id,
        details: { name: existing.name }
      }
    });
  });

  return { id: existing.id };
}

export async function addTracksToPlaylist({ unitId, actorId, playlistId, payload }) {
  const parsed = addPlaylistItemsSchema.safeParse(payload);
  if (!parsed.success) {
    throw {
      status: 400,
      message: parsed.error.issues[0]?.message || 'Lista de músicas inválida.'
    };
  }

  const uniqueTrackIds = Array.from(new Set(parsed.data.trackIds));

  const playlist = await prisma.djPlaylist.findFirst({
    where: { id: playlistId, unitId },
    include: {
      items: {
        select: { trackId: true, position: true },
        orderBy: { position: 'desc' }
      }
    }
  });

  if (!playlist) {
    throw { status: 404, message: 'Playlist não encontrada nesta unidade.' };
  }

  const validTracks = await prisma.djTrack.findMany({
    where: {
      unitId,
      id: { in: uniqueTrackIds }
    },
    select: { id: true }
  });

  const validSet = new Set(validTracks.map((t) => t.id));
  if (validSet.size !== uniqueTrackIds.length) {
    throw { status: 400, message: 'Uma ou mais músicas selecionadas não pertencem ao acervo desta unidade.' };
  }

  const existingSet = new Set(playlist.items.map((i) => i.trackId));
  const toInsert = uniqueTrackIds.filter((id) => !existingSet.has(id));
  const nextBasePosition = playlist.items.length > 0 ? playlist.items[0].position + 1 : 0;

  const updated = await prisma.$transaction(async (tx) => {
    if (toInsert.length > 0) {
      await tx.djPlaylistItem.createMany({
        data: toInsert.map((trackId, index) => ({
          playlistId: playlist.id,
          trackId,
          position: nextBasePosition + index
        })),
        skipDuplicates: true
      });

      await tx.djPlaylist.update({
        where: { id: playlist.id },
        data: { updatedAt: new Date() }
      });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: 'DJ_PLAYLIST_ITEMS_ADDED',
          entityType: 'DjPlaylist',
          entityId: playlist.id,
          details: {
            playlistName: playlist.name,
            addedCount: toInsert.length
          }
        }
      });
    }

    return tx.djPlaylist.findUnique({
      where: { id: playlist.id },
      include: PLAYLIST_INCLUDE
    });
  });

  return {
    playlist: formatDjPlaylist(updated),
    addedCount: toInsert.length
  };
}

export async function removeTrackFromPlaylist({ unitId, actorId, playlistId, trackId }) {
  const playlist = await prisma.djPlaylist.findFirst({
    where: { id: playlistId, unitId },
    select: { id: true, name: true }
  });

  if (!playlist) {
    throw { status: 404, message: 'Playlist não encontrada nesta unidade.' };
  }

  const updated = await prisma.$transaction(async (tx) => {
    const deleted = await tx.djPlaylistItem.deleteMany({
      where: { playlistId: playlist.id, trackId }
    });

    if (deleted.count === 0) {
      throw { status: 404, message: 'Música não encontrada nesta playlist.' };
    }

    const remaining = await tx.djPlaylistItem.findMany({
      where: { playlistId: playlist.id },
      orderBy: [{ position: 'asc' }, { addedAt: 'asc' }],
      select: { id: true }
    });

    for (let i = 0; i < remaining.length; i += 1) {
      await tx.djPlaylistItem.update({
        where: { id: remaining[i].id },
        data: { position: i }
      });
    }

    await tx.djPlaylist.update({
      where: { id: playlist.id },
      data: { updatedAt: new Date() }
    });

    await tx.auditEvent.create({
      data: {
        unitId,
        actorId,
        action: 'DJ_PLAYLIST_ITEM_REMOVED',
        entityType: 'DjPlaylist',
        entityId: playlist.id,
        details: { playlistName: playlist.name, trackId }
      }
    });

    return tx.djPlaylist.findUnique({
      where: { id: playlist.id },
      include: PLAYLIST_INCLUDE
    });
  });

  return formatDjPlaylist(updated);
}

export async function reorderPlaylistItems({ unitId, actorId, playlistId, payload }) {
  const parsed = reorderPlaylistItemsSchema.safeParse(payload);
  if (!parsed.success) {
    throw {
      status: 400,
      message: parsed.error.issues[0]?.message || 'Ordem de músicas inválida.'
    };
  }

  const orderedTrackIds = Array.from(new Set(parsed.data.orderedTrackIds));

  const playlist = await prisma.djPlaylist.findFirst({
    where: { id: playlistId, unitId },
    include: {
      items: { select: { trackId: true } }
    }
  });

  if (!playlist) {
    throw { status: 404, message: 'Playlist não encontrada nesta unidade.' };
  }

  const currentSet = new Set(playlist.items.map((i) => i.trackId));
  if (
    orderedTrackIds.length !== currentSet.size ||
    orderedTrackIds.some((id) => !currentSet.has(id))
  ) {
    throw {
      status: 400,
      message: 'A lista enviada não corresponde às músicas atuais da playlist. Atualize e tente novamente.'
    };
  }

  const updated = await prisma.$transaction(async (tx) => {
    for (let i = 0; i < orderedTrackIds.length; i += 1) {
      await tx.djPlaylistItem.update({
        where: {
          playlistId_trackId: {
            playlistId: playlist.id,
            trackId: orderedTrackIds[i]
          }
        },
        data: { position: i }
      });
    }

    await tx.djPlaylist.update({
      where: { id: playlist.id },
      data: { updatedAt: new Date() }
    });

    await tx.auditEvent.create({
      data: {
        unitId,
        actorId,
        action: 'DJ_PLAYLIST_REORDERED',
        entityType: 'DjPlaylist',
        entityId: playlist.id,
        details: { playlistName: playlist.name, totalItems: orderedTrackIds.length }
      }
    });

    return tx.djPlaylist.findUnique({
      where: { id: playlist.id },
      include: PLAYLIST_INCLUDE
    });
  });

  return formatDjPlaylist(updated);
}

export async function activateUnitPlaylist({ unitId, actorId, playlistId }) {
  const playlist = await prisma.djPlaylist.findFirst({
    where: { id: playlistId, unitId },
    include: PLAYLIST_INCLUDE
  });

  if (!playlist) {
    throw { status: 404, message: 'Playlist não encontrada nesta unidade.' };
  }

  if (!playlist.isActive) {
    throw { status: 400, message: 'Reative esta playlist antes de colocá-la em atividade.' };
  }

  const activeTracksCount = playlist.items.filter((i) => i.track?.status === 'ACTIVE').length;
  if (activeTracksCount === 0) {
    throw {
      status: 400,
      message: 'Adicione pelo menos uma música ativa nesta playlist antes de colocá-la em atividade.'
    };
  }

  await prisma.$transaction(async (tx) => {
    await tx.djPlaybackState.upsert({
      where: { unitId },
      update: {
        activePlaylistId: playlist.id,
        manualPlaylistId: playlist.id
      },
      create: {
        unitId,
        activePlaylistId: playlist.id,
        manualPlaylistId: playlist.id
      }
    });

    await tx.auditEvent.create({
      data: {
        unitId,
        actorId,
        action: 'DJ_PLAYLIST_ACTIVATED',
        entityType: 'DjPlaylist',
        entityId: playlist.id,
        details: { playlistName: playlist.name, activeTracksCount }
      }
    });
  });

  return {
    activePlaylistId: playlist.id,
    playlist: formatDjPlaylist(playlist)
  };
}

async function prepareCover(value, unitId) {
  if (!value) return null;
  const match = /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(value);
  if (!match) throw { status: 400, message: 'Imagem de capa inválida.' };
  const input = Buffer.from(match[1], 'base64');
  if (input.length > 5*1024*1024) throw { status: 413, message: 'Limite de 5 MB.' };
  const buffer = await processSiteImageBufferToWebp(input, { maxWidth: 720, quality: 78 });
  return uploadProcessedWebp({ buffer, unitId, folder: 'dj-playlists' });
}
async function replaceItems(tx, unitId, playlistId, ids) {
  if (ids === undefined) return;
  const unique = [...new Set(ids)];
  if (unique.length) {
    const found = await tx.djTrack.count({ where: { unitId, id: { in: unique } } });
    if (found !== unique.length) throw { status: 400, message: 'Uma ou mais faixas não pertencem ao acervo desta unidade.' };
  }
  const existing = await tx.djPlaylistItem.findMany({ where:{playlistId}, select:{trackId:true,position:true} });
  const removed = existing.filter(i=>!unique.includes(i.trackId)).map(i=>i.trackId);
  if(removed.length) await tx.djPlaylistItem.deleteMany({where:{playlistId,trackId:{in:removed}}});
  const added = unique.filter(id=>!existing.some(i=>i.trackId===id));
  const start = Math.max(-1,...existing.map(i=>i.position))+1;
  if(added.length) await tx.djPlaylistItem.createMany({data:added.map((trackId,index)=>({playlistId,trackId,position:start+index})),skipDuplicates:true});
}
