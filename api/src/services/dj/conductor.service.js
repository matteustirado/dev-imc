import prisma from '../../config/db.js';
import { effectiveDuration } from './trackTiming.js';
import { isPermanentClipFailure, matchesDisplayFailure, resumeOffsetSeconds } from './failurePolicy.js';
import { matchesPlayback, recordPlaybackSample, getPlaybackTimeline, getWatchdogDeadline } from './playbackClock.js';
import { broadcastPublicSiteUpdate } from '../publicEvents.service.js';
import { formatRioIsoTimestamp, getRioDateString } from '../../utils/siteDefaults.js';
import { getOrCreateDjSettings, formatDjSettings } from './settings.service.js';
import { refundJukeboxOrderItemInTx } from './jukeboxRefund.service.js';
import {
  getConnectedDisplayCount,
  hasConnectedDisplay,
  emitToAllDjClients,
  emitToDjControllers,
  emitDisplayPresence,
  emitConsumptionUpdated
} from './djNotifier.service.js';

const RIO_TIMEZONE = 'America/Sao_Paulo';
const DISPLAY_GRACE_PERIOD_MS = 15 * 1000;
const NOW_PLAYING_CACHE_TTL_MS = 5 * 1000;

const unitLocks = new Map();
const advanceTimers = new Map();
const displaySamples = new Map();
const graceTimers = new Map();
const offlinePausedTracks = new Map();
const nowPlayingCaches = new Map();

