export function validateTrackTiming(durationSec, startSec = 0, endSec = null) {
  if (!Number.isInteger(durationSec) || durationSec < 1 || !Number.isInteger(startSec) || startSec < 0 || startSec >= durationSec || (endSec !== null && (!Number.isInteger(endSec) || endSec <= startSec || endSec > durationSec))) {
    throw { status: 400, message: 'O início e o fim precisam estar dentro da duração da faixa.' };
  }
  return { startSec, endSec };
}

export function effectiveDuration(track) {
  if (!track) return 0;
  return Math.max(0, (track.endSec ?? track.durationSec ?? 0) - (track.startSec ?? 0));
}
