import { useState } from 'react';
import { Loader2, Trash2, Search, X, Filter } from 'lucide-react';
import { useSystem } from '../sistemas/useSystem';
import { useDragToScroll } from '../../hooks/useDragToScroll';
import { useTeamListFilters } from './useTeamListFilters';
import { TeamListHeader } from './TeamListHeader';
import { TeamListRow } from './TeamListRow';

const TABS = [
  { id: 'FIXED', label: 'Colaboradores' },
  { id: 'FREELA', label: 'Freelancers' },
  { id: 'SYSTEM', label: 'Sistemas' }
];

export function TeamList({
  accessMode = false,
  activeTab,
  setActiveTab,
  members,
  isLoading,
  error,
  actorId,
  actorRole,
  onEdit,
  onToggle,
  isTogglePending,
  onDelete,
  isDeletePending
}) {
  const [memberToDelete, setMemberToDelete] = useState(null);
  const { state: systemState } = useSystem();
  const companyName = systemState.settings?.companyName || 'Vórtice Club';

  const tabsDrag = useDragToScroll('x');
  const listDrag = useDragToScroll('y');

  const {
    searchQuery,
    setSearchQuery,
    sortConfig,
    toggleDirectSort,
    applySort,
    filters,
    setFilters,
    filterOptions,
    filteredMembers,
    activeFilterChips,
    clearAllFilters
  } = useTeamListFilters(activeTab, members);

  const searchPlaceholder =
    activeTab === 'SYSTEM'
      ? 'Buscar sistema por nome...'
      : activeTab === 'FREELA'
        ? 'Buscar freelancer por nome...'
        : 'Buscar colaborador por nome...';

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 relative">
      {accessMode&&<p className="people-provider-note text-xs text-work-muted mb-2">Contas, credenciais e permissões locais do Vórtice. Os registros oficiais de colaboradores são consultados na Sólides em Equipes → Colaboradores.</p>}

      <div className="bg-solid-panel rounded-3xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 shrink-0 shadow-sm border border-solid-border-strong">
        <div
          {...tabsDrag.dragProps}
          className="flex items-center gap-2 overflow-x-auto no-scrollbar flex-1 py-0.5 cursor-grab active:cursor-grabbing select-none"
        >
          {TABS.filter(tab=>!accessMode||tab.id!=='FREELA').map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`w-34 shrink-0 h-10 rounded-xl text-[13px] font-semibold transition-all flex items-center justify-center border cursor-pointer ${
                  isActive
                    ? 'bg-(--color-ink) text-(--color-solid) border-(--color-solid) shadow-md'
                    : 'bg-(--color-solid-card) border-(--color-solid-border-strong) text-(--color-ink-muted) hover:text-(--color-ink) hover:border-(--color-ink)'
                }`}
              >
                {accessMode?(tab.id==="FIXED"?"Contas operacionais":"Sistemas e terminais"):tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72 shrink-0">
          <Search
            size={15}
            aria-hidden="true"
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="pos-input h-10! w-full rounded-xl! pl-9! pr-8! text-xs! font-semibold"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Limpar busca"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full flex items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {activeFilterChips.length > 0 && (
        <div className="flex items-center flex-wrap gap-2 mb-3 px-1 shrink-0">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-ink-muted uppercase tracking-wider">
            <Filter size={11} className="text-accent" />
            Filtros ({filteredMembers.length}):
          </span>
          {activeFilterChips.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={chip.clear}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-accent-soft border border-accent/35 text-accent text-[11px] font-bold hover:brightness-110 transition-all cursor-pointer"
              title="Remover filtro"
            >
              <span>{chip.label}</span>
              <X size={11} />
            </button>
          ))}
          <button
            type="button"
            onClick={clearAllFilters}
            className="text-[11px] font-bold text-ink-muted hover:text-ink underline ml-1 cursor-pointer"
          >
            Limpar todos
          </button>
        </div>
      )}

      {error && (
        <div className="mb-4 px-4 py-3 rounded-2xl bg-danger-soft border border-danger/30 text-danger text-xs font-bold shrink-0">
          {error}
        </div>
      )}

      <TeamListHeader
        activeTab={activeTab}
        sortConfig={sortConfig}
        onToggleDirectSort={toggleDirectSort}
        onApplySort={applySort}
        filters={filters}
        setFilters={setFilters}
        filterOptions={filterOptions}
      />

      <div
        {...listDrag.dragProps}
        className="flex-1 overflow-y-auto no-scrollbar pb-10 cursor-grab active:cursor-grabbing select-none"
      >
        <div className="flex flex-col gap-2">
          {isLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3">
              <Loader2 size={24} className="animate-spin text-accent" />
              <span className="text-sm font-semibold opacity-60">Carregando equipe...</span>
            </div>
          ) : filteredMembers.length === 0 ? (
            <div className="py-12 text-center text-ink-muted text-sm border border-dashed border-solid-border-strong rounded-2xl">
              {searchQuery.trim() || activeFilterChips.length > 0
                ? 'Nenhum registro encontrado para os filtros aplicados.'
                : 'Nenhum registro encontrado nesta lista.'}
            </div>
          ) : (
            filteredMembers.map((member) => (
              <TeamListRow
                key={member.id}
                member={member}
                activeTab={activeTab}
                companyName={companyName}
                actorId={actorId}
                actorRole={actorRole}
                onEdit={onEdit}
                onToggle={onToggle}
                isTogglePending={isTogglePending}
                onRequestDelete={setMemberToDelete}
                isDeletePending={isDeletePending}
              />
            ))
          )}
        </div>
      </div>

      {memberToDelete && (
        <div
          className="absolute inset-0 z-30 bg-black/50 backdrop-blur-sm flex items-center justify-center animate-in fade-in duration-200"
          onClick={() => setMemberToDelete(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="surface-solid border border-solid-border-strong p-6 rounded-3xl flex flex-col gap-4 shadow-2xl w-80 animate-in zoom-in-95 duration-200"
          >
            <div className="flex flex-col gap-2 text-center">
              <div className="w-14 h-14 rounded-full bg-danger-soft text-danger flex items-center justify-center mx-auto mb-1">
                <Trash2 size={24} strokeWidth={2.5} />
              </div>
              <h3 className="text-lg font-bold text-ink tracking-tight">Excluir Registro?</h3>
              <p className="text-xs text-ink-muted leading-relaxed">
                Você está prestes a remover <strong>{memberToDelete.name}</strong>. Registros com histórico operacional serão desativados para manter a auditoria.
              </p>
            </div>
            <div className="flex items-center gap-3 mt-2">
              <button
                type="button"
                onClick={() => setMemberToDelete(null)}
                className="flex-1 h-11 rounded-xl bg-solid-panel border border-solid-border hover:brightness-95 text-ink font-bold text-[13px] transition-colors cursor-pointer shadow-sm"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onDelete(memberToDelete.id);
                  setMemberToDelete(null);
                }}
                className="flex-1 h-11 rounded-xl bg-danger hover:brightness-110 text-white font-bold text-[13px] transition-colors cursor-pointer shadow-md"
              >
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
