import { noActiveBlockWhere } from '../services/clientBlockValidity.service.js';
import { getActiveLockerHold } from '../services/lockerHold.service.js';
import prisma from '../config/db.js';
import { resolveAdmissionPricing } from '../services/pricing.service.js';

function mapEventToHistoryItem(ev) {
  const isOut = ev.kind === 'CHECKED_OUT';
  const isReturn = ev.kind === 'REOPENED';

  return {
    id: ev.id,
    kind: ev.kind,
    type: isOut ? 'out' : isReturn ? 'return' : 'in',
    label: isOut ? 'SAÍDA' : isReturn ? 'RETORNO' : 'ENTRADA',
    name: ev.checkIn?.player?.nickname || 'Cliente',
    comanda: ev.checkIn?.comandaCode || '-',
    lockerNumber: ev.locker?.number || ev.checkIn?.locker?.number || null,
    time: new Date(ev.createdAt).toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit'
    }),
    createdAt: ev.createdAt
  };
}

export const getOperationalSummary = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    const [
      pricingData,
      activeShift,
      openShiftsCount,
      activeCheckInsCount,
      eligibleReturnsCount,
      availableWristbandsCount,
      tiers,
      lockers,
      todayCheckIns,
      recentEvents
    ] = await Promise.all([
      resolveAdmissionPricing(unitId, now),
      prisma.shift.findFirst({
        where: { unitId, openedById: actorId, status: 'OPEN' },
        orderBy: { openedAt: 'desc' },
        select: { id: true, openedAt: true }
      }),
      prisma.shift.count({
        where: { unitId, status: 'OPEN' }
      }),
      prisma.checkIn.count({
        where: { status: 'OPEN', shift: { unitId } }
      }),
      prisma.checkIn.count({
        where: {
          status: 'CLOSED',
          returnUntil: { gt: now },
          shift: { unitId },
          player: noActiveBlockWhere(now),
          OR: [{ clientAccountId: null }, { clientAccount: noActiveBlockWhere(now) }]
        }
      }),
      prisma.wristband.count({
        where: { unitId, status: 'AVAILABLE' }
      }),
      prisma.lockerTier.findMany({
        where: { unitId },
        orderBy: { price: 'asc' }
      }),
      prisma.locker.findMany({
        where: { unitId },
        select: { id: true, tierId: true, status: true, holdUntil: true }
      }),
      prisma.checkIn.findMany({
        where: {
          shift: { unitId },
          status: { not: 'CANCELLED' },
          createdAt: { lte: endOfDay },
          OR: [
            { checkoutAt: null },
            { checkoutAt: { gte: startOfDay } }
          ]
        },
        select: {
          id: true,
          createdAt: true,
          checkoutAt: true,
          status: true
        }
      }),
      prisma.checkInEvent.findMany({
        where: {
          kind: { in: ['OPENED', 'REOPENED', 'CHECKED_OUT'] },
          checkIn: { shift: { unitId } }
        },
        include: {
          checkIn: {
            select: {
              comandaCode: true,
              player: { select: { nickname: true } },
              locker: { select: { number: true } }
            }
          },
          locker: { select: { number: true } }
        },
        orderBy: { createdAt: 'desc' },
        take: 6
      })
    ]);

    const pricing = {
      entryPrice: pricingData.entryPrice,
      priceRuleLabel: pricingData.priceRuleLabel,
      nfcEnabled: pricingData.nfcEnabled,
      returnsEnabled: pricingData.returnsEnabled
    };

    const shiftCheckoutsCount = activeShift
      ? await prisma.checkoutAccount.count({
          where: { checkout: { shiftId: activeShift.id } }
        })
      : 0;

    const lockersByTier = tiers.map((tier) => {
      const tierLockers = lockers.filter((l) => l.tierId === tier.id);
      const occupied = tierLockers.filter((l) => l.status === 'IN_USE').length;
      const available = tierLockers.filter((l) => l.status === 'AVAILABLE' && !getActiveLockerHold(l, now)).length;
      const reserved = tierLockers.filter((l) => getActiveLockerHold(l, now)).length;
      const maintenance = tierLockers.filter((l) => l.status === 'MAINTENANCE').length;

      return {
        id: tier.id,
        name: tier.name,
        label: `Tam. ${tier.name}`,
        occupied,
        available,
        reserved,
        maintenance,
        total: tierLockers.length
      };
    });

    const totalAvailableLockers = lockers.filter((l) => l.status === 'AVAILABLE' && !getActiveLockerHold(l, now)).length;

    const chartData = [];
    let peak = { hour: '00h', count: 0 };

    for (let h = 0; h < 24; h++) {
      const hourLabel = `${String(h).padStart(2, '0')}h`;
      const hourStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, 0, 0, 0);
      const hourEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, 59, 59, 999);

      let count = 0;
      if (hourStart <= now) {
        const effectiveEnd = hourEnd > now ? now : hourEnd;
        for (const ci of todayCheckIns) {
          const enteredAt = new Date(ci.createdAt);
          const leftAt = ci.checkoutAt ? new Date(ci.checkoutAt) : null;
          if (enteredAt <= effectiveEnd && (!leftAt || leftAt >= hourStart)) {
            count += 1;
          }
        }
      }

      chartData.push({ hour: hourLabel, today: count });
      if (count > peak.count) {
        peak = { hour: hourLabel, count };
      }
    }

    return res.json({
      shift: activeShift
        ? {
            id: activeShift.id,
            shortCode: activeShift.id.slice(0, 8).toUpperCase(),
            openedAt: activeShift.openedAt
          }
        : null,
      openShiftsCount,
      pricing,
      metrics: {
        activeCheckInsCount,
        shiftCheckoutsCount,
        eligibleReturnsCount: pricing.returnsEnabled ? eligibleReturnsCount : 0,
        availableWristbandsCount,
        totalAvailableLockers,
        totalLockers: lockers.length
      },
      lockersByTier,
      chartData,
      peak,
      recentHistory: recentEvents.map(mapEventToHistoryItem)
    });
  } catch (error) {
    console.error('Erro ao carregar resumo operacional:', error);
    return res.status(500).json({ error: 'Erro interno ao carregar resumo operacional.' });
  }
};

