export const groupMessageLimit = 220;
export const groupMemberLimit = 50;
export const groupInviteBatchLimit = 20;

export class ChatGroupError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function groupText(value, max, label, required = false) {
  if (!required && value == null) return null;
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) {
    throw new ChatGroupError(400, label + ': informe um texto de até ' + max + ' caracteres.');
  }
  return value.trim() || null;
}

export function groupInviteTargets(value, required = true) {
  if (!required && value == null) return [];
  if (!Array.isArray(value) || (required && !value.length) || value.length > groupInviteBatchLimit ||
      value.some((id) => typeof id !== 'string' || !id || id.length > 80)) {
    throw new ChatGroupError(400, 'Selecione até ' + groupInviteBatchLimit + ' colaboradores por convite.');
  }
  return [...new Set(value)];
}

export function canChangeGroupMember(action, actorRole, targetRole, sameUser = false) {
  if (sameUser || !actorRole || !targetRole) return false;
  if (action === 'promote') return actorRole === 'OWNER' && targetRole === 'MEMBER';
  if (action === 'transfer') return actorRole === 'OWNER' && targetRole === 'ADMIN';
  if (action === 'remove') {
    return (actorRole === 'OWNER' && ['ADMIN', 'MEMBER'].includes(targetRole)) ||
      (actorRole === 'ADMIN' && targetRole === 'MEMBER');
  }
  return false;
}
