export function projectPricingVisibility(pricing, settings, { publicView = false } = {}) {
  const visible = settings?.publicPricingVisible === true;
  if (settings?.singlePriceEnabled === true) {
    const price = Number(settings.basePrice);
    return { mode: "single", visible, holidays: [], groups: [{ id: "single", slots: [{ id: "all", price: publicView && !visible ? null : price }] }] };
  }
  return {
    ...pricing,
    mode: "scheduled",
    visible,
    groups: pricing.groups.map(group => ({
      ...group,
      slots: group.slots.map(slot => ({ ...slot, price: publicView && !visible ? null : slot.price }))
    }))
  };
}
// The public-price switch must never touch the admission pricing engine or price rules.
export async function updatePublicPricingVisibility(tx, { unitId, actorId, visible }) {
  if (typeof visible !== 'boolean') {
    const error = new Error('Informe uma visibilidade válida.');
    error.status = 400;
    throw error;
  }
  const existing = await tx.unitSettings.findUnique({
    where: { unitId }, select: { id: true, publicPricingVisible: true }
  });
  if (!existing) {
    const error = new Error('Configurações da unidade não encontradas.');
    error.status = 404;
    throw error;
  }
  if (existing.publicPricingVisible === visible) return visible;
  const result = await tx.unitSettings.updateMany({
    where: { unitId, publicPricingVisible: existing.publicPricingVisible },
    data: { publicPricingVisible: visible }
  });
  if (result.count !== 1) {
    const error = new Error('A visibilidade foi alterada por outro gestor. Atualize e tente novamente.');
    error.status = 409;
    throw error;
  }
  await tx.auditEvent.create({
    data: {
      unitId, actorId, action: 'PUBLIC_PRICING_VISIBILITY_CHANGED',
      entityType: 'UnitSettings', entityId: existing.id,
      details: { previous: existing.publicPricingVisible, visible }
    }
  });
  return visible;
}
