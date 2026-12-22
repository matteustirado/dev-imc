const OPEN_KINDS = new Set(['OPENED', 'REOPENED']);
const CLOSE_KINDS = new Set(['CHECKED_OUT', 'CANCELLED']);

function presenceIntervals(checkIn, now) {
  if (!['OPEN', 'CLOSED'].includes(checkIn.status)) return [];
  const events = (checkIn.checkInEventRecords ?? [])
    .filter((event) => OPEN_KINDS.has(event.kind) || CLOSE_KINDS.has(event.kind))
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

  if (!events.length) {
    const start = +new Date(checkIn.createdAt);
    const end = checkIn.checkoutAt ? +new Date(checkIn.checkoutAt) : now;
    return end > start ? [[start, end]] : [];
  }

  const intervals = [];
  let enteredAt = null;
  for (const event of events) {
    const at = +new Date(event.createdAt);
    if (at > now) break;
    if (OPEN_KINDS.has(event.kind)) {
      if (enteredAt === null) enteredAt = at;
    } else if (enteredAt !== null) {
      if (at > enteredAt) intervals.push([enteredAt, at]);
      enteredAt = null;
    }
  }
  if (enteredAt !== null) {
    const end = checkIn.status === 'CLOSED' && checkIn.checkoutAt
      ? Math.min(+new Date(checkIn.checkoutAt), now) : now;
    if (end > enteredAt) intervals.push([enteredAt, end]);
  }
  return intervals;
}

export function calculateHourlyAudience(checkIns, now = new Date(), startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate())) {
  const endNow = +now;
  const intervals = checkIns.flatMap((checkIn) => presenceIntervals(checkIn, endNow));
  const chartData = [];
  let peak = { hour: '00h', count: 0 };

  for (let h = 0; h < 24; h++) {
    const hour = String(h).padStart(2, '0') + 'h';
    const from = new Date(startOfDay);
    from.setHours(h, 0, 0, 0);
    const next = new Date(startOfDay);
    next.setHours(h + 1, 0, 0, 0);
    const to = Math.min(+next, endNow);
    const elapsed = to - +from;
    let personMs = 0;
    const changes = new Map();

    if (elapsed > 0) {
      for (const [entered, exited] of intervals) {
        const start = Math.max(entered, +from);
        const end = Math.min(exited, to);
        if (end <= start) continue;
        personMs += end - start;
        changes.set(start, (changes.get(start) ?? 0) + 1);
        changes.set(end, (changes.get(end) ?? 0) - 1);
      }

      let present = 0;
      for (const [, delta] of [...changes].sort(([a], [b]) => a - b)) {
        present += delta;
        if (present > peak.count) peak = { hour, count: present };
      }
    }

    chartData.push({ hour, today: elapsed > 0 ? Math.round(personMs / elapsed * 10) / 10 : 0 });
  }

  return { chartData, peak };
}