function withUnitLock(unitId, task) {
  const prev = unitLocks.get(unitId) || Promise.resolve();
  const next = prev.catch(() => {}).then(task);
  unitLocks.set(unitId, next);
  next.catch(() => {}).finally(() => {
    if (unitLocks.get(unitId) === next) {
      unitLocks.delete(unitId);
    }
  });
  return next;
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

function isTrackEligibleNow(track, now = new Date()) {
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

function formatTrackBrief(track) {
  if (!track) return null;
  return {
    id: track.id,
    youtubeId: track.youtubeId,
    youtubeUrl: track.youtubeUrl,
    title: track.title,
    artist: track.artist,
    thumbnailUrl: track.thumbnailUrl || null,
    durationSec: effectiveDuration(track),
    startSec: track.startSec ?? 0,
    endSec: track.endSec ?? null,
    status: track.status,
    loudnessDb:
      track.loudnessDb !== null && track.loudnessDb !== undefined
        ? Number(track.loudnessDb)
        : null,
    manualGainDb: 0,
    allowInJukebox: Boolean(track.allowInJukebox)
  };
}

function formatQueueEntry(entry) {
  if (!entry) return null;
  return {
    id: entry.id,
    trackId: entry.trackId,
    source: entry.source,
    status: entry.status,
    priority: entry.priority,
    requesterName: entry.requesterName || null,
    checkInId: entry.checkInId || null,
    note: entry.note || null,
    startedAt: entry.startedAt,
    finishedAt: entry.finishedAt,
    createdAt: entry.createdAt,
    track: formatTrackBrief(entry.track)
  };
}

const TRACK_SELECT = {
  id: true,
  youtubeId: true,
  youtubeUrl: true,
  title: true,
  artist: true,
  thumbnailUrl: true,
  durationSec: true,
  startSec: true,
  endSec: true,
  status: true,
  loudnessDb: true,
  manualGainDb: true,
  allowedWeekdays: true,
  startsOn: true,
  endsOn: true,
  allowInJukebox: true
};

const STATE_INCLUDE = {
  currentTrack: { select: TRACK_SELECT },
  nextTrack: { select: TRACK_SELECT },
  currentQueueItem: {
    include: {
      track: { select: TRACK_SELECT }
    }
  },
  activePlaylist: {
    select: { id: true, name: true, color: true, shuffle: true, isActive: true }
  },
  manualPlaylist: {
    select: { id: true, name: true, color: true, shuffle: true, isActive: true }
  }
};

function clearAdvanceTimer(unitId) {
  const existing = advanceTimers.get(unitId);
  if (existing) {
    clearTimeout(existing);
    advanceTimers.delete(unitId);
  }
}

function clearGraceTimer(unitId) {
  const existing = graceTimers.get(unitId);
  if (existing) {
    clearTimeout(existing);
    graceTimers.delete(unitId);
  }
}

export function invalidateNowPlayingCache(unitId = null) {
  if (unitId) {
    nowPlayingCaches.delete(unitId);
  } else {
    nowPlayingCaches.clear();
  }
  broadcastPublicSiteUpdate('now_playing');
}

async function getOrCreatePlaybackState(tx, unitId) {
  return tx.djPlaybackState.upsert({
    where: { unitId },
    update: {},
    create: { unitId },
    include: STATE_INCLUDE
  });
}

async function getEligiblePlaylistTracks(tx, unitId, playlistId, now = new Date()) {
  if (!playlistId) return { playlist: null, tracks: [] };

  const playlist = await tx.djPlaylist.findFirst({
    where: { id: playlistId, unitId, isActive: true },
    include: {
      items: {
        orderBy: [{ position: 'asc' }, { addedAt: 'asc' }],
        include: {
          track: { select: TRACK_SELECT }
        }
      }
    }
  });

  if (!playlist) return { playlist: null, tracks: [] };

  const tracks = playlist.items
    .map((item) => item.track)
    .filter((track) => isTrackEligibleNow(track, now));

  return { playlist, tracks };
}

function selectTrackFromPlaylist({ playlist, tracks, currentTrackId = null, excludeTrackIds = [] }) {
  if (!playlist || tracks.length === 0) return null;

  const excluded = new Set(excludeTrackIds.filter(Boolean));
  if (currentTrackId) excluded.add(currentTrackId);

  const candidates = tracks.filter(t => !excluded.has(t.id));
  const pool = candidates.length ? candidates : tracks.filter(t => !excludeTrackIds.includes(t.id));
  return pool[Math.floor(Math.random()*pool.length)] || null;
}

async function computeNextTrackInTx(tx, { unitId, currentTrackId, activePlaylistId, excludeTrackIds = [] }) {
  const now = new Date();

  const pendingQueue = await tx.djQueueItem.findMany({
    where: { unitId, status: 'PENDING' },
    include: { track: { select: TRACK_SELECT } },
    orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
    take: 15
  });

  const validQueued = pendingQueue.find(
    (item) =>
      !excludeTrackIds.includes(item.trackId) &&
      isTrackEligibleNow(item.track, now)
  );

  if (validQueued) {
    return {
      nextTrackId: validQueued.trackId,
      nextSource: validQueued.source,
      nextQueueItemId: validQueued.id
    };
  }

  if (!activePlaylistId) {
    return { nextTrackId: null, nextSource: null, nextQueueItemId: null };
  }

  const { playlist, tracks } = await getEligiblePlaylistTracks(tx, unitId, activePlaylistId, now);
  const picked = selectTrackFromPlaylist({
    playlist,
    tracks,
    currentTrackId,
    excludeTrackIds
  });

  return {
    nextTrackId: picked?.id || null,
    nextSource: picked ? 'PLAYLIST' : null,
    nextQueueItemId: null
  };
}

function scheduleAutoAdvance(unitId, state) {
  clearAdvanceTimer(unitId);

  if (state?.guestDj) {
    const end = new Date(state.guestDj.endsAt).getTime();
    const timer = setTimeout(() => { advanceTimers.delete(unitId); advancePlaybackInternal(unitId, { reason: 'GUEST_ENDED' }).catch(err => console.error('[DJ Guest Expiry]', err)); }, Math.max(100, end - Date.now()));
    timer.unref?.(); advanceTimers.set(unitId, timer); return;
  }
  if (!state?.isPlaying || !state?.currentTrack || !state?.startedAt) return;
  if (!hasConnectedDisplay(unitId)) return;

  const durationSec = Math.max(1, Number(state.currentTrack.durationSec || 0));
  const expectedTrackId = state.currentTrack.id;
  const expectedStartedAt = state.startedAt;
  const deadline = getWatchdogDeadline({ startedAt: expectedStartedAt, durationSec, sample: displaySamples.get(unitId), trackId: expectedTrackId });
  const remainingMs = Math.max(1000, deadline - Date.now());

  const timer = setTimeout(() => {
    advanceTimers.delete(unitId);
    advancePlaybackInternal(unitId, {
      reason: 'ENDED',
      expectedTrackId,
      expectedStartedAt
    }).catch((err) => {
      console.error('[DJ AutoAdvance Error]', err);
    });
  }, remainingMs);

  if (typeof timer.unref === 'function') {
    timer.unref();
  }

  advanceTimers.set(unitId, timer);
}

export async function buildConductorSnapshot(unitId, req = null) {
  const [settingsRecord, state, pendingQueue, recentHistory, guestDjs] = await Promise.all([
    getOrCreateDjSettings(unitId),
    prisma.djPlaybackState.upsert({
      where: { unitId },
      update: {},
      create: { unitId },
      include: STATE_INCLUDE
    }),
    prisma.djQueueItem.findMany({
      where: { unitId, status: 'PENDING' },
      include: { track: { select: TRACK_SELECT } },
      orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
      take: 50
    }),
    prisma.djQueueItem.findMany({
      where: {
        unitId,
        status: { in: ['PLAYED', 'SKIPPED', 'VETOED', 'FAILED'] }
      },
      include: { track: { select: TRACK_SELECT } },
      orderBy: [{ finishedAt: 'desc' }, { updatedAt: 'desc' }],
      take: 20
    }),
    prisma.djGuest.findMany({ where: { unitId }, select: { id: true, name: true }, orderBy: { name: 'asc' }, take: 500 })
  ]);

  const nowMs = Date.now();
  const timeline = state.currentTrack && state.startedAt ? getPlaybackTimeline(state.currentTrack, state.startedAt, displaySamples.get(unitId), nowMs) : null;
  const durationSec = timeline?.durationSec ?? effectiveDuration(state.currentTrack);
  const elapsedSec = state.isPlaying && timeline ? Math.floor(timeline.elapsedSec) : 0;
  const remainingSec = Math.max(0, durationSec - elapsedSec);

  const displayCount = getConnectedDisplayCount(unitId);
  const effectivePlaylist = state.manualPlaylist || state.activePlaylist || null;
  const topPending = pendingQueue[0] || null;
  const nextSource =
    topPending && state.nextTrackId === topPending.trackId
      ? topPending.source
      : state.nextTrack
        ? 'PLAYLIST'
        : null;

  return {
    serverNowMs: nowMs,
    muted: Boolean(state.muted),
    guestDjs,
    guestDj: state.guestDjName && state.guestDjEndsAt ? { name: state.guestDjName, endsAt: state.guestDjEndsAt.toISOString() } : null,
    settings: formatDjSettings(settingsRecord, req),
    displayCount,
    displayOnline: displayCount > 0,
    isPlaying: Boolean(state.isPlaying),
    startedAt: state.startedAt ? state.startedAt.toISOString() : null,
    elapsedSec,
    playbackPaused: Boolean(timeline?.paused),
    remainingSec,
    lastDisplayHeartbeatAt: state.lastDisplayHeartbeatAt
      ? state.lastDisplayHeartbeatAt.toISOString()
      : null,
    activePlaylist: effectivePlaylist
      ? {
          id: effectivePlaylist.id,
          name: effectivePlaylist.name,
          color: effectivePlaylist.color || '#3b82f6',
          shuffle: Boolean(effectivePlaylist.shuffle),
          isActive: Boolean(effectivePlaylist.isActive)
        }
      : null,
    currentSource: state.currentQueueItem?.source || (state.currentTrack ? 'PLAYLIST' : null),
    currentQueueItem: formatQueueEntry(state.currentQueueItem),
    currentTrack: state.currentTrack ? { ...formatTrackBrief(state.currentTrack), durationSec } : null,
    nextSource,
    nextTrack: formatTrackBrief(state.nextTrack),
    queue: pendingQueue.map(formatQueueEntry),
    recentHistory: recentHistory.map(formatQueueEntry)
  };
}

async function broadcastConductorState(unitId, sourceEvent = 'state_changed') {
  const snapshot = await buildConductorSnapshot(unitId);
  scheduleAutoAdvance(unitId, snapshot);
  invalidateNowPlayingCache(unitId);

  emitToAllDjClients(unitId, 'dj_playback_state_changed', {
    source: sourceEvent,
    state: snapshot
  });
  emitToAllDjClients(unitId, 'dj_queue_updated', {
    source: sourceEvent,
    queue: snapshot.queue
  });

  return snapshot;
}

async function advancePlaybackInternal(
  unitId,
  {
    reason = 'ENDED',
    expectedTrackId = null,
    expectedStartedAt = null,
    actorId = null,
    excludeTrackIds = [],
    forcePlaylistId = null, failedTrackUnavailable = false
  } = {}
) {
  return withUnitLock(unitId, async () => {
    const settings = await getOrCreateDjSettings(unitId);
    if (!settings.djEnabled) {
      if (reason === 'GUEST_ENDED') await prisma.djPlaybackState.updateMany({ where: {unitId, guestDjEndsAt: {lte:new Date()}}, data: {guestDjName:null,guestDjEndsAt:null} });
      clearAdvanceTimer(unitId);
      return buildConductorSnapshot(unitId);
    }

    const refundedCheckIns = [];

    const outcome = await prisma.$transaction(async (tx) => {
      const state = await getOrCreatePlaybackState(tx, unitId);

      if (state.guestDjEndsAt && state.guestDjEndsAt > new Date()) return { skippedAsStale: true };
      if (state.guestDjEndsAt) await tx.djPlaybackState.update({ where: { unitId }, data: { guestDjName: null, guestDjEndsAt: null } });
      if ((expectedTrackId && state.currentTrackId !== expectedTrackId) ||
          (expectedStartedAt && (!state.startedAt || new Date(state.startedAt).getTime() !== new Date(expectedStartedAt).getTime()))) {
        return { skippedAsStale: true };
      }

      const now = new Date();
      if(reason==='FAILED'&&!matchesDisplayFailure(state,{trackId:expectedTrackId,startedAt:expectedStartedAt}))return {skippedAsStale:true};
      let markedUnavailable=false;
      if(reason==='FAILED'&&failedTrackUnavailable&&expectedTrackId){
        const changed=await tx.djTrack.updateMany({where:{id:expectedTrackId,unitId,status:'ACTIVE'},data:{status:'UNAVAILABLE'}});
        markedUnavailable=changed.count>0;
      }

      if (state.currentQueueItem && forcePlaylistId && state.currentQueueItem.source === 'JUKEBOX') {
        await tx.djQueueItem.update({ where: {id:state.currentQueueItem.id}, data:{status:'PENDING',startedAt:null} });
      } else if (state.currentQueueItem) {
        const nextStatus =
          reason === 'SKIPPED'
            ? 'SKIPPED'
            : reason === 'FAILED'
              ? 'FAILED'
              : 'PLAYED';

        await tx.djQueueItem.update({
          where: { id: state.currentQueueItem.id },
          data: {
            status: nextStatus,
            finishedAt: now
          }
        });

        if (
          state.currentQueueItem.source === 'JUKEBOX' &&
          (nextStatus === 'SKIPPED' || nextStatus === 'FAILED')
        ) {
          const refundReason =
            nextStatus === 'FAILED'
              ? 'Estorno automático: vídeo indisponível no telão'
              : 'Estorno automático: pedido pulado pelo DJ';

          const refund = await refundJukeboxOrderItemInTx(tx, {
            unitId,
            queueItem: state.currentQueueItem,
            reason: refundReason,
            actorId
          });

          if (refund.refunded) {
            refundedCheckIns.push(refund.checkInId);
          }
        }
      }

      const effectivePlaylistId = forcePlaylistId || state.manualPlaylistId || state.activePlaylistId || null;
      let chosenTrack = null;
      let chosenQueueItemId = null;

      const pendingItems = await tx.djQueueItem.findMany({
        where: { unitId, status: 'PENDING' },
        include: { track: { select: TRACK_SELECT } },
        orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
        take: 25
      });

      for (const item of forcePlaylistId ? [] : pendingItems) {
        if (excludeTrackIds.includes(item.trackId) || !isTrackEligibleNow(item.track, now)) {
          await tx.djQueueItem.update({
            where: { id: item.id },
            data: { status: 'FAILED', finishedAt: now }
          });

          if (item.source === 'JUKEBOX') {
            const refund = await refundJukeboxOrderItemInTx(tx, {
              unitId,
              queueItem: item,
              reason: 'Estorno automático: faixa indisponível antes da reprodução',
              actorId
            });
            if (refund.refunded) {
              refundedCheckIns.push(refund.checkInId);
            }
          }
          continue;
        }

        await tx.djQueueItem.update({
          where: { id: item.id },
          data: { status: 'PLAYING', startedAt: now }
        });
        chosenTrack = item.track;
        chosenQueueItemId = item.id;
        break;
      }

      if (!chosenTrack && effectivePlaylistId) {
        const { playlist, tracks } = await getEligiblePlaylistTracks(tx, unitId, effectivePlaylistId, now);

        if (
          state.nextTrackId &&
          !excludeTrackIds.includes(state.nextTrackId) &&
          !forcePlaylistId
        ) {
          const preloaded = tracks.find((t) => t.id === state.nextTrackId);
          if (preloaded) {
            chosenTrack = preloaded;
          }
        }

        if (!chosenTrack) {
          chosenTrack = selectTrackFromPlaylist({
            playlist,
            tracks,
            currentTrackId: state.currentTrackId,
            excludeTrackIds
          });
        }
      }

      if (!chosenTrack) {
        await tx.djPlaybackState.update({
          where: { unitId },
          data: {
            currentTrackId: null,
            currentQueueItemId: null,
            nextTrackId: null,
            isPlaying: false,
            startedAt: null
          }
        });
        return { skippedAsStale: false, hasTrack: false, markedUnavailable };
      }

      await tx.djTrack.update({
        where: { id: chosenTrack.id },
        data: {
          playCount: { increment: 1 },
          lastPlayedAt: now
        }
      });

      const nextPlan = await computeNextTrackInTx(tx, {
        unitId,
        currentTrackId: chosenTrack.id,
        activePlaylistId: effectivePlaylistId,
        excludeTrackIds
      });

      await tx.djPlaybackState.update({
        where: { unitId },
        data: {
          currentTrackId: chosenTrack.id,
          currentQueueItemId: chosenQueueItemId,
          nextTrackId: nextPlan.nextTrackId,
          activePlaylistId: effectivePlaylistId,
          ...(forcePlaylistId ? { manualPlaylistId: forcePlaylistId } : {}),
          isPlaying: true,
          startedAt: now
        }
      });

      return { skippedAsStale: false, hasTrack: true, markedUnavailable };
    });

    if(outcome.markedUnavailable)emitToAllDjClients(unitId,'dj_tracks_updated',{action:'marked_unavailable',trackId:expectedTrackId});
    for (const checkInId of refundedCheckIns) {
      emitConsumptionUpdated(unitId, { source: 'dj_jukebox_refund', checkInId });
    }

    if (outcome.skippedAsStale) {
      const snapshot = await buildConductorSnapshot(unitId);
      scheduleAutoAdvance(unitId, snapshot);
      return snapshot;
    }

    return broadcastConductorState(unitId, `advance_${reason.toLowerCase()}`);
  });
}

export async function startPlayback({ unitId, actorId }) {
  offlinePausedTracks.delete(unitId);
  return withUnitLock(unitId, async () => {
    const settings = await getOrCreateDjSettings(unitId);
    if (!settings.djEnabled) {
      throw {
        status: 400,
        message: 'O Modo DJ está desativado nas configurações em Sistemas.'
      };
    }

    const currentState = await prisma.djPlaybackState.findUnique({
      where: { unitId },
      include: STATE_INCLUDE
    });

    if (currentState?.guestDjEndsAt > new Date()) throw { status: 409, message: 'DJ convidado em apresentação.' };
    if (currentState?.currentTrack && currentState.currentTrack.status === 'ACTIVE') {
      const effectivePlaylistId =
        currentState.manualPlaylistId || currentState.activePlaylistId || null;

      await prisma.$transaction(async (tx) => {
        const nextPlan = await computeNextTrackInTx(tx, {
          unitId,
          currentTrackId: currentState.currentTrackId,
          activePlaylistId: effectivePlaylistId
        });

        await tx.djPlaybackState.update({
          where: { unitId },
          data: {
            isPlaying: true,
            startedAt: currentState.isPlaying && currentState.startedAt ? currentState.startedAt : new Date(),
            nextTrackId: nextPlan.nextTrackId
          }
        });

        await tx.auditEvent.create({
          data: {
            unitId,
            actorId,
            action: 'DJ_PLAYBACK_RESUMED',
            entityType: 'DjPlaybackState',
            entityId: currentState.id
          }
        });
      });

      return broadcastConductorState(unitId, 'play');
    }

    return null;
  }).then(async (snapshot) => {
    if (snapshot) return snapshot;
    const advanced = await advancePlaybackInternal(unitId, { reason: 'ENDED', actorId });
    if (!advanced.currentTrack) {
      throw {
        status: 400,
        message: 'Nenhuma playlist em atividade ou faixa na fila para iniciar a reprodução.'
      };
    }
    return advanced;
  });
}

export async function pausePlayback({ unitId, actorId }) {
  offlinePausedTracks.delete(unitId);
  return withUnitLock(unitId, async () => {
    clearAdvanceTimer(unitId);

    const state = await prisma.$transaction(async (tx) => {
      const existing = await getOrCreatePlaybackState(tx, unitId);
      const updated = await tx.djPlaybackState.update({
        where: { unitId },
        data: { isPlaying: false }
      });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: 'DJ_PLAYBACK_PAUSED',
          entityType: 'DjPlaybackState',
          entityId: existing.id
        }
      });

      return updated;
    });

    if (!state) return buildConductorSnapshot(unitId);
    return broadcastConductorState(unitId, 'pause');
  });
}

