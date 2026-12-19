import { useState, useEffect, useRef } from 'react';
import { ArrowUp, ArrowDown, ArrowUpDown, ChevronDown, Check } from 'lucide-react';

function SortDirectionBar({ activeKey, sortKey, direction, ascLabel, descLabel, onSelect, showArrows = true }) {
  const isAsc = activeKey === sortKey && direction === 'asc';
  const isDesc = activeKey === sortKey && direction === 'desc';

  return (
    <div className="flex items-center gap-1 p-1 rounded-xl bg-solid-panel border border-solid-border">
      <button
        type="button"
        onClick={() => onSelect(sortKey, 'asc')}
        className={`flex-1 h-7 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
          isAsc ? 'bg-accent text-white shadow-sm' : 'text-ink-muted hover:text-ink'
        }`}
      >
        {showArrows && <ArrowUp size={11} />}
        <span>{ascLabel}</span>
      </button>
      <button
        type="button"
        onClick={() => onSelect(sortKey, 'desc')}
        className={`flex-1 h-7 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
          isDesc ? 'bg-accent text-white shadow-sm' : 'text-ink-muted hover:text-ink'
        }`}
      >
        {showArrows && <ArrowDown size={11} />}
        <span>{descLabel}</span>
      </button>
    </div>
  );
}

function FilterOptionsSection({ title, allLabel, options, selectedValue, onSelect, borderTop = false }) {
  return (
    <div className={`flex flex-col gap-0.5 ${borderTop ? 'pt-1.5 border-t border-solid-border' : ''}`}>
      <span className="px-2.5 pt-1 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
        {title}
      </span>
      <button
        type="button"
        onClick={() => onSelect('')}
        className={`w-full px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between cursor-pointer transition-colors ${
          !selectedValue ? 'bg-accent-soft text-accent font-bold' : 'text-ink hover:bg-solid-panel'
        }`}
      >
        <span>{allLabel}</span>
        {!selectedValue && <Check size={12} />}
      </button>
      {options.map((opt) => (
        <button
          key={opt}
          type="button"
          onClick={() => onSelect(selectedValue === opt ? '' : opt)}
          className={`w-full px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between cursor-pointer transition-colors ${
            selectedValue === opt ? 'bg-accent-soft text-accent font-bold' : 'text-ink hover:bg-solid-panel'
          }`}
        >
          <span className="truncate">{opt}</span>
          {selectedValue === opt && <Check size={12} className="shrink-0" />}
        </button>
      ))}
    </div>
  );
}

