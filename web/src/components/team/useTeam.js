import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';

export const ROLE_LEVELS = {
  NONE: 0,
  ATTENDANT: 1,
  BARMAN: 1,
  RECEPTION: 2,
  SUPERVISOR: 3,
  ADMIN: 4,
  DEVELOPER: 5
};

export const ROLE_OPTIONS = [
  { value: 'NONE', label: 'Sem Acesso ao Sistema', short: 'Sem Acesso' },
  { value: 'ATTENDANT', label: 'Nível 1 - Atendente (Soft)', short: 'Nível 1 · Soft' },
  { value: 'BARMAN', label: 'Nível 1 - Barman (Preparo)', short: 'Nível 1 · Barman' },
  { value: 'RECEPTION', label: 'Nível 2 - Recepção (Operacional)', short: 'Nível 2 · Recepção' },
  { value: 'SUPERVISOR', label: 'Nível 3 - Supervisor', short: 'Nível 3 · Supervisor' },
  { value: 'ADMIN', label: 'Nível 4 - Gerente', short: 'Nível 4 · Gerente' },
  { value: 'DEVELOPER', label: 'Nível 5 - DEV', short: 'Nível 5 · DEV' }
];

export const SECTOR_POSITIONS = {
  'Recepção': ['Recepcionista', 'Atendente', 'Supervisor'],
  'Bar': ['Atendente', 'Barman', 'Chef de Bar', 'Supervisor'],
  'Limpeza': ['ASG', 'Líder de Equipe', 'Supervisor'],
  'Segurança': ['Segurança 1', 'Segurança 2', 'Supervisor'],
  'Gerência': []
};

export const SECTOR_OPTIONS = Object.keys(SECTOR_POSITIONS);

export const DEFAULT_SHIFT = 'Turno 1 (09:00 às 19:00)';

export const SHIFT_OPTIONS = [
  { value: 'Turno 1 (09:00 às 19:00)', label: 'Turno 1 · 09h às 19h' },
  { value: 'Turno 2 (13:00 às 23:00)', label: 'Turno 2 · 13h às 23h' },
  { value: 'Turno 3 (19:00 às 05:00)', label: 'Turno 3 · 19h às 05h' },
  { value: 'Turno 4 (23:00 às 09:00)', label: 'Turno 4 · 23h às 09h' },
  { value: 'Integral', label: 'Integral (Gerência)' }
];

export function canManageRole(actorRole, targetRole) {
  if (actorRole === 'DEVELOPER') return true;
  const actorLvl = ROLE_LEVELS[actorRole] ?? 0;
  const targetLvl = ROLE_LEVELS[targetRole] ?? 0;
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
  if (sector === 'Gerência') suggested = 'ADMIN';
  else if (position === 'Supervisor') suggested = 'SUPERVISOR';
  else if (sector === 'Bar') {
    if (position === 'Atendente') suggested = 'ATTENDANT';
    else suggested = 'BARMAN';
  } else if (sector === 'Recepção') {
    suggested = 'RECEPTION';
  }

  if (canManageRole(actorRole, suggested)) return suggested;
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