import { useState, useMemo, useEffect, useCallback } from 'react';
import { getRoleShortBadge } from '../../utils/rbac';

function normalizeSearchText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function compareText(a, b) {
  return String(a || '').localeCompare(String(b || ''), 'pt-BR', {
    sensitivity: 'base',
    numeric: true
  });
}

function parseDateSortValue(raw) {
  const str = String(raw || '').trim();
  const brMatch = str.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (brMatch) {
    return new Date(Number(brMatch[3]), Number(brMatch[2]) - 1, Number(brMatch[1])).getTime();
  }
  const isoTime = Date.parse(str);
  return Number.isNaN(isoTime) ? null : isoTime;
}

export function useTeamListFilters(activeTab, members) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortConfig, setSortConfig] = useState({ key: 'name', direction: 'asc' });
  const [sectorFilter, setSectorFilter] = useState('');
  const [positionFilter, setPositionFilter] = useState('');
  const [releaseFilter, setReleaseFilter] = useState('');
  const [permissionFilter, setPermissionFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const isCollaborators = activeTab === 'FIXED';
  const isFreela = activeTab === 'FREELA';
  const isSystems = activeTab === 'SYSTEM';
  const isAccountEntity = isCollaborators || isSystems;

  useEffect(() => {
    setSortConfig({ key: 'name', direction: 'asc' });
    setSectorFilter('');
    setPositionFilter('');
    setReleaseFilter('');
    setPermissionFilter('');
    setStatusFilter('ALL');
  }, [activeTab]);

  const filterOptions = useMemo(() => {
    const sectorSet = new Set();
    const positionSet = new Set();
    const releaseSet = new Set();
    const permissionSet = new Set();

    for (const member of members || []) {
      const sector = String(member.sector || (isAccountEntity ? 'Geral' : '')).trim();
      if (sector) sectorSet.add(sector);

      if (isCollaborators) {
        const position = String(member.position || '').trim();
        if (position) positionSet.add(position);
      }

      if (isSystems) {
        const release = String(member.shift || '').trim();
        if (release) releaseSet.add(release);
      }

      if (isAccountEntity) {
        const badge = getRoleShortBadge(member.role, member.position, member.shift);
        if (badge) permissionSet.add(badge);
      }
    }

    return {
      sectors: Array.from(sectorSet).sort(compareText),
      positions: Array.from(positionSet).sort(compareText),
      releases: Array.from(releaseSet).sort(compareText),
      permissions: Array.from(permissionSet).sort(compareText)
    };
  }, [members, isCollaborators, isSystems, isAccountEntity]);

  const filteredMembers = useMemo(() => {
    const query = normalizeSearchText(searchQuery);

    const list = (members || []).filter((member) => {
      if (query && !normalizeSearchText(member.name).includes(query)) {
        return false;
      }

      if (sectorFilter) {
        const memberSector = String(member.sector || (isAccountEntity ? 'Geral' : '')).trim();
        if (memberSector !== sectorFilter) return false;
      }

      if (isCollaborators && positionFilter) {
        if (String(member.position || '').trim() !== positionFilter) return false;
      }

      if (isSystems && releaseFilter) {
        if (String(member.shift || '').trim() !== releaseFilter) return false;
      }

      if (isAccountEntity && permissionFilter) {
        const badge = getRoleShortBadge(member.role, member.position, member.shift);
        if (badge !== permissionFilter) return false;
      }

      if (statusFilter === 'ACTIVE' && !member.isActive) return false;
      if (statusFilter === 'INACTIVE' && member.isActive) return false;

      return true;
    });

    const dir = sortConfig.direction === 'desc' ? -1 : 1;

    return [...list].sort((a, b) => {
      let diff = 0;

      if (sortConfig.key === 'name') {
        diff = compareText(a.name, b.name);
      } else if (sortConfig.key === 'sectorRole') {
        if (isFreela) {
          const timeA = parseDateSortValue(a.date);
          const timeB = parseDateSortValue(b.date);
          diff = timeA !== null && timeB !== null ? timeA - timeB : compareText(a.date, b.date);
        } else if (isSystems) {
          diff = compareText(a.shift, b.shift) || compareText(a.sector, b.sector);
        } else {
          const labelA = `${a.sector || 'Geral'} ${a.position || ''}`;
          const labelB = `${b.sector || 'Geral'} ${b.position || ''}`;
          diff = compareText(labelA, labelB);
        }
      } else if (sortConfig.key === 'permission') {
        if (isFreela) {
          diff = (Number(a.dailyRate) || 0) - (Number(b.dailyRate) || 0);
        } else {
          const badgeA = getRoleShortBadge(a.role, a.position, a.shift);
          const badgeB = getRoleShortBadge(b.role, b.position, b.shift);
          diff = compareText(badgeA, badgeB);
        }
      } else if (sortConfig.key === 'status') {
        diff = Number(Boolean(b.isActive)) - Number(Boolean(a.isActive));
      }

      if (diff !== 0) return diff * dir;
      return compareText(a.name, b.name);
    });
  }, [
    members,
    searchQuery,
    sectorFilter,
    positionFilter,
    releaseFilter,
    permissionFilter,
    statusFilter,
    sortConfig,
    isCollaborators,
    isSystems,
    isFreela,
    isAccountEntity
  ]);

  const activeFilterChips = useMemo(() => {
    const chips = [];
    if (sectorFilter) {
      chips.push({ id: 'sector', label: `Setor: ${sectorFilter}`, clear: () => setSectorFilter('') });
    }
    if (positionFilter) {
      chips.push({ id: 'position', label: `Cargo: ${positionFilter}`, clear: () => setPositionFilter('') });
    }
    if (releaseFilter) {
      chips.push({ id: 'release', label: `Liberação: ${releaseFilter}`, clear: () => setReleaseFilter('') });
    }
    if (permissionFilter) {
      chips.push({ id: 'permission', label: `Permissão: ${permissionFilter}`, clear: () => setPermissionFilter('') });
    }
    if (statusFilter !== 'ALL') {
      const label =
        statusFilter === 'ACTIVE'
          ? (isAccountEntity ? 'Ativo' : 'Confirmado')
          : (isAccountEntity ? 'Bloqueado' : 'Cancelado');
      chips.push({ id: 'status', label: `Status: ${label}`, clear: () => setStatusFilter('ALL') });
    }
    return chips;
  }, [sectorFilter, positionFilter, releaseFilter, permissionFilter, statusFilter, isAccountEntity]);

  const clearAllFilters = useCallback(() => {
    setSectorFilter('');
    setPositionFilter('');
    setReleaseFilter('');
    setPermissionFilter('');
    setStatusFilter('ALL');
  }, []);

  const toggleDirectSort = useCallback((key) => {
    setSortConfig((prev) => {
      if (prev.key === key) {
        return { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' };
      }
      return { key, direction: 'asc' };
    });
  }, []);

  const applySort = useCallback((key, direction) => {
    setSortConfig({ key, direction });
  }, []);

  return {
    searchQuery,
    setSearchQuery,
    sortConfig,
    toggleDirectSort,
    applySort,
    filters: {
      sector: sectorFilter,
      position: positionFilter,
      release: releaseFilter,
      permission: permissionFilter,
      status: statusFilter
    },
    setFilters: {
      sector: setSectorFilter,
      position: setPositionFilter,
      release: setReleaseFilter,
      permission: setPermissionFilter,
      status: setStatusFilter
    },
    filterOptions,
    filteredMembers,
    activeFilterChips,
    clearAllFilters
  };
}
