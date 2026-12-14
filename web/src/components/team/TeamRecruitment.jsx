import { useState, useMemo } from 'react';
import {
  Search,
  Download,
  FileText,
  Mail,
  Phone,
  AtSign,
  Calendar,
  Trash2,
  Loader2,
  Check,
  Briefcase,
  MessageSquare,
  X
} from 'lucide-react';
import {
  RECRUITMENT_STATUS_OPTIONS,
  formatBytes,
  formatApplicationDate
} from './useRecruitment';

function getStatusMeta(status) {
  return (
    RECRUITMENT_STATUS_OPTIONS.find((opt) => opt.value === status) ||
    RECRUITMENT_STATUS_OPTIONS[0]
  );
}

export function TeamRecruitment({ recruitment }) {
  const {
    applications,
    areas,
    counts,
    isLoading,
    downloadingId,
    actionError,
    setActionError,
    downloadResume,
    updateMutation,
    deleteMutation
  } = recruitment;

  const [selectedArea, setSelectedArea] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [notesDirty, setNotesDirty] = useState(false);
  const [appToDelete, setAppToDelete] = useState(null);

  const filteredApplications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return applications.filter((app) => {
      if (selectedArea !== 'ALL' && app.area !== selectedArea) return false;
      if (selectedStatus !== 'ALL' && app.status !== selectedStatus) return false;
      if (!q) return true;
      const haystack = `${app.fullName} ${app.email} ${app.protocol} ${app.area} ${app.username || ''} ${app.fullPhone || ''}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [applications, selectedArea, selectedStatus, searchQuery]);

  const activeApplication = useMemo(() => {
    if (!filteredApplications.length) return null;
    if (selectedId) {
      const found = filteredApplications.find((a) => a.id === selectedId);
      if (found) return found;
    }
    return filteredApplications[0];
  }, [filteredApplications, selectedId]);

  const currentNotesValue = notesDirty
    ? notesDraft
    : (activeApplication?.internalNotes || '');

  const handleSelectApplication = (app) => {
    setSelectedId(app.id);
    setNotesDraft(app.internalNotes || '');
    setNotesDirty(false);
    setActionError('');
  };

  const handleStatusChange = (nextStatus) => {
    if (!activeApplication || updateMutation.isPending) return;
    updateMutation.mutate({
      id: activeApplication.id,
      status: nextStatus,
      internalNotes: currentNotesValue
    });
  };

  const handleSaveNotes = () => {
    if (!activeApplication || updateMutation.isPending) return;
    updateMutation.mutate(
      {
        id: activeApplication.id,
        status: activeApplication.status,
        internalNotes: currentNotesValue
      },
      {
        onSuccess: () => {
          setNotesDirty(false);
        }
      }
    );
  };

  const handleConfirmDelete = () => {
    if (!appToDelete) return;
    const idToRemove = appToDelete.id;
    deleteMutation.mutate(idToRemove, {
      onSuccess: () => {
        if (selectedId === idToRemove) {
          setSelectedId(null);
          setNotesDirty(false);
        }
        setAppToDelete(null);
      }
    });
  };

  const areaChips = ['ALL', ...areas];

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 relative gap-4">

      <div className="bg-solid-panel rounded-3xl p-3.5 flex flex-col gap-3 shrink-0 shadow-sm border border-solid-border-strong">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar flex-1 py-0.5">
            {areaChips.map((area) => {
              const isSelected = selectedArea === area;
              return (
                <button
                  key={area}
                  type="button"
                  onClick={() => setSelectedArea(area)}
                  className={`h-9 px-4 rounded-xl text-xs font-bold transition-all shrink-0 border cursor-pointer ${
                    isSelected
                      ? 'bg-(--color-ink) text-(--color-solid) border-(--color-solid) shadow-sm'
                      : 'bg-(--color-solid-card) border-(--color-solid-border-strong) text-(--color-ink-muted) hover:text-(--color-ink) hover:border-(--color-ink)'
                  }`}
                >
                  {area === 'ALL' ? 'Todas as Categorias' : area}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-72 shrink-0">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 opacity-45 text-ink" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar nome, protocolo ou área..."
              className="pos-input w-full h-9! rounded-xl! pl-9! pr-8! text-xs font-semibold bg-(--color-solid-card)! border-(--color-solid-border-strong)!"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 opacity-50 hover:opacity-100 cursor-pointer"
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1 border-t border-solid-border">
          <button
            type="button"
            onClick={() => setSelectedStatus('ALL')}
            className={`h-8 px-3 rounded-lg text-[11px] font-bold transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
              selectedStatus === 'ALL'
                ? 'bg-accent text-white shadow-sm'
                : 'bg-solid-card text-ink-muted hover:text-ink'
            }`}
          >
            <span>Todos</span>
            <span className="opacity-75 tabular-nums">({counts.ALL || 0})</span>
          </button>
          {RECRUITMENT_STATUS_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setSelectedStatus(opt.value)}
              className={`h-8 px-3 rounded-lg text-[11px] font-bold transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
                selectedStatus === opt.value
                  ? 'bg-accent text-white shadow-sm'
                  : 'bg-solid-card text-ink-muted hover:text-ink'
              }`}
            >
              <span>{opt.label}</span>
              <span className="opacity-75 tabular-nums">({counts[opt.value] || 0})</span>
            </button>
          ))}
        </div>
      </div>

      {actionError && (
        <div className="px-4 py-3 rounded-2xl bg-danger-soft border border-danger/30 text-danger text-xs font-bold shrink-0">
          {actionError}
        </div>
      )}

      {isLoading ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3">
          <Loader2 size={26} className="animate-spin text-accent" />
          <span className="text-sm font-semibold opacity-60">Carregando candidaturas...</span>
        </div>
      ) : filteredApplications.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-center border border-dashed border-solid-border-strong rounded-3xl p-8">
          <div className="w-14 h-14 rounded-2xl bg-solid-panel flex items-center justify-center text-ink-muted">
            <Briefcase size={26} />
          </div>
          <div>
            <p className="text-sm font-bold text-ink">Nenhuma candidatura encontrada</p>
            <p className="text-xs text-ink-muted mt-1">
              Os currículos enviados pelo formulário Trabalhe Conosco do site aparecerão listados aqui.
            </p>
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1fr_420px] gap-5 overflow-hidden">

          <div className="flex flex-col gap-2 overflow-y-auto no-scrollbar pr-1 pb-6 min-h-0">
            {filteredApplications.map((app) => {
              const isSelected = activeApplication?.id === app.id;
              const statusMeta = getStatusMeta(app.status);
              const isDownloadingThis = downloadingId === app.id;

              return (
                <div
                  key={app.id}
                  onClick={() => handleSelectApplication(app)}
                  className={`list-card p-4 flex items-center justify-between gap-4 cursor-pointer transition-all border ${
                    isSelected
                      ? 'border-accent bg-accent/10 shadow-md'
                      : 'border-solid-border hover:border-solid-border-strong'
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    <div className="w-11 h-11 rounded-2xl bg-solid-panel border border-solid-border-strong flex items-center justify-center text-xs font-black text-accent shrink-0">
                      {app.fullName.substring(0, 2).toUpperCase()}
                    </div>
                    <div className="flex flex-col min-w-0 flex-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <strong className="text-sm font-bold text-ink truncate">{app.fullName}</strong>
                        <span className="text-[10px] font-mono font-bold opacity-55 shrink-0">
                          {app.protocol}
                        </span>
                      </div>
                      <div className="flex items-center flex-wrap gap-x-2.5 gap-y-0.5 mt-1 text-[11px] font-semibold text-ink-muted">
                        <span className="text-ink font-bold">{app.area}</span>
                        <span>·</span>
                        <span className="truncate">{app.email}</span>
                        <span>·</span>
                        <span className="tabular-nums">{formatApplicationDate(app.createdAt)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wide border ${statusMeta.badgeClass}`}>
                      {statusMeta.label}
                    </span>
                    <button
                      type="button"
                      disabled={isDownloadingThis}
                      onClick={(e) => {
                        e.stopPropagation();
                        downloadResume(app);
                      }}
                      className="w-9 h-9 rounded-xl bg-solid border border-solid-border hover:bg-accent hover:text-white text-ink-muted flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                      title="Baixar Currículo (.pdf)"
                    >
                      {isDownloadingThis ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {activeApplication && (
            <div className="surface-solid rounded-3xl border border-solid-border-strong p-5 flex flex-col gap-4 min-h-0 overflow-y-auto no-scrollbar shadow-lg">
              <div className="flex items-start justify-between gap-3 border-b border-solid-border pb-4">
                <div className="min-w-0">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-accent">
                    {activeApplication.protocol} · {activeApplication.area}
                  </span>
                  <h3 className="text-lg font-black tracking-tight text-ink leading-tight mt-0.5 wrap-break-word">
                    {activeApplication.fullName}
                  </h3>
                  <span className="text-[11px] font-semibold text-ink-muted flex items-center gap-1.5 mt-1 tabular-nums">
                    <Calendar size={12} /> Recebido em {formatApplicationDate(activeApplication.createdAt)}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setAppToDelete(activeApplication)}
                  disabled={deleteMutation.isPending}
                  className="w-9 h-9 rounded-xl bg-solid-panel border border-solid-border hover:bg-danger hover:text-white text-ink-muted flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  title="Excluir candidatura"
                >
                  <Trash2 size={15} />
                </button>
              </div>

              <div className="flex flex-col gap-2 text-xs font-semibold">
                <div className="flex items-center gap-2.5 text-ink">
                  <Mail size={14} className="text-accent shrink-0" />
                  <a href={`mailto:${activeApplication.email}`} className="truncate hover:underline">
                    {activeApplication.email}
                  </a>
                </div>
                {activeApplication.fullPhone && (
                  <div className="flex items-center gap-2.5 text-ink">
                    <Phone size={14} className="text-success shrink-0" />
                    <span className="tabular-nums">{activeApplication.fullPhone}</span>
                  </div>
                )}
                {activeApplication.username && (
                  <div className="flex items-center gap-2.5 text-ink-muted">
                    <AtSign size={14} className="text-accent shrink-0" />
                    <span>Conta do site: @{activeApplication.username}</span>
                  </div>
                )}
              </div>

              <div className="p-3.5 rounded-2xl bg-solid-panel border border-solid-border-strong flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-danger-soft text-danger flex items-center justify-center shrink-0">
                    <FileText size={18} />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <strong className="text-xs font-bold text-ink truncate">
                      {activeApplication.resumeOriginalName}
                    </strong>
                    <span className="text-[11px] font-semibold text-ink-muted tabular-nums">
                      PDF · {formatBytes(activeApplication.resumeSize)}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={downloadingId === activeApplication.id}
                  onClick={() => downloadResume(activeApplication)}
                  className="btn-primary h-9! px-3.5! rounded-xl! text-xs! font-bold shrink-0 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {downloadingId === activeApplication.id ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Download size={14} />
                  )}
                  Baixar PDF
                </button>
              </div>

              {activeApplication.message && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
                    <MessageSquare size={12} /> Mensagem do Candidato
                  </span>
                  <div className="p-3.5 rounded-2xl bg-solid-panel border border-solid-border text-xs leading-relaxed text-ink whitespace-pre-wrap max-h-36 overflow-y-auto no-scrollbar">
                    {activeApplication.message}
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                  Status do Processo
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {RECRUITMENT_STATUS_OPTIONS.map((opt) => {
                    const isCurrent = activeApplication.status === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={updateMutation.isPending}
                        onClick={() => handleStatusChange(opt.value)}
                        className={`h-8 px-3 rounded-xl text-[11px] font-bold border transition-all cursor-pointer disabled:opacity-50 ${
                          isCurrent
                            ? 'bg-(--color-ink) text-(--color-solid) border-(--color-solid) shadow-sm'
                            : 'bg-solid-panel border-solid-border-strong text-ink-muted hover:text-ink'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-2 mt-auto pt-2 border-t border-solid-border">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                    Notas Internas (RH / Equipe)
                  </label>
                  {activeApplication.reviewedBy && (
                    <span className="text-[10px] font-semibold text-ink-muted truncate max-w-44">
                      Revisado por {activeApplication.reviewedBy.name}
                    </span>
                  )}
                </div>
                <textarea
                  rows={3}
                  value={currentNotesValue}
                  onChange={(e) => {
                    setNotesDraft(e.target.value);
                    setNotesDirty(true);
                  }}
                  placeholder="Registre observações da entrevista, disponibilidade ou parecer..."
                  className="pos-input py-2.5! px-3.5! rounded-2xl! text-xs font-medium resize-none"
                />
                <button
                  type="button"
                  disabled={!notesDirty || updateMutation.isPending}
                  onClick={handleSaveNotes}
                  className="btn-primary h-10! rounded-xl! text-xs! font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  {updateMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                  Salvar Anotações
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {appToDelete && (
        <div
          className="absolute inset-0 z-30 bg-black/50 backdrop-blur-sm flex items-center justify-center animate-in fade-in duration-200"
          onClick={() => setAppToDelete(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="surface-solid border border-solid-border-strong p-6 rounded-3xl flex flex-col gap-4 shadow-2xl w-80 animate-in zoom-in-95 duration-200"
          >
            <div className="flex flex-col gap-2 text-center">
              <div className="w-14 h-14 rounded-full bg-danger-soft text-danger flex items-center justify-center mx-auto mb-1">
                <Trash2 size={24} strokeWidth={2.5} />
              </div>
              <h3 className="text-lg font-bold text-ink tracking-tight">Excluir Candidatura?</h3>
              <p className="text-xs text-ink-muted leading-relaxed">
                O cadastro de <strong>{appToDelete.fullName}</strong> e o arquivo PDF do currículo serão removidos permanentemente.
              </p>
            </div>
            <div className="flex items-center gap-3 mt-2">
              <button
                type="button"
                onClick={() => setAppToDelete(null)}
                className="flex-1 h-11 rounded-xl bg-solid-panel border border-solid-border hover:brightness-95 text-ink font-bold text-[13px] transition-colors cursor-pointer shadow-sm"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleteMutation.isPending}
                onClick={handleConfirmDelete}
                className="flex-1 h-11 rounded-xl bg-danger hover:brightness-110 text-white font-bold text-[13px] transition-colors cursor-pointer shadow-md disabled:opacity-50"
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