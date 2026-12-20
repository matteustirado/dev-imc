export async function claimAvailableLocker(tx, { unitId, candidates }) {
  for (const locker of candidates) {
    const claimed = await tx.locker.updateMany({
      where: { id: locker.id, unitId, status: 'AVAILABLE' },
      data: { status: 'IN_USE' }
    });
    if (claimed.count === 1) return locker;
  }

  const message = candidates.length === 1
    ? `O armário #${candidates[0].number} já foi ocupado ou está indisponível.`
    : 'Não há armários disponíveis neste tamanho no momento.';
  throw { status: 409, message };
}

export async function claimCheckInReturn(tx, { checkIn, now, data }) {
  const claimed = await tx.checkIn.updateMany({
    where: {
      id: checkIn.id,
      status: 'CLOSED',
      checkoutAt: checkIn.checkoutAt,
      returnUntil: { equals: checkIn.returnUntil, gt: now }
    },
    data
  });

  if (claimed.count !== 1) {
    throw { status: 409, message: 'Esta comanda já foi reaberta ou o prazo de retorno expirou.' };
  }
}
