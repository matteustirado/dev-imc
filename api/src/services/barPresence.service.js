import { hasRoleAccess } from '../utils/rbac.js';

export const BAR_PRESENCE_ROLES = ['ATTENDANT', 'BARMAN', 'RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER'];

export async function getUnitBarPresence(db, actor) {
  if (!actor) throw Object.assign(new Error('Sessão não autenticada.'), { status: 401 });
  if (!actor.unitId || !hasRoleAccess(actor, BAR_PRESENCE_ROLES)) {
    throw Object.assign(new Error('Permissão negada para esta ação.'), { status: 403 });
  }

  const count = await db.checkIn.count({
    where: { status: 'OPEN', shift: { unitId: actor.unitId } }
  });

  return { count };
}
