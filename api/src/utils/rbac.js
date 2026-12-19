export const ROLE_LEVELS = {
  CLIENT: 0,
  NONE: 1,
  CONSUMPTION: 2,
  ATTENDANT: 2,
  BARMAN: 2,
  RECEPTION: 3,
  SUPERVISOR: 4,
  MARKETING: 5,
  PROCUREMENT: 5,
  DJ: 5,
  ADMIN: 6,
  DEVELOPER: 7,
  SYSTEM: 7
};

export const ROLE_LABELS = {
  CLIENT: 'Cliente',
  NONE: 'Sem Sistema',
  CONSUMPTION: 'Consumo',
  ATTENDANT: 'Consumo',
  BARMAN: 'Consumo',
  RECEPTION: 'Recepção',
  SUPERVISOR: 'Supervisão',
  MARKETING: 'Administração (Marketing)',
  PROCUREMENT: 'Administração (Compras)',
  DJ: 'Administração (Prod. Musical)',
  ADMIN: 'Gerência',
  DEVELOPER: 'DEV',
  SYSTEM: 'Sistema'
};

export const CONSUMPTION_POSITIONS = {
  ATTENDANT: 'Atendente',
  BARMAN: 'Barman',
  BAR_CHIEF: 'Chefe de Bar'
};

export const SYSTEM_TERMINAL_RELEASES = [
  {
    key: 'SELF_SERVICE',
    label: 'Modo de Autoatendimento',
    shortLabel: 'Autoatendimento',
    view: 'autoatendimento',
    roleKey: 'SYSTEM_SELF_SERVICE'
  },
  {
    key: 'JUKEBOX',
    label: 'Totem Jukebox',
    shortLabel: 'Jukebox',
    view: 'jukebox',
    roleKey: 'SYSTEM_JUKEBOX'
  },
  {
    key: 'CLIP_SCREEN',
    label: 'Telão de Clipes',
    shortLabel: 'Telão de Clipes',
    view: 'telao_clipes',
    roleKey: 'SYSTEM_CLIP_SCREEN'
  }
];

export const DEFAULT_SYSTEM_RELEASE = SYSTEM_TERMINAL_RELEASES[0].label;

export function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export function isSystemTerminalPosition(role, position) {
  return role === 'DEVELOPER' && normalizeText(position) === 'sistema';
}

export function isDjPosition(role, position) {
  if (role !== 'MARKETING') return false;
  const norm = normalizeText(position);
  return norm === 'dj' || (norm.includes('prod') && norm.includes('music'));
}

export function isProcurementPosition(role, position) {
  if (role !== 'MARKETING') return false;
  const norm = normalizeText(position);
  return norm.includes('compra') || norm.includes('suprimento') || norm.includes('estoque');
}

export function resolveSystemTerminalProfile(role, position, schedule) {
  if (!isSystemTerminalPosition(role, position)) {
    return null;
  }

  const normalized = normalizeText(schedule);
  const matched = SYSTEM_TERMINAL_RELEASES.find(
    (item) =>
      normalizeText(item.label) === normalized ||
      normalizeText(item.key) === normalized ||
      normalizeText(item.view) === normalized
  );

  return matched || SYSTEM_TERMINAL_RELEASES[0];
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
  if (isSystemTerminalPosition(role, position)) {
    return 'SYSTEM';
  }
  if (isDjPosition(role, position)) {
    return 'DJ';
  }
  if (isProcurementPosition(role, position)) {
    return 'PROCUREMENT';
  }
  if (role === 'CONSUMPTION') {
    const profile = resolveConsumptionProfile(role, position);
    if (profile.isBarChief) return 'SUPERVISOR';
    return 'CONSUMPTION';
  }
  return role;
}

export function resolveAccessLevel(role, position = null) {
  if (isSystemTerminalPosition(role, position)) {
    return 2;
  }
  const effective = resolveEffectiveRole(role, position);
  return ROLE_LEVELS[effective] ?? 1;
}

export function getGrantedRoleKeys(user) {
  const role = user?.role;
  const position = user?.position;
  if (!role || role === 'NONE' || role === 'CLIENT') return [];

  if (isSystemTerminalPosition(role, position)) {
    const terminal = resolveSystemTerminalProfile(role, position, user?.schedule || user?.systemRelease);
    return terminal ? ['SYSTEM', terminal.roleKey] : ['SYSTEM'];
  }

  // Cargos administrativos isolados por área (Nível 5 · Administração)
  if (isDjPosition(role, position)) {
    return ['DJ'];
  }
  if (isProcurementPosition(role, position)) {
    return ['PROCUREMENT'];
  }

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