export async function skipCurrentTrack({ unitId, actorId }) {
  return advancePlaybackInternal(unitId, {
    reason: 'SKIPPED',
    actorId
  });
}

export async function overrideQueueWithTrack({ unitId, actorId, trackId, playNow = false, note = null }) {
  const track = await prisma.djTrack.findFirst({
    where: { id: trackId, unitId }
  });

  if (!track) {
    throw { status: 404, message: 'Faixa não encontrada no acervo desta unidade.' };
  }

  if (!isTrackEligibleNow(track)) {
    throw { status: 400, message: 'Apenas faixas com status Ativa podem ser inseridas na fila.' };
  }

  await withUnitLock(unitId, async () => {
    await prisma.$transaction(async (tx) => {
      const topOverride = await tx.djQueueItem.findFirst({
        where: { unitId, status: 'PENDING', source: 'DJ_OVERRIDE' },
        orderBy: { priority: 'desc' },
        select: { priority: true }
      });

      const nextPriority = playNow
        ? (topOverride?.priority || 100) + 10
        : Math.max(100, (topOverride?.priority || 100) + 1);

      const created = await tx.djQueueItem.create({
        data: {
          unitId,
          trackId: track.id,
          source: 'DJ_OVERRIDE',
          status: 'PENDING',
          priority: nextPriority,
          requestedById: actorId,
          note: note ? String(note).trim().slice(0, 255) : null
        }
      });

      const state = await getOrCreatePlaybackState(tx, unitId);
      const effectivePlaylistId = state.manualPlaylistId || state.activePlaylistId || null;

      if (!playNow) {
        const nextPlan = await computeNextTrackInTx(tx, {
          unitId,
          currentTrackId: state.currentTrackId,
          activePlaylistId: effectivePlaylistId
        });

        await tx.djPlaybackState.update({
          where: { unitId },
          data: { nextTrackId: nextPlan.nextTrackId }
        });
      }

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: 'DJ_QUEUE_OVERRIDE_ADDED',
          entityType: 'DjQueueItem',
          entityId: created.id,
          details: { trackId: track.id, title: track.title, artist: track.artist, playNow }
        }
      });
    });
  });

  if (playNow) {
    return advancePlaybackInternal(unitId, { reason: 'SKIPPED', actorId });
  }

  return broadcastConductorState(unitId, 'queue_override');
}

