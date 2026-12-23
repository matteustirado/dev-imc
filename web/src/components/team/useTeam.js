import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import {
  ROLE_LEVELS as CENTRAL_ROLE_LEVELS,
  STAFF_ROLE_OPTIONS,
  SYSTEM_TERMINAL_RELEASES,
  DEFAULT_SYSTEM_RELEASE,
  resolveEffectiveRole
} from '../../utils/rbac';

export const ROLE_LEVELS = CENTRAL_ROLE_LEVELS;

export const ROLE_OPTIONS = STAFF_ROLE_OPTIONS;

export { DEFAULT_SYSTEM_RELEASE };

export const SYSTEM_RELEASE_OPTIONS = SYSTEM_TERMINAL_RELEASES.map((item) => ({
  value: item.value,
  label: item.label
}));

export const SECTOR_POSITIONS = {
  'Recepção': ['Recepcionista', 'Atendente', 'Supervisor'],
  'Bar': ['Atendente', 'Barman', 'Chefe de Bar', 'Supervisor'],
  'Limpeza': ['ASG', 'Líder de Equipe', 'Supervisor'],
  'Segurança': ['Segurança 1', 'Segurança 2', 'Supervisor'],
  'Administrativo': ['Marketing', 'Compras', 'Prod. Musical'],
  'Gerência': [],
  'DEV': ['Desenvolvedor', 'Sistema']
};

export const SECTOR_OPTIONS = Object.keys(SECTOR_POSITIONS);

export const DEFAULT_SHIFT = 'Turno 1 (09:00 às 19:00)';

export const SHIFT_OPTIONS = [
  { value: 'Turno 1 (09:00 às 19:00)', label: 'Turno 1 · 09h às 19h' },
  { value: 'Turno 2 (13:00 às 23:00)', label: 'Turno 2 · 13h às 23h' },
  { value: 'Turno 3 (19:00 às 05:00)', label: 'Turno 3 · 19h às 05h' },
  { value: 'Turno 4 (23:00 às 09:00)', label: 'Turno 4 · 23h às 09h' },
  { value: 'Integral', label: 'Integral (Gerência / Administrativo / DEV)' }
];

export function canManageRole(actorRoleOrUser, targetRole, targetPosition = null) {
  const actorEffective = resolveEffectiveRole(actorRoleOrUser);
  if (actorEffective === 'DEVELOPER') return true;
  if (['MARKETING', 'PROCUREMENT', 'DJ', 'SYSTEM'].includes(actorEffective)) return false;

  const targetEffective = resolveEffectiveRole(targetRole, targetPosition);
  if (targetRole === 'DEVELOPER' || targetEffective === 'DEVELOPER' || targetEffective === 'SYSTEM') {
    return false;
  }

  const actorLvl = ROLE_LEVELS[actorEffective] ?? 1;
  const targetLvl = ROLE_LEVELS[targetEffective] ?? 1;
  return actorLvl > targetLvl;
}

export function isNoSystemAccessPosition(sector, position) {
  if (sector === 'Limpeza' || sector === 'Segurança') {
    return position !== 'Supervisor';
  }
  return false;
}

export function getDefaultRoleForPosition(sector, position, actorRole) {
  if (isNoSystemAccessPosition(sector, position)) return 'NONE';

  let suggested = 'RECEPTION';
  if (sector === 'DEV') suggested = 'DEVELOPER';
  else if (sector === 'Gerência') suggested = 'ADMIN';
  else if (sector === 'Administrativo') suggested = 'MARKETING';
  else if (position === 'Supervisor') suggested = 'SUPERVISOR';
  else if (sector === 'Bar') suggested = 'CONSUMPTION';
  else if (sector === 'Recepção') suggested = 'RECEPTION';

  if (canManageRole(actorRole, suggested, position)) return suggested;
  return 'RECEPTION';
}

export const generateHash = () => {
  try {
    return crypto.randomUUID().split('-')[0].toUpperCase();
  } catch {
    return Math.random().toString(16).slice(2, 10).toUpperCase();
  }
};

