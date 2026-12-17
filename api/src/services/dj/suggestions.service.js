import { z } from 'zod';
import prisma from '../../config/db.js';

export const updateSuggestionStatusSchema = z.object({
  status: z.enum(['NEW', 'ADDED', 'DISMISSED'])
});

export async function listUnitSuggestions({ unitId, status = null }) {
  const where = { unitId };
  if (status && ['NEW', 'ADDED', 'DISMISSED'].includes(status)) {
    where.status = status;
  }

  const [suggestions, allStatuses] = await Promise.all([
    prisma.djSuggestion.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }],
      take: 300
    }),
    prisma.djSuggestion.groupBy({
      by: ['status'],
      where: { unitId },
      _count: { status: true }
    })
  ]);

  const counts = { total: 0, NEW: 0, ADDED: 0, DISMISSED: 0 };
  for (const row of allStatuses) {
    const qty = row._count?.status || 0;
    counts[row.status] = qty;
    counts.total += qty;
  }

  return { suggestions, counts };
}

export async function updateUnitSuggestionStatus({ unitId, actorId, suggestionId, payload }) {
  const parsed = updateSuggestionStatusSchema.safeParse(payload);
  if (!parsed.success) {
    throw { status: 400, message: 'Status de sugestão inválido.' };
  }

  const existing = await prisma.djSuggestion.findFirst({
    where: { id: suggestionId, unitId }
  });

  if (!existing) {
    throw { status: 404, message: 'Sugestão não encontrada nesta unidade.' };
  }

  const updated = await prisma.$transaction(async (tx) => {
    const record = await tx.djSuggestion.update({
      where: { id: existing.id },
      data: { status: parsed.data.status }
    });

    await tx.auditEvent.create({
      data: {
        unitId,
        actorId,
        action: 'DJ_SUGGESTION_UPDATED',
        entityType: 'DjSuggestion',
        entityId: record.id,
        details: { status: record.status, artist: record.artist, title: record.title }
      }
    });

    return record;
  });

  return updated;
}

export async function deleteUnitSuggestion({ unitId, actorId, suggestionId }) {
  const existing = await prisma.djSuggestion.findFirst({
    where: { id: suggestionId, unitId }
  });

  if (!existing) {
    throw { status: 404, message: 'Sugestão não encontrada nesta unidade.' };
  }

  await prisma.$transaction(async (tx) => {
    await tx.djSuggestion.delete({ where: { id: existing.id } });
    await tx.auditEvent.create({
      data: {
        unitId,
        actorId,
        action: 'DJ_SUGGESTION_DELETED',
        entityType: 'DjSuggestion',
        entityId: existing.id,
        details: { artist: existing.artist, title: existing.title }
      }
    });
  });

  return { id: existing.id };
}
