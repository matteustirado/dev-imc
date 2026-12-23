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
  ATTENDANT: 'Consumo (Atendente)',
  BARMAN: 'Consumo (Barman)',
  RECEPTION: 'Recepção',
  SUPERVISOR: 'Supervisão',
  MARKETING: 'Marketing',
  PROCUREMENT: 'Compras',
  DJ: 'Prod. Musical',
  ADMIN: 'Gerência',
  DEVELOPER: 'DEV',
  SYSTEM: 'Sistema'
};

export const STAFF_ROLE_OPTIONS = [
  { value: 'NONE', label: 'Nível 1 - Sem Sistema', short: 'Nível 1 · Sem Sistema' },
  { value: 'CONSUMPTION', label: 'Nível 2 - Consumo', short: 'Nível 2 · Consumo' },
  { value: 'RECEPTION', label: 'Nível 3 - Recepção', short: 'Nível 3 · Recepção' },
  { value: 'SUPERVISOR', label: 'Nível 4 - Supervisão', short: 'Nível 4 · Supervisão' },
  { value: 'MARKETING', label: 'Nível 5 - Administração', short: 'Nível 5 · Administração' },
  { value: 'ADMIN', label: 'Nível 6 - Gerência', short: 'Nível 6 · Gerência' },
  { value: 'DEVELOPER', label: 'Nível 7 - DEV', short: 'Nível 7 · DEV' }
];

export const SYSTEM_TERMINAL_RELEASES = [
  {
    key: 'SELF_SERVICE',
    value: 'Modo de Autoatendimento',
    label: 'Modo de Autoatendimento',
    shortLabel: 'Autoatendimento',
    view: 'autoatendimento'
  },
  {
    key: 'JUKEBOX',
    value: 'Totem Jukebox',
    label: 'Totem Jukebox',
    shortLabel: 'Jukebox',
    view: 'jukebox'
  },
  {
    key: 'CLIP_SCREEN',
    value: 'Telão de Clipes',
    label: 'Telão de Clipes (App Electron)',
    shortLabel: 'Telão de Clipes',
    view: 'telao_clipes'
  }
];

export const DEFAULT_SYSTEM_RELEASE = SYSTEM_TERMINAL_RELEASES[0].value;

function normalizeText(value) {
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
      normalizeText(item.value) === normalized ||
      normalizeText(item.key) === normalized ||
      normalizeText(item.view) === normalized
  );

  return matched || SYSTEM_TERMINAL_RELEASES[0];
}

export function resolveConsumptionProfile(role, position) {
  if (role === 'ATTENDANT') {
    return { station: 'SOFT', isBarChief: false, label: 'Atendente (Soft)' };
  }
  if (role === 'BARMAN') {
    return { station: 'PREP', isBarChief: false, label: 'Barman (Preparo)' };
  }
  if (role !== 'CONSUMPTION') {
    return { station: null, isBarChief: false, label: null };
  }

  const normalized = normalizeText(position);

  if ((normalized.includes('chefe') || normalized.includes('chef')) && normalized.includes('bar')) {
    return { station: 'ALL', isBarChief: true, label: 'Chefe de Bar (Supervisão)' };
  }
  if (normalized.includes('barman') || normalized.includes('bartender') || normalized.includes('preparo')) {
    return { station: 'PREP', isBarChief: false, label: 'Barman (Preparo)' };
  }
  return { station: 'SOFT', isBarChief: false, label: 'Atendente (Soft)' };
}

export function resolveAdministrativeProfile(role, position) {
  if (role !== 'MARKETING') return null;
  if (isProcurementPosition(role, position)) {
    return { key: 'PROCUREMENT', view: 'compras', label: 'Compras e Estoque' };
  }
  if (isDjPosition(role, position)) {
    return { key: 'DJ', view: 'dj', label: 'Modo DJ (Prod. Musical)' };
  }
  return { key: 'MARKETING', view: 'marketing', label: 'Marketing' };
}

export function resolveEffectiveRole(userOrRole, position = null) {
  if (!userOrRole) return 'NONE';
  if (typeof userOrRole === 'object') {
    if (userOrRole.effectiveRole) return userOrRole.effectiveRole;
    return resolveEffectiveRole(userOrRole.role, userOrRole.position);
  }
  if (isSystemTerminalPosition(userOrRole, position)) {
    return 'SYSTEM';
  }
  if (isDjPosition(userOrRole, position)) {
    return 'DJ';
  }
  if (isProcurementPosition(userOrRole, position)) {
    return 'PROCUREMENT';
  }
  if (userOrRole === 'CONSUMPTION') {
    const profile = resolveConsumptionProfile(userOrRole, position);
    return profile.isBarChief ? 'SUPERVISOR' : 'CONSUMPTION';
  }
  return userOrRole;
}

export function canRequestClientBlock(user) {
  return resolveEffectiveRole(user) !== 'SYSTEM' && ['SUPERVISOR', 'ADMIN', 'DEVELOPER'].includes(user?.role);
}

export function getDefaultViewForUser(user) {
  if (!user) return 'admin';
  const effectiveRole = resolveEffectiveRole(user);

  if (effectiveRole === 'SYSTEM') {
    return (
      user.systemReleaseView ||
      resolveSystemTerminalProfile(user.role, user.position, user.schedule)?.view ||
      'autoatendimento'
    );
  }
  if (effectiveRole === 'NONE') return 'staff_home';
  if (user.role === 'ATTENDANT') return 'bar_soft';
  if (user.role === 'BARMAN') return 'bar_prep';
  if (effectiveRole === 'CONSUMPTION') {
    const station = user.consumptionStation || resolveConsumptionProfile(user.role, user.position).station;
    return station === 'PREP' ? 'bar_prep' : 'bar_soft';
  }
  if (effectiveRole === 'RECEPTION') return 'operacional';
  if (effectiveRole === 'MARKETING') return 'marketing';
  if (effectiveRole === 'PROCUREMENT') return 'compras';
  if (effectiveRole === 'DJ') return 'dj';
  if (effectiveRole === 'DEVELOPER') return 'dev';
  return 'admin';
}