export const validateCPF = (cpf) => {
  if (!cpf) return false;
  const strCPF = cpf.replace(/[^\d]+/g, '');
  if (strCPF.length !== 11 || /^(\d)\1{10}$/.test(strCPF)) return false;
  let soma = 0;
  for (let i = 1; i <= 9; i++) soma += parseInt(strCPF.substring(i - 1, i), 10) * (11 - i);
  let resto = (soma * 10) % 11;
  if (resto === 10 || resto === 11) resto = 0;
  if (resto !== parseInt(strCPF.substring(9, 10), 10)) return false;
  soma = 0;
  for (let i = 1; i <= 10; i++) soma += parseInt(strCPF.substring(i - 1, i), 10) * (12 - i);
  resto = (soma * 10) % 11;
  if (resto === 10 || resto === 11) resto = 0;
  if (resto !== parseInt(strCPF.substring(10, 11), 10)) return false;
  return true;
};

export const INITIAL_FIXED_FORM = {
  id: null,
  gestaoExternalId: '',
  gestaoLinkConfirmed: false,
  nickname: '',
  name: '',
  cpf: '',
  birthDate: '',
  whatsapp: '',
  email: '',
  emergencyName: '',
  emergencyPhone: '',
  username: '',
  password: '',
  portalAccessEnabled: false,
  role: 'RECEPTION',
  sector: 'Recepção',
  position: 'Recepcionista',
  shift: DEFAULT_SHIFT,
  nfcHash: '',
  avatarBase64: null
};

export const INITIAL_FREELA_FORM = {
  id: null,
  name: '',
  whatsapp: '',
  sector: 'Recepção',
  date: '',
  shift: '',
  dailyRate: '',
  avatarBase64: null
};

export function useTeam() {
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState('FIXED');
  const [viewMode, setViewMode] = useState('list');
  const [formData, setFormData] = useState(INITIAL_FIXED_FORM);
  const [error, setError] = useState('');

  const { data: teamData, isLoading } = useQuery({
    queryKey: ['team'],
    queryFn: async () => {
      const response = await api.get('/team');
      return response.data;
    }
  });

  const fixedMembers = teamData?.fixed || [];
  const freelaMembers = teamData?.freelas || [];

  const saveFixedMutation = useMutation({
    mutationFn: async (user) => {
      const response = await api.post('/team/fixed', user);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['team'] });
      queryClient.invalidateQueries({ queryKey: ['solides'] });
      setError('');
      setViewMode('list');
    },
    onError: (err) => {
      setError(err.response?.data?.error || 'Erro ao salvar colaborador.');
    }
  });

  const saveFreelaMutation = useMutation({
    mutationFn: async (freela) => {
      const response = await api.post('/team/freela', freela);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['team'] });
      setError('');
      setViewMode('list');
    },
    onError: (err) => {
      setError(err.response?.data?.error || 'Erro ao salvar freelancer.');
    }
  });

  const toggleMutation = useMutation({
    mutationFn: async ({ id, type }) => {
      const path = type === 'FREELA' ? `/team/freela/${id}/toggle` : `/team/fixed/${id}/toggle`;
      const response = await api.patch(path);
      return response.data;
    },
    onSuccess: () => {
      setError('');
      queryClient.invalidateQueries({ queryKey: ['team'] });
    },
    onError: (err) => {
      setError(err.response?.data?.error || 'Erro ao alterar status.');
    }
  });

  const deleteMutation = useMutation({
    mutationFn: async ({ id, type }) => {
      const path = type === 'FREELA' ? `/team/freela/${id}` : `/team/fixed/${id}`;
      const response = await api.delete(path);
      return response.data;
    },
    onSuccess: () => {
      setError('');
      queryClient.invalidateQueries({ queryKey: ['team'] });
    },
    onError: (err) => {
      setError(err.response?.data?.error || 'Erro ao excluir registro.');
    }
  });

  return {
    state: { activeTab, viewMode, formData, error, fixedMembers, freelaMembers, isLoading },
    actions: { setActiveTab, setViewMode, setFormData, setError },
    mutations: { saveFixedMutation, saveFreelaMutation, toggleMutation, deleteMutation }
  };
}