export async function vetoQueueItem({ unitId, actorId, queueItemId, reason = null }) {
  return withUnitLock(unitId, async () => {
    let refundedCheckInId = null;

    await prisma.$transaction(async (tx) => {
      const queueItem = await tx.djQueueItem.findFirst({
        where: { id: queueItemId, unitId },
        include: { track: { select: { title: true, artist: true } } }
      });

      if (!queueItem) {
        throw { status: 404, message: 'Item da fila não encontrado.' };
      }

      if (queueItem.status !== 'PENDING') {
        throw { status: 409, message: 'Apenas itens aguardando na fila podem ser vetados.' };
      }

      const cleanReason =
        String(reason || '').trim().slice(0, 200) || 'Pedido vetado pelo DJ antes de tocar';

      await tx.djQueueItem.update({
        where: { id: queueItem.id },
        data: {
          status: 'VETOED',
          note: cleanReason,
          finishedAt: new Date()
        }
      });

      if (queueItem.source === 'JUKEBOX') {
        const refund = await refundJukeboxOrderItemInTx(tx, {
          unitId,
          queueItem,
          reason: cleanReason,
          actorId
        });
        if (refund.refunded) {
          refundedCheckInId = refund.checkInId;
        }
      }

      const state = await getOrCreatePlaybackState(tx, unitId);
      const effectivePlaylistId = state.manualPlaylistId || state.activePlaylistId || null;
      const nextPlan = await computeNextTrackInTx(tx, {
        unitId,
        currentTrackId: state.currentTrackId,
        activePlaylistId: effectivePlaylistId
      });

      await tx.djPlaybackState.update({
        where: { unitId },
        data: { nextTrackId: nextPlan.nextTrackId }
      });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: 'DJ_QUEUE_ITEM_VETOED',
          entityType: 'DjQueueItem',
          entityId: queueItem.id,
          details: {
            source: queueItem.source,
            title: queueItem.track?.title,
            artist: queueItem.track?.artist,
            reason: cleanReason
          }
        }
      });
    });

    if (refundedCheckInId) {
      emitConsumptionUpdated(unitId, { source: 'dj_jukebox_veto', checkInId: refundedCheckInId });
    }

    return broadcastConductorState(unitId, 'queue_vetoed');
  });
}

