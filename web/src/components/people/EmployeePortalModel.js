export const PORTAL_STATUS = Object.freeze({
  CHECKING: 'checking',
  UNCONFIGURED: 'unconfigured',
  LINK_REQUIRED: 'link_required',
  LINKED: 'linked',
  UNAVAILABLE: 'unavailable',
  FORBIDDEN: 'forbidden'
});

const STAFF_ROLES = new Set(['NONE', 'CONSUMPTION', 'ATTENDANT', 'BARMAN', 'RECEPTION', 'SUPERVISOR', 'MARKETING', 'PROCUREMENT', 'DJ', 'ADMIN', 'DEVELOPER']);

export function canAccessEmployeePortal(user) {
  if (!user?.id || !STAFF_ROLES.has(user.role)) return false;
  if (['SYSTEM', 'CLIENT'].includes(user.role) || ['SYSTEM', 'CLIENT'].includes(user.effectiveRole)) return false;
  const position = String(user.position || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  return !(user.role === 'DEVELOPER' && position === 'sistema');
}

export function employeePortalStatus({ pending, error, data } = {}) {
  if (pending) return PORTAL_STATUS.CHECKING;
  if (error) {
    return [401, 403].includes(error.response?.status)
      ? PORTAL_STATUS.FORBIDDEN
      : PORTAL_STATUS.UNAVAILABLE;
  }

  if (data?.status === PORTAL_STATUS.UNCONFIGURED || data?.status === PORTAL_STATUS.LINK_REQUIRED || data?.status === PORTAL_STATUS.LINKED) {
    return data.status;
  }

  return PORTAL_STATUS.UNAVAILABLE;
}

export const EMPLOYEE_PORTAL_STATUS_TEXT = Object.freeze({
  checking: {
    label: 'Consultando conexão',
    detail: 'Verificando a disponibilidade da integração com o Departamento Pessoal.'
  },
  unconfigured: {
    label: 'Integração ainda não disponível',
    detail: 'A conexão com o DP precisa ser habilitada pela administração da empresa.'
  },
  link_required: {
    label: 'Vínculo necessário',
    detail: 'O RH precisa confirmar o vínculo da sua conta Vórtice ao cadastro de colaborador na Sólides.'
  },
  linked: {
    label: 'Vínculo DP confirmado',
    detail: 'Sua conta está vinculada ao cadastro do DP. As consultas de jornada serão liberadas após validação individual.'
  },
  unavailable: {
    label: 'Consulta indisponível',
    detail: 'Não foi possível verificar a integração. Tente novamente ou use o portal oficial da Sólides.'
  },
  forbidden: {
    label: 'Acesso não autorizado',
    detail: 'Esta sessão não possui autorização para consultar o Departamento Pessoal. Procure o RH.'
  }
});
