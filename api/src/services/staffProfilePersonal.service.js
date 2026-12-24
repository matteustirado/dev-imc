import { isStaffPortalRole } from '../utils/rbac.js';
const badRequest = message => Object.assign(new Error(message), { status: 400 });
export function canUsePersonalProfile(actor) {
  return Boolean(actor?.id && !['SYSTEM','CLIENT'].includes(actor.role) && !['SYSTEM','CLIENT'].includes(actor.effectiveRole));
}
function optionalText(value, label, maxLength) {
  if (value === null || value === '') return null;
  if (typeof value !== 'string' || /[\u0000-\u001f\u007f]/.test(value) || value.length > maxLength) {
    throw badRequest('Informe ' + label + ' válido.');
  }
  return value.trim() || null;
}
export function parsePersonalContactPatch(body, actor) {
  const patch = {};
  for (const [key, label, max] of [['personalEmail','um e-mail pessoal',254],['contactAddress','um endereço de contato',240]]) {
    if (!Object.hasOwn(body,key)) continue;
    if (!canUsePersonalProfile(actor)) throw Object.assign(new Error('Perfil pessoal indisponível para esta conta.'), {status:403});
    const value = optionalText(body[key],label,max);
    if (key === 'personalEmail' && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw badRequest('Informe um e-mail pessoal válido.');
    patch[key] = value;
  }
  return patch;
}
export function personalProfileData(staff,actor) {
  if (!canUsePersonalProfile(actor)) return null;
  const cpf = typeof staff?.cpf === 'string' ? staff.cpf.replace(/\D/g,'') : '';
  const birthDate = staff?.birthDate instanceof Date && Number.isFinite(staff.birthDate.getTime()) ? staff.birthDate.toISOString().slice(0,10) : '';
  return {
    cpfMasked: cpf.length === 11 ? '***.***.'+cpf.slice(6,9)+'-**' : '',
    birthDate,
    personalEmail: staff?.personalEmail || '',
    contactAddress: staff?.contactAddress || ''
  };
}

export async function loadOwnSiteRegistration(db, actor, userRecord) {
  if (!canUsePersonalProfile(actor) || !actor.unitId || actor.id !== userRecord?.id || actor.unitId !== userRecord.unitId) return null;
  if (!isStaffPortalRole(actor.role)) return { linked: false };
  // Only an existing, explicit mirror association is trusted; usernames and e-mail are never used to infer identity.
  const account = await db.clientAccount.findFirst({
    where: { mirrorStaffUserId: actor.id, unitId: actor.unitId },
    select: { username: true, fullName: true, email: true }
  });
  if (!account) return { linked: false };
  const synthetic = /@staff\.vortice\.local$|\+staff@vortice\.local$/i.test(account.email || '');
  return { linked: true, username: account.username, fullName: account.fullName, email: synthetic ? '' : account.email };
}