export async function switchActivePlaylist({ unitId, actorId, playlistId, playImmediately = false }) {
  const playlist = await prisma.djPlaylist.findFirst({
    where: { id: playlistId, unitId, isActive: true },
    include: {
      items: {
        include: { track: { select: TRACK_SELECT } }
      }
    }
  });

  if (!playlist) {
    throw { status: 404, message: 'Playlist não encontrada ou desativada.' };
  }

  const activeCount = playlist.items.filter((i) => isTrackEligibleNow(i.track)).length;
  if (activeCount === 0) {
    throw { status: 400, message: 'Adicione pelo menos uma música ativa nesta playlist antes de ativá-la.' };
  }

  await withUnitLock(unitId, async () => {
    await prisma.$transaction(async (tx) => {
      const state = await getOrCreatePlaybackState(tx, unitId);
      if (state.guestDjEndsAt > new Date()) throw { status: 409, message: 'Aguarde o encerramento do DJ convidado para trocar a playlist.' };
      const nextPlan = await computeNextTrackInTx(tx, {
        unitId,
        currentTrackId: state.currentTrackId,
        activePlaylistId: playlist.id
      });

      await tx.djPlaybackState.update({
        where: { unitId },
        data: {
          activePlaylistId: playlist.id,
          manualPlaylistId: playlist.id,
          nextTrackId: nextPlan.nextTrackId
        }
      });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: 'DJ_PLAYLIST_ACTIVATED',
          entityType: 'DjPlaylist',
          entityId: playlist.id,
          details: { playlistName: playlist.name, playImmediately }
        }
      });
    });
  });

  if (playImmediately) {
    return advancePlaybackInternal(unitId, {
      reason: 'SKIPPED',
      actorId,
      forcePlaylistId: playlist.id
    });
  }

  return broadcastConductorState(unitId, 'playlist_activated');
}

