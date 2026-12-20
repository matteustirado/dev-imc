export function cashAuditWhere(unitId, start, end) {
  const period = { gte: start, lte: end };

  return {
    unitId,
    OR: [
      { status: 'CLOSED', closedAt: period },
      { status: 'OPEN', openedAt: period }
    ]
  };
}
