const OPEN_KINDS = new Set(['OPENED', 'REOPENED']);
const CLOSE_KINDS = new Set(['CHECKED_OUT', 'CANCELLED']);

export function presenceIntervals(checkIn, now) {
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

export function audienceWindowStart(now = new Date()) {
  const start = new Date(now);
  start.setMinutes(0, 0, 0);
  start.setHours(start.getHours() - 23);
  return start;
}

export function calculateHourlyAudience(checkIns, now = new Date(), windowStart = audienceWindowStart(now)) {
  const endNow = +now;
  const intervals = checkIns.flatMap((checkIn) => presenceIntervals(checkIn, endNow));
  const chartData = [];
  let peak = { hour: String(windowStart.getHours()).padStart(2, '0') + 'h', count: 0 };

  for (let h = 0; h < 24; h++) {
    const from = new Date(windowStart);
    from.setHours(windowStart.getHours() + h, 0, 0, 0);
    const hour = String(from.getHours()).padStart(2, '0') + 'h';
    const next = new Date(from);
    next.setHours(from.getHours() + 1);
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

export function audienceForecastDates(now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const lastWeek = new Date(today);
  lastWeek.setDate(lastWeek.getDate() - 7);
  return { today, yesterday, lastWeek };
}

function observedHour(day, hour, shifts, value) {
  if (value > 0) return true;
  const start = new Date(day);
  start.setHours(hour, 0, 0, 0);
  const end = new Date(start);
  end.setHours(hour + 1);
  return shifts.some((shift) =>
    +new Date(shift.openedAt) < +end &&
    (!shift.closedAt || +new Date(shift.closedAt) > +start)
  );
}

function historicalDay(checkIns, day) {
  const end = new Date(day);
  end.setDate(end.getDate() + 1);
  return calculateHourlyAudience(checkIns, end, day).chartData;
}

export function calculateAudienceForecast(checkIns, shifts, now = new Date()) {
  const { today, yesterday, lastWeek } = audienceForecastDates(now);
  const actual = calculateHourlyAudience(checkIns, now, today);
  const previous = historicalDay(checkIns, yesterday);
  const weekly = historicalDay(checkIns, lastWeek);

  const chartData = actual.chartData.map((bucket, hour) => {
    if (hour <= now.getHours()) return { ...bucket, kind: 'actual' };

    if (observedHour(lastWeek, hour, shifts, weekly[hour].today)) {
      return { ...bucket, today: weekly[hour].today, kind: 'forecast', source: 'lastWeek' };
    }

    if (observedHour(yesterday, hour, shifts, previous[hour].today)) {
      return { ...bucket, today: previous[hour].today, kind: 'forecast', source: 'yesterday' };
    }

    return { ...bucket, today: null, kind: 'unknown' };
  });

  return { chartData, peak: actual.peak };
}
