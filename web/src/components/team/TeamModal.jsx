import { useEffect, useMemo } from 'react';
import { X, ArrowLeft, UserPlus, CalendarPlus, Briefcase } from 'lucide-react';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { useAuth } from '../../contexts/AuthContext';
import { resolveEffectiveRole } from '../../utils/rbac';
import {
  useTeam,
  INITIAL_FIXED_FORM,
  INITIAL_FREELA_FORM,
  ROLE_OPTIONS,
  SECTOR_POSITIONS,
  SECTOR_OPTIONS,
  SHIFT_OPTIONS,
  SYSTEM_RELEASE_OPTIONS,
  canManageRole,
  isNoSystemAccessPosition,
  generateHash,
  validateCPF
} from './useTeam';
import { useRecruitment } from './useRecruitment';
import { TeamList } from './TeamList';
import { TeamForm } from './TeamForm';
import { TeamBadge } from './TeamBadge';
import { TeamFreelaForm } from './TeamFreelaForm';
import { TeamRecruitment } from './TeamRecruitment';

function isSystemProfile(member) {
  if (!member) return false;
  return (
    member.role === 'SYSTEM' ||
    member.position === 'Sistema' ||
    (member.sector === 'DEV' && member.position === 'Sistema')
  );
}

export function TeamModal({ originRect, onClose }) {
  const { user: currentUser } = useAuth();
  const actorRole = resolveEffectiveRole(currentUser);
  const canAccessRecruitment = ['SUPERVISOR', 'ADMIN', 'DEVELOPER'].includes(actorRole);

  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose);
  const { state, actions, mutations } = useTeam();
  const recruitment = useRecruitment(canAccessRecruitment);
  const { activeTab, viewMode, formData, error, fixedMembers, freelaMembers, isLoading } = state;

  const { collaboratorMembers, systemMembers } = useMemo(() => {
    const collaborators = [];
    const systems = [];
    for (const member of fixedMembers || []) {
      if (isSystemProfile(member)) {
        systems.push(member);
      } else {
        collaborators.push(member);
      }
    }
    return { collaboratorMembers: collaborators, systemMembers: systems };
  }, [fixedMembers]);

  const assignableRoleOptions = useMemo(() => {
    return ROLE_OPTIONS.filter((opt) => {
      if (opt.value === 'DEVELOPER' && actorRole !== 'DEVELOPER') return false;
      return canManageRole(actorRole, opt.value);
    });
  }, [actorRole]);

  const assignableSectorOptions = useMemo(() => {
    return SECTOR_OPTIONS.filter((sector) => {
      if (sector === 'DEV' && actorRole !== 'DEVELOPER') return false;
      if (sector === 'Gerência' && !canManageRole(actorRole, 'ADMIN')) return false;
      if (sector === 'Marketing' && !canManageRole(actorRole, 'MARKETING')) return false;
      return true;
    });
  }, [actorRole]);

  const freelaSectorOptions = useMemo(() => {
    return SECTOR_OPTIONS.filter((sector) => sector !== 'DEV');
  }, []);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        if (viewMode === 'form' || viewMode === 'recruitment') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          actions.setViewMode('list');
          if (viewMode === 'form') {
            actions.setFormData(INITIAL_FIXED_FORM);
          }
        } else {
          e.stopPropagation();
          triggerClose();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [viewMode, triggerClose, actions]);

  const handleEditFixed = (member) => {
    if (!canManageRole(actorRole, member.role, member.position)) return;
    actions.setActiveTab(isSystemProfile(member) ? 'SYSTEM' : 'FIXED');
    actions.setFormData({ ...INITIAL_FIXED_FORM, ...member, password: '' });
    actions.setError('');
    actions.setViewMode('form');
  };

  const handleCreateFixed = () => {
    actions.setActiveTab('FIXED');
    actions.setFormData({ ...INITIAL_FIXED_FORM, nfcHash: generateHash() });
    actions.setError('');
    actions.setViewMode('form');
  };

  const handleEditFreela = (member) => {
    actions.setActiveTab('FREELA');
    actions.setFormData({ ...INITIAL_FREELA_FORM, ...member, dailyRate: String(member.dailyRate || '') });
    actions.setError('');
    actions.setViewMode('form');
  };

  const handleCreateFreela = () => {
    actions.setActiveTab('FREELA');
    actions.setFormData(INITIAL_FREELA_FORM);
    actions.setError('');
    actions.setViewMode('form');
  };

  const handleOpenRecruitment = () => {
    actions.setError('');
    actions.setViewMode('recruitment');
  };

  const handleSaveFixed = (e) => {
    if (e?.preventDefault) e.preventDefault();
    actions.setError('');

    if (!formData.name?.trim()) {
      actions.setError('Informe o nome completo do colaborador.');
      return;
    }

    if (formData.cpf && !validateCPF(formData.cpf)) {
      actions.setError('CPF inválido. Corrija o número antes de prosseguir.');
      return;
    }

    const noSystemAccess = isNoSystemAccessPosition(formData.sector, formData.position) || formData.role === 'NONE';
    if (!noSystemAccess) {
      if (!formData.username?.trim()) {
        actions.setError('Informe o usuário do sistema para este colaborador.');
        return;
      }
      if (!formData.id && (!formData.password || formData.password.trim().length < 6)) {
        actions.setError('A senha de acesso deve possuir no mínimo 6 caracteres.');
        return;
      }
    }

    mutations.saveFixedMutation.mutate(formData);
  };

  const handleSaveFreela = (e) => {
    if (e?.preventDefault) e.preventDefault();
    actions.setError('');
    if (!formData.name?.trim() || !formData.dailyRate) {
      actions.setError('Nome e Valor Combinado são obrigatórios.');
      return;
    }
    if (!formData.shift?.trim()) {
      actions.setError('Informe o horário combinado.');
      return;
    }
    mutations.saveFreelaMutation.mutate(formData);
  };

  const isFormActive = viewMode === 'form';
  const isRecruitmentActive = viewMode === 'recruitment';
  const isSubView = isFormActive || isRecruitmentActive;
  const isFreelaTab = activeTab === 'FREELA';

  const formEntityLabel =
    activeTab === 'FREELA'
      ? 'Freelancer'
      : activeTab === 'SYSTEM'
        ? 'Sistema'
        : 'Colaborador';

  const headerTitle = isRecruitmentActive
    ? 'Recrutamento · Trabalhe Conosco'
    : !isFormActive
      ? 'Gestão de Equipes'
      : formData.id
        ? `Editar ${formEntityLabel}`
        : `Novo ${formEntityLabel}`;

  const headerSubtitle = isRecruitmentActive
    ? 'Currículos e candidaturas recebidas pelo site institucional filtrados por categoria'
    : 'Gestão de acessos, contratos, crachás, sistemas e freelancers';

  const pendingApplicationsCount = recruitment.counts?.RECEIVED || 0;

  const visibleMembers =
    activeTab === 'FREELA'
      ? freelaMembers
      : activeTab === 'SYSTEM'
        ? systemMembers
        : collaboratorMembers;

  const mutationType = isFreelaTab ? 'FREELA' : 'FIXED';

  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/70 backdrop-blur-md pointer-events-auto"
      onClick={(e) => { if (e.target === backdropRef.current) triggerClose(); }}
    >
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="surface-glass-card relative w-full max-w-6xl h-[90vh] rounded-4xl flex flex-col overflow-hidden shadow-2xl"
      >
        <div ref={contentRef} className="flex-1 flex flex-col w-full h-full min-h-0 bg-[radial-gradient(circle_at_top_right,rgba(99,102,241,0.04)_0%,transparent_60%)] relative" style={{ opacity: 0 }}>

          <div className="flex justify-between items-center px-8 py-5 border-b border-current/10 bg-current/5 shrink-0 gap-4">
            <div className="flex items-center gap-5 min-w-0">
              {isSubView ? (
                <button type="button" onClick={() => actions.setViewMode('list')} className="btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer shrink-0">
                  <ArrowLeft size={18} strokeWidth={2.5} />
                </button>
              ) : (
                <button type="button" onClick={triggerClose} className="btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer shrink-0">
                  <X size={18} strokeWidth={2.5} />
                </button>
              )}

              <div className="flex flex-col min-w-0">
                <h1 className="text-xl font-bold tracking-tight leading-tight truncate">{headerTitle}</h1>
                <p className="text-xs opacity-60 mt-0.5 truncate">{headerSubtitle}</p>
              </div>
            </div>

            <div className="flex items-center gap-4 shrink-0">
              {!isSubView && (
                <div className="flex items-center gap-2">
                  {canAccessRecruitment && (
                    <button
                      type="button"
                      onClick={handleOpenRecruitment}
                      className="btn-secondary h-10! px-4! rounded-xl! shadow-sm text-[13px]! whitespace-nowrap bg-solid-card! border-solid-border-strong! relative"
                    >
                      <Briefcase size={16} />
                      <span>Recrutamento</span>
                      {pendingApplicationsCount > 0 && (
                        <span className="ml-1 min-w-5 h-5 px-1.5 rounded-full bg-accent text-white text-[10px] font-black flex items-center justify-center tabular-nums">
                          {pendingApplicationsCount > 99 ? '99+' : pendingApplicationsCount}
                        </span>
                      )}
                    </button>
                  )}
                  <button type="button" onClick={handleCreateFreela} className="btn-secondary h-10! px-4! rounded-xl! shadow-sm text-[13px]! whitespace-nowrap bg-solid-card! border-solid-border-strong!">
                    <CalendarPlus size={16} /> Solicitar Freela
                  </button>
                  <button type="button" onClick={handleCreateFixed} className="btn-primary h-10! px-4! rounded-xl! shadow-md text-[13px]! whitespace-nowrap hidden md:flex">
                    <UserPlus size={16} /> Novo Fixo
                  </button>
                </div>
              )}
              <div className="hidden lg:flex flex-col items-end border-l border-current/10 pl-6">
                <span className="text-xs font-semibold uppercase tracking-wider opacity-60">
                  {isRecruitmentActive
                    ? 'Candidaturas'
                    : activeTab === 'SYSTEM'
                      ? 'Sistemas Ativos'
                      : activeTab === 'FREELA'
                        ? 'Freelancers'
                        : 'Equipe Ativa'}
                </span>
                <span className="text-sm font-bold text-accent tabular">
                  {isRecruitmentActive
                    ? `${recruitment.counts?.ALL || 0} Total`
                    : activeTab === 'SYSTEM'
                      ? `${systemMembers.filter((m) => m.isActive).length} Sistemas`
                      : activeTab === 'FREELA'
                        ? `${freelaMembers.filter((m) => m.isActive).length} Confirmados`
                        : `${collaboratorMembers.filter((m) => m.isActive).length} Fixos`}
                </span>
              </div>
            </div>
          </div>

          <div className="flex-1 min-h-0 relative">
            <div className={`absolute inset-0 flex flex-col transition-all duration-300 ease-out p-8 ${!isSubView ? 'translate-x-0 opacity-100 z-10' : '-translate-x-8 opacity-0 pointer-events-none'}`}>
              <TeamList
                activeTab={activeTab}
                setActiveTab={actions.setActiveTab}
                members={visibleMembers}
                isLoading={isLoading}
                error={error}
                actorId={currentUser?.id}
                actorRole={actorRole}
                onEdit={isFreelaTab ? handleEditFreela : handleEditFixed}
                onToggle={(id) => mutations.toggleMutation.mutate({ id, type: mutationType })}
                isTogglePending={mutations.toggleMutation.isPending}
                onDelete={(id) => mutations.deleteMutation.mutate({ id, type: mutationType })}
                isDeletePending={mutations.deleteMutation.isPending}
              />
            </div>

            <div className={`absolute inset-0 flex flex-col transition-all duration-300 ease-out p-8 ${isFormActive ? 'translate-x-0 opacity-100 z-20' : 'translate-x-8 opacity-0 pointer-events-none'}`}>
              {!isFreelaTab ? (
                <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-8 h-full min-h-0">
                  <TeamForm
                    formData={formData}
                    setFormData={actions.setFormData}
                    error={error}
                    actorRole={actorRole}
                    roleOptions={assignableRoleOptions}
                    sectorOptions={assignableSectorOptions}
                    shiftOptions={SHIFT_OPTIONS}
                    releaseOptions={SYSTEM_RELEASE_OPTIONS}
                    sectorPositions={SECTOR_POSITIONS}
                  />
                  <TeamBadge formData={formData} onSave={handleSaveFixed} isPending={mutations.saveFixedMutation.isPending} />
                </div>
              ) : (
                <TeamFreelaForm
                  formData={formData}
                  setFormData={actions.setFormData}
                  error={error}
                  onSave={handleSaveFreela}
                  isPending={mutations.saveFreelaMutation.isPending}
                  sectorOptions={freelaSectorOptions}
                />
              )}
            </div>

            <div className={`absolute inset-0 flex flex-col transition-all duration-300 ease-out p-8 ${isRecruitmentActive ? 'translate-x-0 opacity-100 z-20' : 'translate-x-8 opacity-0 pointer-events-none'}`}>
              {isRecruitmentActive && <TeamRecruitment recruitment={recruitment} />}
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