export async function syncNextTrackAfterExternalChange(unitId, sourceEvent = 'queue_synced') {
  return withUnitLock(unitId, async () => {
    await prisma.$transaction(async (tx) => {
      const state = await getOrCreatePlaybackState(tx, unitId);
      const effectivePlaylistId = state.manualPlaylistId || state.activePlaylistId || null;
      const nextPlan = await computeNextTrackInTx(tx, {
        unitId,
        currentTrackId: state.currentTrackId,
        activePlaylistId: effectivePlaylistId
      });

      await tx.djPlaybackState.update({
        where: { unitId },
        data: { nextTrackId: nextPlan.nextTrackId }
      });
    });

    return broadcastConductorState(unitId, sourceEvent);
  });
}

export async function handleDisplayConnected(unitId) {
  if (!unitId) return;
  clearGraceTimer(unitId);
  emitDisplayPresence(unitId);

  try {
    await prisma.djPlaybackState.upsert({
      where: { unitId },
      update: { lastDisplayHeartbeatAt: new Date() },
      create: { unitId, lastDisplayHeartbeatAt: new Date() }
    });

    const settings = await getOrCreateDjSettings(unitId);
    if (!settings.djEnabled) return;

    const snapshot = await buildConductorSnapshot(unitId);

    if (snapshot.guestDj) { scheduleAutoAdvance(unitId, snapshot); return; }
    if (snapshot.isPlaying && snapshot.currentTrack) {
      scheduleAutoAdvance(unitId, snapshot);
      invalidateNowPlayingCache(unitId);
      return;
    }

    const offline=offlinePausedTracks.get(unitId);
    if(offline&&snapshot.currentTrack?.id===offline.trackId){
      const resumed=await withUnitLock(unitId,async()=>{
        const state=await prisma.djPlaybackState.findUnique({where:{unitId},include:STATE_INCLUDE});
        if(!state||state.isPlaying||state.currentTrackId!==offline.trackId||!isTrackEligibleNow(state.currentTrack)||!hasConnectedDisplay(unitId))return false;
        const elapsed=resumeOffsetSeconds(state.currentTrack,displaySamples.get(unitId),offline.startedAt);
        await prisma.djPlaybackState.update({where:{unitId},data:{isPlaying:true,startedAt:new Date(Date.now()-elapsed*1000)}});
        displaySamples.delete(unitId);offlinePausedTracks.delete(unitId);
        await broadcastConductorState(unitId,'display_reconnected_resumed');
        return true;
      });
      if(resumed)return;
    }
    offlinePausedTracks.delete(unitId);
    if (snapshot.activePlaylist || snapshot.queue.length > 0) {
      await advancePlaybackInternal(unitId, { reason: 'ENDED' });
    }
  } catch (error) {
    console.error('[DJ Display Connected Error]', error);
  }
}

