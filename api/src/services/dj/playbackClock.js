export const WATCHDOG_GRACE_MS = 45000;
export const PROGRESS_GRACE_MS = 35000;

export function matchesPlayback(sample, trackId, startedAt) {
  return Boolean(sample && trackId && startedAt && sample.trackId === trackId && new Date(sample.startedAt).getTime() === new Date(startedAt).getTime());
}

export function recordPlaybackSample(previous, sample, now) {
  const progressed = !matchesPlayback(previous, sample.trackId, sample.startedAt) || sample.currentTime > previous.currentTime + .15;
  return { ...sample, receivedAt: now, lastProgressAt: progressed ? now : previous.lastProgressAt };
}

export function getPlaybackTimeline(track, startedAt, sample, now) {
  const start = Number(track?.startSec || 0);
  const matched = matchesPlayback(sample, track?.id, startedAt) && now - sample.receivedAt <= PROGRESS_GRACE_MS;
  const mediaEnd = matched ? Math.min(track.endSec ?? sample.duration, sample.duration) : (track.endSec ?? track.durationSec);
  const durationSec = Math.max(0, Number(mediaEnd || 0) - start);
  const wall = Math.max(0, (now - new Date(startedAt).getTime()) / 1000);
  const elapsed = matched ? sample.currentTime - start + (sample.paused ? 0 : Math.max(0, (now - sample.receivedAt) / 1000)) : wall;
  return { durationSec, elapsedSec: Math.min(durationSec, Math.max(0, elapsed)), paused: matched && sample.paused, matched };
}

export function getWatchdogDeadline({ startedAt, durationSec, sample, trackId }) {
  const nominal = new Date(startedAt).getTime() + Math.max(1, durationSec) * 1000 + WATCHDOG_GRACE_MS;
  const progress = matchesPlayback(sample, trackId, startedAt) ? sample.lastProgressAt + PROGRESS_GRACE_MS : 0;
  return Math.max(nominal, progress);
}
