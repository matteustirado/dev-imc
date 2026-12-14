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
  ATTENDANT: 'Consumo (Atendente)',
  BARMAN: 'Consumo (Barman)',
  RECEPTION: 'Recepção',
  SUPERVISOR: 'Supervisão',
  MARKETING: 'Marketing',
  ADMIN: 'Gerência',
  DEVELOPER: 'DEV'
};

export const STAFF_ROLE_OPTIONS = [
  { value: 'NONE', label: 'Nível 1 - Sem Sistema', short: 'Nível 1 · Sem Sistema' },
  { value: 'CONSUMPTION', label: 'Nível 2 - Consumo', short: 'Nível 2 · Consumo' },
  { value: 'RECEPTION', label: 'Nível 3 - Recepção', short: 'Nível 3 · Recepção' },
  { value: 'SUPERVISOR', label: 'Nível 4 - Supervisão', short: 'Nível 4 · Supervisão' },
  { value: 'MARKETING', label: 'Nível 5 - Marketing', short: 'Nível 5 · Marketing' },
  { value: 'ADMIN', label: 'Nível 6 - Gerência', short: 'Nível 6 · Gerência' },
  { value: 'DEVELOPER', label: 'Nível 7 - DEV', short: 'Nível 7 · DEV' }
];

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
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

export function resolveEffectiveRole(userOrRole, position = null) {
  if (!userOrRole) return 'NONE';
  if (typeof userOrRole === 'object') {
    if (userOrRole.effectiveRole) return userOrRole.effectiveRole;
    return resolveEffectiveRole(userOrRole.role, userOrRole.position);
  }
  if (userOrRole === 'CONSUMPTION') {
    const profile = resolveConsumptionProfile(userOrRole, position);
    return profile.isBarChief ? 'SUPERVISOR' : 'CONSUMPTION';
  }
  return userOrRole;
}

export function getDefaultViewForUser(user) {
  if (!user) return 'admin';
  const effectiveRole = resolveEffectiveRole(user);

  if (user.role === 'ATTENDANT') return 'bar_soft';
  if (user.role === 'BARMAN') return 'bar_prep';
  if (effectiveRole === 'CONSUMPTION') {
    const station = user.consumptionStation || resolveConsumptionProfile(user.role, user.position).station;
    return station === 'PREP' ? 'bar_prep' : 'bar_soft';
  }
  if (effectiveRole === 'RECEPTION') return 'operacional';
  if (effectiveRole === 'MARKETING') return 'marketing';
  if (effectiveRole === 'DEVELOPER') return 'dev';
  return 'admin';
}

export function getAllowedViewsForUser(user) {
  if (!user) return [];
  const effectiveRole = resolveEffectiveRole(user);

  if (user.role === 'ATTENDANT') return ['bar_soft'];
  if (user.role === 'BARMAN') return ['bar_prep'];
  if (effectiveRole === 'CONSUMPTION') {
    const station = user.consumptionStation || resolveConsumptionProfile(user.role, user.position).station;
    return station === 'PREP' ? ['bar_prep'] : ['bar_soft'];
  }
  if (effectiveRole === 'RECEPTION') return ['operacional', 'pdv'];
  if (effectiveRole === 'MARKETING') return ['marketing'];
  if (effectiveRole === 'SUPERVISOR' || effectiveRole === 'ADMIN') {
    return ['autoatendimento', 'bar_soft', 'bar_prep', 'pdv', 'consumo', 'operacional', 'admin'];
  }
  if (effectiveRole === 'DEVELOPER') {
    return ['autoatendimento', 'bar_soft', 'bar_prep', 'pdv', 'consumo', 'operacional', 'admin', 'marketing', 'dev'];
  }
  return [];
}

export function isLockedDirectTerminal(user) {
  if (!user) return false;
  const effectiveRole = resolveEffectiveRole(user);
  return (
    user.role === 'ATTENDANT' ||
    user.role === 'BARMAN' ||
    effectiveRole === 'CONSUMPTION' ||
    effectiveRole === 'MARKETING'
  );
}

export function getRoleShortBadge(role, position = null) {
  if (role === 'CONSUMPTION' || role === 'ATTENDANT' || role === 'BARMAN') {
    const profile = resolveConsumptionProfile(role, position);
    if (profile.isBarChief) return 'Nível 2 · Chefe de Bar';
    return profile.station === 'PREP' ? 'Nível 2 · Barman' : 'Nível 2 · Atendente';
  }
  const found = STAFF_ROLE_OPTIONS.find((r) => r.value === role);
  return found?.short || ROLE_LABELS[role] || role;
}