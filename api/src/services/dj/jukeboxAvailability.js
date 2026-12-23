export const remainingWaitMinutes = (untilMs, nowMs) => Math.max(1, Math.ceil((untilMs - nowMs) / 60000));

export function quotaRetryAt(rows, max, windowMs) {
  if (rows.length < max) return null;
  return new Date(rows[rows.length - max].createdAt).getTime() + windowMs;
}

export function rememberCooldown(reasons, until, key, reason, expiry) {
  if (reasons.has(key) && (!until.has(key) || reasons.get(key) !== reason)) return;
  reasons.set(key, reason);
  until.set(key, Math.max(until.get(key) || 0, expiry));
}

export function artistKeys(raw) {
  return [...new Set(
    String(raw || '').split(',')
      .map((name) => name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase())
      .filter(Boolean)
  )];
}

function rememberArtists(reasons, until, raw, expiry = null) {
  for (const key of artistKeys(raw)) {
    if (expiry === null) {
      reasons.set(key, 'ARTIST_COOLDOWN');
      until.delete(key);
    } else {
      rememberCooldown(reasons, until, key, 'ARTIST_COOLDOWN', expiry);
    }
  }
}

export function resolveArtistBlock(raw, reasons, until) {
  let latest = null;
  for (const key of artistKeys(raw)) {
    const reason = reasons.get(key);
    if (!reason) continue;
    const expiry = until.get(key) ?? null;
    if (expiry === null) return { reason, untilMs: null };
    if (latest === null || expiry > latest.untilMs) latest = { reason, untilMs: expiry };
  }
  return latest;
}

export function resolveTrackBlock(track, cooldowns) {
  const trackReason = cooldowns.blockedTrackReasons.get(track.id);
  const trackBlock = trackReason
    ? { reason: trackReason, untilMs: cooldowns.blockedTrackUntil.get(track.id) ?? null }
    : null;
  const artistBlock = resolveArtistBlock(track.artist, cooldowns.blockedArtistReasons, cooldowns.blockedArtistUntil);
  if (!trackBlock) return artistBlock;
  if (!artistBlock || trackBlock.untilMs === null) return trackBlock;
  if (artistBlock.untilMs === null || artistBlock.untilMs > trackBlock.untilMs) return artistBlock;
  return trackBlock;
}

export function buildCooldownSets(
  { playback, pendingQueue, recentQueue, recentlyPlayedTracks },
  { trackCooldownMs, artistCooldownMs, nowMs }
) {
  const trackCutoff = trackCooldownMs > 0 ? new Date(nowMs - trackCooldownMs) : null;
  const artistCutoff = artistCooldownMs > 0 ? new Date(nowMs - artistCooldownMs) : null;
  const blockedTrackReasons = new Map();
  const blockedArtistReasons = new Map();
  const blockedTrackUntil = new Map();
  const blockedArtistUntil = new Map();

  if (playback?.isPlaying && playback.currentTrackId) {
    blockedTrackReasons.set(playback.currentTrackId, 'PLAYING_NOW');
    if (artistCutoff) rememberArtists(blockedArtistReasons, blockedArtistUntil, playback.currentTrack?.artist);
  }

  for (const item of pendingQueue) {
    if (!blockedTrackReasons.has(item.trackId)) {
      blockedTrackReasons.set(item.trackId, 'IN_QUEUE');
    }
    if (artistCutoff) rememberArtists(blockedArtistReasons, blockedArtistUntil, item.track?.artist);
  }

  for (const item of recentQueue) {
    const refTime = item.startedAt || item.createdAt;
    if (trackCutoff && refTime >= trackCutoff) {
      rememberCooldown(blockedTrackReasons, blockedTrackUntil, item.trackId, 'TRACK_COOLDOWN', refTime.getTime() + trackCooldownMs);
    }
    if (artistCutoff && refTime >= artistCutoff) {
      rememberArtists(blockedArtistReasons, blockedArtistUntil, item.track?.artist, refTime.getTime() + artistCooldownMs);
    }
  }

  for (const track of recentlyPlayedTracks) {
    if (trackCutoff && track.lastPlayedAt >= trackCutoff) {
      rememberCooldown(blockedTrackReasons, blockedTrackUntil, track.id, 'TRACK_COOLDOWN', track.lastPlayedAt.getTime() + trackCooldownMs);
    }
    if (artistCutoff && track.lastPlayedAt >= artistCutoff) {
      rememberArtists(blockedArtistReasons, blockedArtistUntil, track.artist, track.lastPlayedAt.getTime() + artistCooldownMs);
    }
  }

  return { blockedTrackReasons, blockedArtistReasons, blockedTrackUntil, blockedArtistUntil };
}