export function handleDisplayDisconnected(unitId) {
  if (!unitId) return;
  const remaining = emitDisplayPresence(unitId);
  if (remaining > 0) return;

  clearGraceTimer(unitId);

  const timer = setTimeout(() => {
    graceTimers.delete(unitId);
    if (hasConnectedDisplay(unitId)) return;

    withUnitLock(unitId, async () => {
      clearAdvanceTimer(unitId);
      const state=await prisma.djPlaybackState.findUnique({where:{unitId},select:{isPlaying:true,currentTrackId:true,startedAt:true}});
      if(state?.isPlaying&&state.currentTrackId)offlinePausedTracks.set(unitId,{trackId:state.currentTrackId,startedAt:state.startedAt});
      await prisma.djPlaybackState.updateMany({
        where: { unitId, isPlaying: true },
        data: { isPlaying: false }
      });
      await broadcastConductorState(unitId, 'display_offline_autopaused');
    }).catch((err) => {
      console.error('[DJ Display Grace Pause Error]', err);
    });
  }, DISPLAY_GRACE_PERIOD_MS);

  if (typeof timer.unref === 'function') {
    timer.unref();
  }

  graceTimers.set(unitId, timer);
}

export async function handleDisplayHeartbeat(unitId, req = null, sample = null) {
  clearGraceTimer(unitId);
  await prisma.djPlaybackState.upsert({
    where: { unitId },
    update: { lastDisplayHeartbeatAt: new Date() },
    create: { unitId, lastDisplayHeartbeatAt: new Date() }
  });
  if (sample) {
    const state = await prisma.djPlaybackState.findUnique({ where: { unitId }, select: { currentTrackId: true, startedAt: true, isPlaying: true } });
    if (state?.isPlaying && matchesPlayback(sample, state.currentTrackId, state.startedAt)) {
      displaySamples.set(unitId, recordPlaybackSample(displaySamples.get(unitId), sample, Date.now()));
    }
  }
  const snapshot = await buildConductorSnapshot(unitId, req);
  if (sample && matchesPlayback(sample, snapshot.currentTrack?.id, snapshot.startedAt)) {
    scheduleAutoAdvance(unitId, snapshot);
    invalidateNowPlayingCache(unitId);
    emitToDjControllers(unitId, 'dj_playback_state_changed', { source: 'display_clock', state: snapshot });
  }
  return snapshot;
}

export async function handleDisplayTrackEnded({ unitId, trackId, startedAt = null }) {
  return advancePlaybackInternal(unitId, {
    reason: 'ENDED',
    expectedTrackId: trackId || null,
    expectedStartedAt: startedAt
  });
}

export async function handleDisplayFailure({
  unitId,
  trackId,
  queueItemId = null,
  isPreload = false,
  startedAt = null,
  errorCode = null,
  errorMessage = null
}) {
  const cleanMsg = String(errorMessage || errorCode || 'Vídeo indisponível no player').slice(0, 200);

  const permanent=isPermanentClipFailure(errorCode,errorMessage);
  if (isPreload) {
    return withUnitLock(unitId, async () => {
      let refundedCheckInId = null;

      const handled=await prisma.$transaction(async (tx) => {
        const state=await getOrCreatePlaybackState(tx,unitId);
        if(!matchesDisplayFailure(state,{trackId,isPreload:true}))return false;
        if (trackId && permanent) {
          await tx.djTrack.updateMany({
            where: { id: trackId, unitId },
            data: { status: 'UNAVAILABLE' }
          });
        }

        const pendingTarget = queueItemId
          ? await tx.djQueueItem.findFirst({
              where: { id: queueItemId, trackId, unitId, status: 'PENDING' }
            })
          : trackId
            ? await tx.djQueueItem.findFirst({
                where: { trackId, unitId, status: 'PENDING' },
                orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }]
              })
            : null;

        if (pendingTarget) {
          await tx.djQueueItem.update({
            where: { id: pendingTarget.id },
            data: {
              status: 'FAILED',
              note: cleanMsg,
              finishedAt: new Date()
            }
          });

          if (pendingTarget.source === 'JUKEBOX') {
            const refund = await refundJukeboxOrderItemInTx(tx, {
              unitId,
              queueItem: pendingTarget,
              reason: `Estorno automático: ${cleanMsg}`
            });
            if (refund.refunded) {
              refundedCheckInId = refund.checkInId;
            }
          }
        }

        const effectivePlaylistId = state.manualPlaylistId || state.activePlaylistId || null;
        const nextPlan = await computeNextTrackInTx(tx, {
          unitId,
          currentTrackId: state.currentTrackId,
          activePlaylistId: effectivePlaylistId,
          excludeTrackIds: trackId ? [trackId] : []
        });

        await tx.djPlaybackState.update({
          where: { unitId },
          data: { nextTrackId: nextPlan.nextTrackId }
        });
        return true;
      });

      if(!handled)return buildConductorSnapshot(unitId);
      if (refundedCheckInId) {
        emitConsumptionUpdated(unitId, { source: 'dj_preload_failure', checkInId: refundedCheckInId });
      }

      if(permanent)emitToAllDjClients(unitId,'dj_tracks_updated',{action:'marked_unavailable',trackId});

      return broadcastConductorState(unitId, 'preload_failure_recovered');
    });
  }

  return advancePlaybackInternal(unitId,{
    reason:'FAILED',
    expectedTrackId:trackId||null,
    expectedStartedAt:startedAt,
    failedTrackUnavailable:permanent,
    excludeTrackIds:trackId?[trackId]:[]
  });
}

