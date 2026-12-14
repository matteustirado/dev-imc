export const ROLE_LEVELS = {
  CLIENT: 0,
  NONE: 1,
  CONSUMPTION: 2,
  ATTENDANT: 2,
  BARMAN: 2,
  RECEPTION: 3,
  SUPERVISOR: 4,
  MARKETING: 5,
  ADMIN: 6,
  DEVELOPER: 7
};

export const ROLE_LABELS = {
  CLIENT: 'Cliente',
  NONE: 'Sem Sistema',
  CONSUMPTION: 'Consumo',
  ATTENDANT: 'Consumo',
  BARMAN: 'Consumo',
  RECEPTION: 'Recepção',
  SUPERVISOR: 'Supervisão',
  MARKETING: 'Marketing',
  ADMIN: 'Gerência',
  DEVELOPER: 'DEV'
};

export const CONSUMPTION_POSITIONS = {
  ATTENDANT: 'Atendente',
  BARMAN: 'Barman',
  BAR_CHIEF: 'Chefe de Bar'
};

export function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export function resolveConsumptionProfile(role, position) {
  if (role === 'ATTENDANT') {
    return { station: 'SOFT', isBarChief: false, canonicalPosition: CONSUMPTION_POSITIONS.ATTENDANT };
  }
  if (role === 'BARMAN') {
    return { station: 'PREP', isBarChief: false, canonicalPosition: CONSUMPTION_POSITIONS.BARMAN };
  }
  if (role !== 'CONSUMPTION') {
    return { station: null, isBarChief: false, canonicalPosition: position || null };
  }

  const normalized = normalizeText(position);

  if ((normalized.includes('chefe') || normalized.includes('chef')) && normalized.includes('bar')) {
    return { station: 'ALL', isBarChief: true, canonicalPosition: CONSUMPTION_POSITIONS.BAR_CHIEF };
  }
  if (normalized.includes('barman') || normalized.includes('bartender') || normalized.includes('preparo')) {
    return { station: 'PREP', isBarChief: false, canonicalPosition: CONSUMPTION_POSITIONS.BARMAN };
  }
  return { station: 'SOFT', isBarChief: false, canonicalPosition: CONSUMPTION_POSITIONS.ATTENDANT };
}

export function resolveEffectiveRole(role, position) {
  if (!role) return 'NONE';
  if (role === 'CONSUMPTION') {
    const profile = resolveConsumptionProfile(role, position);
    if (profile.isBarChief) return 'SUPERVISOR';
    return 'CONSUMPTION';
  }
  return role;
}

export function resolveAccessLevel(role) {
  return ROLE_LEVELS[role] ?? 1;
}

export function getGrantedRoleKeys(user) {
  const role = user?.role;
  const position = user?.position;
  if (!role || role === 'NONE' || role === 'CLIENT') return [];

  const keys = new Set([role]);

  if (role === 'CONSUMPTION') {
    const profile = resolveConsumptionProfile(role, position);
    if (profile.isBarChief) {
      keys.add('SUPERVISOR');
      keys.add('ATTENDANT');
      keys.add('BARMAN');
    } else if (profile.station === 'PREP') {
      keys.add('BARMAN');
    } else {
      keys.add('ATTENDANT');
    }
  } else if (role === 'ATTENDANT' || role === 'BARMAN') {
    keys.add('CONSUMPTION');
  }

  return Array.from(keys);
}

export function hasRoleAccess(user, allowedRoles) {
  if (!user || !user.role) return false;
  const allowed = Array.isArray(allowedRoles) ? allowedRoles.flat() : [allowedRoles];
  if (allowed.length === 0) return false;

  const granted = getGrantedRoleKeys(user);
  return granted.some((key) => allowed.includes(key));
}

export function isStaffPortalRole(role) {
  return Boolean(role && role !== 'NONE' && role !== 'CLIENT');
}