export const getOperationalHistory = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const filter = String(req.query.filter || 'ALL').toUpperCase();
    const search = String(req.query.search || '').trim();
    const limit = Math.min(200, Math.max(10, parseInt(req.query.limit, 10) || 100));

    let kindFilter = ['OPENED', 'REOPENED', 'CHECKED_OUT'];
    if (filter === 'IN') kindFilter = ['OPENED', 'REOPENED'];
    else if (filter === 'OUT') kindFilter = ['CHECKED_OUT'];

    const where = {
      kind: { in: kindFilter },
      checkIn: {
        shift: { unitId },
        ...(search
          ? {
              OR: [
                { comandaCode: { contains: search } },
                { player: { nickname: { contains: search } } },
                { wristband: { number: { contains: search } } },
                { locker: { number: { contains: search } } }
              ]
            }
          : {})
      }
    };

    const [events, total] = await Promise.all([
      prisma.checkInEvent.findMany({
        where,
        include: {
          checkIn: {
            select: {
              comandaCode: true,
              player: { select: { nickname: true } },
              locker: { select: { number: true } }
            }
          },
          locker: { select: { number: true } }
        },
        orderBy: { createdAt: 'desc' },
        take: limit
      }),
      prisma.checkInEvent.count({ where })
    ]);

    return res.json({
      total,
      events: events.map(mapEventToHistoryItem)
    });
  } catch (error) {
    console.error('Erro ao buscar histórico operacional:', error);
    return res.status(500).json({ error: 'Erro interno ao carregar histórico de movimentação.' });
  }
};