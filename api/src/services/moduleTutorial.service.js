import { CARD_TUTORIAL_MODES, allowedCardTutorials } from './cardTutorialPolicy.js';
import { resolveEffectiveRole, resolveConsumptionProfile } from '../utils/rbac.js';

export const TUTORIAL_MODULE_KEYS = Object.freeze(['operacional','admin','marketing','compras','pessoas','bar_soft','bar_prep','staff_home','dj','dev']);
const modesByRole = Object.freeze({
  RECEPTION: ['operacional'],
  SUPERVISOR: ['operacional','admin'],
  ADMIN: ['operacional','admin','pessoas','compras','marketing','dj'],
  DEVELOPER: ['operacional','admin','pessoas','compras','marketing','dj','dev','bar_soft','bar_prep'],
  MARKETING: ['marketing'],
  PROCUREMENT: ['compras'],
  DJ: ['dj'],
  ATTENDANT: ['bar_soft'],
  BARMAN: ['bar_prep']
});
const select = { moduleKey: true, startedAt: true, finishedAt: true, disposition: true };
const fail = (status, message) => Object.assign(new Error(message), { status });

export function allowedTutorialModes(user) {
  if (!user?.id || !user.isActive) return [];
  const role = resolveEffectiveRole(user.role, user.position);
  if (role === 'NONE') return user.role === 'NONE' && user.limitedPortalAccess === true ? ['staff_home'] : [];
  if (role === 'CONSUMPTION') {
    const station = resolveConsumptionProfile(user.role, user.position).station;
    return [station === 'PREP' ? 'bar_prep' : 'bar_soft','staff_home'];
  }
  if (!Object.hasOwn(modesByRole, role)) return [];
  return [...modesByRole[role], 'staff_home'];
}

function assertMode(user, key) {
  if (!TUTORIAL_MODULE_KEYS.includes(key) && !Object.hasOwn(CARD_TUTORIAL_MODES,key)) throw fail(404, 'Tutorial desconhecido.');
  if (![...allowedTutorialModes(user), ...allowedCardTutorials(allowedTutorialModes(user), resolveEffectiveRole(user?.role,user?.position))].includes(key)) throw fail(403, 'Tutorial não disponível para seu perfil.');
}

export function createTutorialService(db) {
  const table = db.userModuleTutorial;
  const where = (user, moduleKey) => ({ userId_moduleKey: { userId: user.id, moduleKey } });
  async function claim(user, moduleKey) {
    assertMode(user, moduleKey);
    try {
      const record = await table.create({ data: { userId: user.id, moduleKey }, select });
      return { claimed: true, record };
    } catch (error) {
      if (error.code !== 'P2002') throw error;
      const record = await table.findUnique({ where: where(user, moduleKey), select });
      if (!record) throw error;
      return { claimed: false, record };
    }
  }
  return {
    async list(user) {
      const modes = allowedTutorialModes(user);
      if (!modes.length) return { modes: [], cards: [], records: [] };
      const cards = allowedCardTutorials(modes, resolveEffectiveRole(user?.role,user?.position));
      const records = await table.findMany({ where: { userId: user.id, moduleKey: { in: [...modes,...cards] } }, select });
      return { modes, cards, records };
    },
    claim,
    async replay(user, moduleKey) {
      if (Object.hasOwn(CARD_TUTORIAL_MODES,moduleKey)) {
        assertMode(user,moduleKey);
        return { replay:true, claimed:false, record:await table.findUnique({where:where(user,moduleKey),select}) };
      }
      const result = await claim(user, moduleKey);
      return { ...result, replay: true };
    },
    async finish(user, moduleKey, disposition) {
      assertMode(user, moduleKey);
      if (!['COMPLETED','SKIPPED'].includes(disposition)) throw fail(400, 'Resultado inválido.');
      await table.updateMany({
        where: { userId: user.id, moduleKey, finishedAt: null },
        data: { finishedAt: new Date(), disposition }
      });
      const record = await table.findUnique({ where: where(user, moduleKey), select });
      if (!record) throw fail(409, 'Tutorial ainda não iniciado.');
      return { record };
    }
  };
}
