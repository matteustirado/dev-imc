export const ONLINE_MS = 18000;
export const QUEUE_MS = 90000;
export const CLAIM_MS = 45000;

export function printerAvailable(printer, now) {
  const seen = printer?.lastSeenAt?.getTime();
  return Boolean(printer?.enabled && printer?.ready && seen && Number(now) - seen <= ONLINE_MS);
}

export function choosePrinter(printers, browserId, mainId, now = new Date()) {
  const local = browserId && printers.find((printer) => printer.browserId === browserId && printerAvailable(printer, now));
  if (local) return { mode: 'local', printer: local };
  const main = mainId && printers.find((printer) => printer.id === mainId && printerAvailable(printer, now));
  return main ? { mode: 'main', printer: main } : { mode: 'offline', printer: null };
}

export function printState(job, now = new Date()) {
  if (job.status === 'QUEUED' && Number(now) >= Number(job.expiresAt)) return 'EXPIRED';
  if (job.status === 'CLAIMED' && Number(now) - Number(job.claimedAt) >= CLAIM_MS) return 'UNKNOWN';
  return job.status;
}

export async function claimOne(db, stationId, now = new Date()) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const candidate = await db.directPrintJob.findFirst({
      where: { stationId, status: 'QUEUED', expiresAt: { gt: now } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }]
    });
    if (!candidate?.payload) return null;
    const result = await db.directPrintJob.updateMany({
      where: { id: candidate.id, stationId, status: 'QUEUED', expiresAt: { gt: now }, station: { enabled: true } },
      data: { status: 'CLAIMED', claimedAt: now, payload: null }
    });
    if (result.count === 1) return candidate;
  }
  return null;
}