export function TeamListHeader({
  activeTab,
  sortConfig,
  onToggleDirectSort,
  onApplySort,
  filters,
  setFilters,
  filterOptions
}) {
  const [openMenu, setOpenMenu] = useState(null);
  const headerRef = useRef(null);

  const isCollaborators = activeTab === 'FIXED';
  const isFreela = activeTab === 'FREELA';
  const isSystems = activeTab === 'SYSTEM';
  const isAccountEntity = isCollaborators || isSystems;

  useEffect(() => {
    setOpenMenu(null);
  }, [activeTab]);

  useEffect(() => {
    if (!openMenu) return;
    const handleClickOutside = (event) => {
      if (headerRef.current && !headerRef.current.contains(event.target)) {
        setOpenMenu(null);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' || event.key === 'Esc') {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [openMenu]);

  const handleSortAndClose = (key, direction) => {
    onApplySort(key, direction);
    setOpenMenu(null);
  };

  const handleDirectSort = (key) => {
    setOpenMenu(null);
    onToggleDirectSort(key);
  };

  const renderSortIcon = (key) => {
    if (sortConfig.key !== key) {
      return <ArrowUpDown size={11} className="opacity-40 shrink-0" />;
    }
    return sortConfig.direction === 'asc'
      ? <ArrowUp size={11} className="text-accent shrink-0" />
      : <ArrowDown size={11} className="text-accent shrink-0" />;
  };

  const hasSectorRoleFilter = Boolean(filters.sector || filters.position || filters.release);
  const hasPermissionFilter = Boolean(filters.permission);
  const hasStatusFilter = filters.status !== 'ALL';

  return (
    <div
      ref={headerRef}
      className="grid grid-cols-[2fr_1.5fr_1.2fr_0.9fr_1.1fr] gap-4 px-5 py-3 mb-2 text-[11px] font-bold text-ink-muted uppercase tracking-wider border-b border-solid-border-strong relative z-20 bg-solid/80 backdrop-blur-md shrink-0"
    >
      <div className="flex items-center">
        <button
          type="button"
          onClick={() => handleDirectSort('name')}
          className={`inline-flex items-center gap-1.5 uppercase tracking-wider cursor-pointer transition-colors hover:text-ink ${
            sortConfig.key === 'name' ? 'text-ink' : ''
          }`}
          title="Ordenar por nome"
        >
          <span>{isSystems ? 'Sistema' : isCollaborators ? 'Colaborador' : 'Freelancer'}</span>
          {renderSortIcon('name')}
        </button>
      </div>

      <div className="relative flex items-center">
        <button
          type="button"
          onClick={() => setOpenMenu((prev) => (prev === 'sectorRole' ? null : 'sectorRole'))}
          className={`inline-flex items-center gap-1.5 uppercase tracking-wider cursor-pointer transition-colors hover:text-ink ${
            hasSectorRoleFilter || sortConfig.key === 'sectorRole' ? 'text-accent' : ''
          }`}
          title="Filtrar ou ordenar"
        >
          <span>{isSystems ? 'Setor & Liberação' : isCollaborators ? 'Setor & Cargo' : 'Data & Horário'}</span>
          {hasSectorRoleFilter ? (
            <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0" />
          ) : (
            renderSortIcon('sectorRole')
          )}
          <ChevronDown
            size={12}
            className={`transition-transform duration-150 shrink-0 ${openMenu === 'sectorRole' ? 'rotate-180' : ''}`}
          />
        </button>

        {openMenu === 'sectorRole' && (
          <div className="absolute top-full left-0 mt-2.5 w-64 surface-solid border border-solid-border-strong rounded-2xl shadow-2xl p-2 flex flex-col gap-1.5 normal-case tracking-normal animate-in fade-in zoom-in-95 duration-150 z-30">
            <SortDirectionBar
              activeKey={sortConfig.key}
              sortKey="sectorRole"
              direction={sortConfig.direction}
              ascLabel={isFreela ? 'Mais antigo' : 'A → Z'}
              descLabel={isFreela ? 'Mais recente' : 'Z → A'}
              onSelect={handleSortAndClose}
            />

            <div className="max-h-64 overflow-y-auto no-scrollbar flex flex-col gap-2 pr-0.5">
              {filterOptions.sectors.length > 0 && (
                <FilterOptionsSection
                  title="Filtrar por Setor"
                  allLabel="Todos os setores"
                  options={filterOptions.sectors}
                  selectedValue={filters.sector}
                  onSelect={(val) => {
                    setFilters.sector(val);
                    setOpenMenu(null);
                  }}
                />
              )}

              {isCollaborators && filterOptions.positions.length > 0 && (
                <FilterOptionsSection
                  title="Filtrar por Cargo"
                  allLabel="Todos os cargos"
                  options={filterOptions.positions}
                  selectedValue={filters.position}
                  borderTop={filterOptions.sectors.length > 0}
                  onSelect={(val) => {
                    setFilters.position(val);
                    setOpenMenu(null);
                  }}
                />
              )}

              {isSystems && filterOptions.releases.length > 0 && (
                <FilterOptionsSection
                  title="Filtrar por Liberação"
                  allLabel="Todas as liberações"
                  options={filterOptions.releases}
                  selectedValue={filters.release}
                  borderTop={filterOptions.sectors.length > 0}
                  onSelect={(val) => {
                    setFilters.release(val);
                    setOpenMenu(null);
                  }}
                />
              )}
            </div>
          </div>
        )}
      </div>

      <div className="relative flex items-center justify-center">
        {isAccountEntity ? (
          <>
            <button
              type="button"
              onClick={() => setOpenMenu((prev) => (prev === 'permission' ? null : 'permission'))}
              className={`inline-flex items-center gap-1.5 uppercase tracking-wider cursor-pointer transition-colors hover:text-ink ${
                hasPermissionFilter || sortConfig.key === 'permission' ? 'text-accent' : ''
              }`}
              title="Filtrar ou ordenar por permissão"
            >
              <span>Permissão</span>
              {hasPermissionFilter ? (
                <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0" />
              ) : (
                renderSortIcon('permission')
              )}
              <ChevronDown
                size={12}
                className={`transition-transform duration-150 shrink-0 ${openMenu === 'permission' ? 'rotate-180' : ''}`}
              />
            </button>

            {openMenu === 'permission' && (
              <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2.5 w-60 surface-solid border border-solid-border-strong rounded-2xl shadow-2xl p-2 flex flex-col gap-1.5 normal-case tracking-normal animate-in fade-in zoom-in-95 duration-150 z-30">
                <SortDirectionBar
                  activeKey={sortConfig.key}
                  sortKey="permission"
                  direction={sortConfig.direction}
                  ascLabel="A → Z"
                  descLabel="Z → A"
                  onSelect={handleSortAndClose}
                />

                <div className="max-h-60 overflow-y-auto no-scrollbar pr-0.5">
                  <FilterOptionsSection
                    title="Filtrar por Permissão"
                    allLabel="Todas as permissões"
                    options={filterOptions.permissions}
                    selectedValue={filters.permission}
                    onSelect={(val) => {
                      setFilters.permission(val);
                      setOpenMenu(null);
                    }}
                  />
                </div>
              </div>
            )}
          </>
        ) : (
          <button
            type="button"
            onClick={() => handleDirectSort('permission')}
            className={`inline-flex items-center gap-1.5 uppercase tracking-wider cursor-pointer transition-colors hover:text-ink ${
              sortConfig.key === 'permission' ? 'text-accent' : ''
            }`}
            title="Ordenar por valor da diária"
          >
            <span>Valor Diária</span>
            {renderSortIcon('permission')}
          </button>
        )}
      </div>

      <div className="relative flex items-center justify-center">
        <button
          type="button"
          onClick={() => setOpenMenu((prev) => (prev === 'status' ? null : 'status'))}
          className={`inline-flex items-center gap-1.5 uppercase tracking-wider cursor-pointer transition-colors hover:text-ink ${
            hasStatusFilter || sortConfig.key === 'status' ? 'text-accent' : ''
          }`}
          title="Filtrar ou ordenar por status"
        >
          <span>Status</span>
          {hasStatusFilter ? (
            <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0" />
          ) : (
            renderSortIcon('status')
          )}
          <ChevronDown
            size={12}
            className={`transition-transform duration-150 shrink-0 ${openMenu === 'status' ? 'rotate-180' : ''}`}
          />
        </button>

        {openMenu === 'status' && (
          <div className="absolute top-full right-0 mt-2.5 w-52 surface-solid border border-solid-border-strong rounded-2xl shadow-2xl p-2 flex flex-col gap-1.5 normal-case tracking-normal animate-in fade-in zoom-in-95 duration-150 z-30">
            <SortDirectionBar
              activeKey={sortConfig.key}
              sortKey="status"
              direction={sortConfig.direction}
              ascLabel={isAccountEntity ? 'Ativos' : 'Conf.'}
              descLabel={isAccountEntity ? 'Bloq.' : 'Canc.'}
              showArrows={false}
              onSelect={handleSortAndClose}
            />

            <div className="flex flex-col gap-0.5">
              <span className="px-2.5 pt-1 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                Filtrar Status
              </span>
              {[
                { id: 'ALL', label: 'Todos' },
                { id: 'ACTIVE', label: isAccountEntity ? 'Ativos' : 'Confirmados' },
                { id: 'INACTIVE', label: isAccountEntity ? 'Bloqueados' : 'Cancelados' }
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setFilters.status(opt.id);
                    setOpenMenu(null);
                  }}
                  className={`w-full px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between cursor-pointer transition-colors ${
                    filters.status === opt.id ? 'bg-accent-soft text-accent font-bold' : 'text-ink hover:bg-solid-panel'
                  }`}
                >
                  <span>{opt.label}</span>
                  {filters.status === opt.id && <Check size={12} />}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <span className="text-right pr-2 flex items-center justify-end">Ações</span>
    </div>
  );
}