export async function reportTrackLoudness({ unitId, trackId, loudnessDb }) {
  const numeric = Number(loudnessDb);
  if (!Number.isFinite(numeric) || numeric < -40 || numeric > 20) {
    throw { status: 400, message: 'Valor de loudnessDb fora da faixa válida.' };
  }

  const rounded = Number(numeric.toFixed(2));
  const updated = await prisma.djTrack.updateMany({
    where: { id: trackId, unitId },
    data: { loudnessDb: rounded }
  });

  if (updated.count === 0) {
    throw { status: 404, message: 'Faixa não encontrada nesta unidade.' };
  }

  emitToDjControllers(unitId, 'dj_track_loudness_updated', {
    trackId,
    loudnessDb: rounded
  });

  return { trackId, loudnessDb: rounded };
}

export async function getPublicNowPlaying(unitId) {
  if (!unitId) {
    return {
      visible: false,
      isPlaying: false,
      track: null,
      updatedAt: formatRioIsoTimestamp()
    };
  }

  const nowMs = Date.now();
  const cached = nowPlayingCaches.get(unitId);
  if (cached && cached.expiresAt > nowMs) {
    return cached.payload;
  }

  const [siteConfig, djSettings, playback] = await Promise.all([
    prisma.siteConfig.findUnique({
      where: { unitId },
      select: { nowPlayingVisible: true }
    }),
    prisma.djSettings.findUnique({
      where: { unitId },
      select: { djEnabled: true }
    }),
    prisma.djPlaybackState.findUnique({
      where: { unitId },
      select: {
        isPlaying: true,
        startedAt: true,
        guestDjName: true,
        guestDjEndsAt: true,
        currentTrack: {
          select: {
            id: true,
            title: true,
            artist: true,
            thumbnailUrl: true,
            durationSec: true,
            startSec: true,
            endSec: true
          }
        }
      }
    })
  ]);

  const guest = playback?.guestDjEndsAt > new Date() && playback.guestDjName;
  const canDisplay =
    Boolean(siteConfig?.nowPlayingVisible) &&
    Boolean(djSettings?.djEnabled) &&
    (Boolean(guest) || (Boolean(playback?.isPlaying) && Boolean(playback?.currentTrack) && hasConnectedDisplay(unitId)));

  const timeline = playback?.currentTrack && playback.startedAt ? getPlaybackTimeline(playback.currentTrack, playback.startedAt, displaySamples.get(unitId), nowMs) : null;
  const payload = {
    visible: Boolean(siteConfig?.nowPlayingVisible),
    isPlaying: canDisplay,
    track: canDisplay
      ? guest ? { title: guest, artist: 'DJ ao vivo', thumbnailUrl: null, durationSec: 0, startedAt: null } : {
          title: playback.currentTrack.title,
          artist: playback.currentTrack.artist,
          thumbnailUrl: playback.currentTrack.thumbnailUrl || null,
          durationSec: timeline?.durationSec ?? effectiveDuration(playback.currentTrack),
          startedAt: playback.startedAt ? formatRioIsoTimestamp(timeline?.matched ? new Date(nowMs - timeline.elapsedSec * 1000) : playback.startedAt) : null
        }
      : null,
    updatedAt: formatRioIsoTimestamp()
  };

  nowPlayingCaches.set(unitId, {
    expiresAt: nowMs + NOW_PLAYING_CACHE_TTL_MS,
    payload
  });

  return payload;
}

export async function setConductorMute({ unitId, actorId, muted }) {
  return withUnitLock(unitId, async () => {
    await prisma.$transaction(async tx => {
      const state = await getOrCreatePlaybackState(tx, unitId);
      await tx.djPlaybackState.update({ where: { unitId }, data: { muted } });
      await tx.auditEvent.create({ data: { unitId, actorId, action: 'DJ_AUDIO_MUTE_CHANGED', entityType: 'DjPlaybackState', entityId: state.id, details: { muted } } });
    });
    return broadcastConductorState(unitId, 'mute_changed');
  });
}

export async function startGuestDj({ unitId, actorId, name, hours }) {
  return withUnitLock(unitId, async () => {
    const settings = await getOrCreateDjSettings(unitId);
    if (!settings.djEnabled) throw { status: 400, message: 'Modo DJ desativado.' };
    const normalized = name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');
    const endsAt = new Date(Date.now() + hours * 3600000);
    await prisma.$transaction(async tx => {
      const state = await getOrCreatePlaybackState(tx, unitId);
      const guest = await tx.djGuest.upsert({ where: { unitId_normalized: { unitId, normalized } }, update: {}, create: { unitId, name, normalized } });
      if (state.currentQueueItemId) await tx.djQueueItem.updateMany({ where: { id: state.currentQueueItemId, unitId, status: 'PLAYING' }, data: { status: 'PENDING', startedAt: null } });
      await tx.djPlaybackState.update({ where: { unitId }, data: { guestDjName: guest.name, guestDjEndsAt: endsAt, isPlaying: false, currentTrackId: null, currentQueueItemId: null, nextTrackId: null, startedAt: null } });
      await tx.auditEvent.create({ data: { unitId, actorId, action: 'DJ_GUEST_STARTED', entityType: 'DjPlaybackState', entityId: state.id, details: { name: guest.name, endsAt: endsAt.toISOString() } } });
    });
    return broadcastConductorState(unitId, 'guest_started');
  });
}

export async function restoreGuestDjTimers() {
  const states = await prisma.djPlaybackState.findMany({ where: { guestDjEndsAt: { not: null } }, select: { unitId: true } });
  for (const {unitId} of states) scheduleAutoAdvance(unitId, await buildConductorSnapshot(unitId));
}