export function getAllowedViewsForUser(user) {
  if (!user) return [];
  const effectiveRole = resolveEffectiveRole(user);

  if (effectiveRole === 'SYSTEM') {
    return [getDefaultViewForUser(user)];
  }
  if (effectiveRole === 'NONE') return ['staff_home'];
  if (user.role === 'ATTENDANT') return ['bar_soft'];
  if (user.role === 'BARMAN') return ['bar_prep'];
  if (effectiveRole === 'CONSUMPTION') {
    const station = user.consumptionStation || resolveConsumptionProfile(user.role, user.position).station;
    return [station === 'PREP' ? 'bar_prep' : 'bar_soft'];
  }
  if (effectiveRole === 'RECEPTION') return ['operacional', 'pdv'];
  if (effectiveRole === 'MARKETING') return ['marketing'];
  if (effectiveRole === 'PROCUREMENT') return ['compras'];
  if (effectiveRole === 'DJ') return ['dj'];
  if (effectiveRole === 'SUPERVISOR') {
    return ['pdv', 'operacional', 'admin'];
  }
  if (effectiveRole === 'ADMIN') {
    return ['pdv', 'operacional', 'admin', 'pessoas', 'compras', 'marketing', 'dj'];
  }
  if (effectiveRole === 'DEVELOPER') {
    return [
      'autoatendimento',
      'jukebox',
      'bar_soft',
      'bar_prep',
      'pdv',
      'telao_clipes',
      'operacional',
      'admin',
      'pessoas',
      'compras',
      'marketing',
      'dj',
      'dev'
    ];
  }
  return [];
}


export function getModeMenuItems(user) {
  const role = resolveEffectiveRole(user);
  if (!['DEVELOPER', 'ADMIN', 'SUPERVISOR'].includes(role)) return [];
  const allowed = getAllowedViewsForUser(user);
  const terminalItems = [
    { id: 'autoatendimento', label: 'Totem Autoatendimento', group: 'terminals' },
    { id: 'jukebox', label: 'Totem Jukebox', group: 'terminals' },
    { id: 'bar_soft', label: 'Tablet Atendente', group: 'terminals' },
    { id: 'bar_prep', label: 'Tablet Barman', group: 'terminals' },
    { id: 'pdv', label: 'Tela PDV', group: 'terminals' },
    { id: 'telao_clipes', label: 'Telão de Clipes', group: 'terminals' }
  ];
  const mainItems = [
    { id: 'operacional', label: 'Operacional', group: 'main' },
    { id: 'admin', label: 'Administração', group: 'main' },
    { id: 'pessoas', label: 'Gestão de Pessoas', group: 'main' },
    { id: 'compras', label: 'Compras e Estoque', group: 'main' },
    { id: 'marketing', label: 'Marketing', group: 'main' },
    { id: 'dj', label: 'Modo DJ', group: 'main' },
    { id: 'dev', label: 'Desenvolvedor', group: 'main', pending: true }
  ];
  return [
    ...(role === 'DEVELOPER' ? terminalItems : []),
    ...mainItems.filter(item => (role !== 'SUPERVISOR' || item.id !== 'pessoas') && allowed.includes(item.requires || item.id))
  ];
}

export function isLockedDirectTerminal(user) {
  if (!user) return false;
  const effectiveRole = resolveEffectiveRole(user);
  return (
    effectiveRole === 'SYSTEM' ||
    user.role === 'ATTENDANT' ||
    user.role === 'BARMAN' ||
    effectiveRole === 'CONSUMPTION' ||
    effectiveRole === 'MARKETING' ||
    effectiveRole === 'PROCUREMENT' ||
    effectiveRole === 'DJ'
  );
}

export function getRoleShortBadge(role, position = null, schedule = null) {
  if (isSystemTerminalPosition(role, position)) {
    const terminal = resolveSystemTerminalProfile(role, position, schedule);
    return `Sistema · ${terminal?.shortLabel || 'Terminal'}`;
  }
  if (isProcurementPosition(role, position)) {
    return 'Nível 5 · Compras';
  }
  if (isDjPosition(role, position)) {
    return 'Nível 5 · Prod. Musical';
  }
  if (role === 'MARKETING') {
    return 'Nível 5 · Marketing';
  }
  if (role === 'CONSUMPTION' || role === 'ATTENDANT' || role === 'BARMAN') {
    const profile = resolveConsumptionProfile(role, position);
    if (profile.isBarChief) return 'Nível 2 · Chefe de Bar';
    return profile.station === 'PREP' ? 'Nível 2 · Barman' : 'Nível 2 · Atendente';
  }
  const found = STAFF_ROLE_OPTIONS.find((r) => r.value === role);
  return found?.short || ROLE_LABELS[role] || role;
}

export function resolveStaffWorkspace(user, view, compact = false) {
  if (!user || resolveEffectiveRole(user) === 'SYSTEM') return view;
  if (resolveEffectiveRole(user) === 'NONE') return 'staff_home';
  const ownBarRole = ['ATTENDANT', 'BARMAN'].includes(user.role) || resolveEffectiveRole(user) === 'CONSUMPTION';
  if (compact && ownBarRole && ['bar_soft', 'bar_prep'].includes(view)) return 'staff_home';
  return view;
}