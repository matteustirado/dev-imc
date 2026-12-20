import { useState, useRef, useEffect, useMemo } from 'react';
import {
  Settings2,
  ShieldAlert,
  X,
  CheckCircle,
  Trash2,
  Plus,
  ChevronDown,
  Loader2
} from 'lucide-react';
import { buildLockerColumns } from './useLockers';

export function LockerGridConfig({ lockerHook, onOpenConfig }) {
  const { state, mutations } = lockerHook;
  const { tiers, lockers, isLoading } = state;
  const {
    addLockersBatchMutation,
    updateLockerMutation,
    deleteLockerMutation,
    clearLockersMutation
  } = mutations;

  const noSpinnersClass =
    '[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none';

  const [editingLocker, setEditingLocker] = useState(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [addQty, setAddQty] = useState(10);
  const [addTierId, setAddTierId] = useState('');
  const [isAddDropdownOpen, setIsAddDropdownOpen] = useState(false);
  const [isEditDropdownOpen, setIsEditDropdownOpen] = useState(false);

  const scrollRef = useRef(null);
  const addDropdownRef = useRef(null);
  const editDropdownRef = useRef(null);
  const drag = useRef({ isDown: false, startX: 0, scrollLeft: 0 });

  useEffect(() => {
    if (tiers.length === 0) {
      setAddTierId('');
      return;
    }
    const stillExists = tiers.some((t) => t.id === addTierId);
    if (!addTierId || !stillExists) {
      setAddTierId(tiers[0].id);
    }
  }, [tiers, addTierId]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (addDropdownRef.current && !addDropdownRef.current.contains(event.target)) setIsAddDropdownOpen(false);
      if (editDropdownRef.current && !editDropdownRef.current.contains(event.target)) setIsEditDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        if (isAddDropdownOpen || isEditDropdownOpen) {
          e.preventDefault();
          e.stopPropagation();
          setIsAddDropdownOpen(false);
          setIsEditDropdownOpen(false);
          return;
        }
        if (editingLocker || showClearConfirm) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          if (editingLocker) setEditingLocker(null);
          if (showClearConfirm) setShowClearConfirm(false);
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [editingLocker, showClearConfirm, isAddDropdownOpen, isEditDropdownOpen]);

  const handleAddLockers = () => {
    if (addQty <= 0 || !addTierId) return;
    setErrorMsg('');
    addLockersBatchMutation.mutate(
      { qty: addQty, tierId: addTierId },
      {
        onError: (err) => setErrorMsg(err.response?.data?.error || 'Erro ao adicionar armários.')
      }
    );
  };

  const saveLockerEdits = () => {
    if (!editingLocker) return;
    setErrorMsg('');
    updateLockerMutation.mutate(
      {
        id: editingLocker.id,
        number: editingLocker.number,
        tierId: editingLocker.tierId,
        status: editingLocker.status
      },
      {
        onSuccess: () => setEditingLocker(null),
        onError: (err) => setErrorMsg(err.response?.data?.error || 'Erro ao salvar armário.')
      }
    );
  };

  const handleDeleteSingleLocker = () => {
    if (!editingLocker) return;
    setErrorMsg('');
    deleteLockerMutation.mutate(editingLocker.id, {
      onSuccess: () => setEditingLocker(null),
      onError: (err) => setErrorMsg(err.response?.data?.error || 'Erro ao excluir armário.')
    });
  };

  const handleClearAll = () => {
    setErrorMsg('');
    clearLockersMutation.mutate(undefined, {
      onSuccess: () => setShowClearConfirm(false),
      onError: (err) => {
        setErrorMsg(err.response?.data?.error || 'Erro ao limpar malha.');
        setShowClearConfirm(false);
      }
    });
  };

  const handlePointerDown = (e) => {
    if (e.button !== 0 || e.target.closest('button, input, select, .dropdown-content') || editingLocker || showClearConfirm) return;
    drag.current.isDown = true;
    drag.current.startX = e.pageX - scrollRef.current.offsetLeft;
    drag.current.scrollLeft = scrollRef.current.scrollLeft;
    if (scrollRef.current) scrollRef.current.style.cursor = 'grabbing';
  };
  const handlePointerLeave = () => {
    drag.current.isDown = false;
    if (scrollRef.current) scrollRef.current.style.cursor = 'grab';
  };
  const handlePointerUp = () => {
    drag.current.isDown = false;
    if (scrollRef.current) scrollRef.current.style.cursor = 'grab';
  };
  const handlePointerMove = (e) => {
    if (!drag.current.isDown || editingLocker || showClearConfirm) return;
    e.preventDefault();
    const x = e.pageX - scrollRef.current.offsetLeft;
    const walk = (x - drag.current.startX) * 1.5;
    scrollRef.current.scrollLeft = drag.current.scrollLeft - walk;
  };

  const columns = useMemo(() => buildLockerColumns(lockers, tiers), [lockers, tiers]);
  const getTierName = (id) => tiers.find((t) => t.id === id)?.name || '?';

  return (
    <div className="flex flex-col h-full gap-4 pb-2 min-h-0">
      <div className="surface-solid rounded-3xl p-4 flex flex-wrap items-center justify-between gap-4 shrink-0 shadow-sm border border-solid-border-strong">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 shrink-0 rounded-xl bg-accent-soft text-accent flex items-center justify-center border border-accent/20">
            <Settings2 size={18} />
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-bold text-ink whitespace-nowrap">Construtor de Malha</span>
            <span className="text-xs text-ink-muted">{lockers.length} armários em {columns.length} colunas</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-ink-muted whitespace-nowrap">Adicionar</span>
          <input
            type="number"
            min="1"
            max="200"
            value={addQty}
            onChange={(e) => setAddQty(Number(e.target.value))}
            className={`pos-input w-16! h-10! rounded-xl! text-center! text-sm font-bold px-0! border-solid-border-strong! ${noSpinnersClass}`}
          />
          <span className="text-xs font-semibold text-ink-muted whitespace-nowrap">Tamanho</span>

          <div className="relative" ref={addDropdownRef}>
            <button
              type="button"
              disabled={tiers.length === 0}
              onClick={() => setIsAddDropdownOpen(!isAddDropdownOpen)}
              className={`select-trigger w-32 h-10 rounded-xl bg-solid-card border px-3 text-[13px] font-bold outline-none flex items-center justify-between cursor-pointer transition-colors disabled:opacity-50 ${isAddDropdownOpen ? 'border-accent bg-solid-panel' : 'border-solid-border-strong hover:border-ink/30'}`}
            >
              <span>{tiers.length > 0 ? getTierName(addTierId) : 'Sem medidas'}</span>
              <ChevronDown size={14} className={`transition-transform duration-200 ${isAddDropdownOpen ? 'rotate-180 text-accent' : 'opacity-50'}`} />
            </button>
            {isAddDropdownOpen && (
              <div className="dropdown-content no-scrollbar">
                {tiers.map((t) => (
                  <button key={t.id} type="button" onClick={() => { setAddTierId(t.id); setIsAddDropdownOpen(false); }} className={`dropdown-item ${addTierId === t.id ? 'active' : ''}`}>
                    {t.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            onClick={handleAddLockers}
            disabled={tiers.length === 0 || addLockersBatchMutation.isPending}
            className="btn-primary shrink-0 h-10! px-5! ml-1 rounded-xl! flex items-center gap-1.5 shadow-md disabled:opacity-50"
          >
            {addLockersBatchMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
            Aplicar
          </button>

          <div className="w-px h-6 bg-solid-border-strong mx-2 shrink-0"></div>

          <button
            onClick={() => setShowClearConfirm(true)}
            disabled={lockers.length === 0}
            className="w-10 h-10 shrink-0 rounded-xl bg-danger-soft text-danger hover:bg-danger hover:text-white border border-danger/20 hover:border-danger transition-colors flex items-center justify-center cursor-pointer shadow-sm disabled:opacity-40"
            title="Limpar Malha"
          >
            <Trash2 size={16} />
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="px-4 py-3 rounded-2xl bg-danger-soft border border-danger/30 text-danger text-xs font-bold shrink-0">
          {errorMsg}
        </div>
      )}

      <div className="flex-1 bg-current/5 border border-current/10 rounded-3xl p-6 overflow-hidden relative flex min-h-0">
        <div className="flex flex-col justify-between items-center w-8 border-r border-current/10 pr-3 shrink-0 h-full py-1">
          <span className="text-[10px] font-bold opacity-40">2m</span>
          <div className="flex-1 w-px bg-current/10 my-2 relative">
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 w-3 h-px bg-current/20"></div>
          </div>
          <span className="text-[10px] font-bold opacity-40">0m</span>
        </div>

        {isLoading ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3">
            <Loader2 size={28} className="animate-spin text-accent" />
            <span className="text-xs font-semibold opacity-60">Carregando malha de armários...</span>
          </div>
        ) : tiers.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 text-center px-6">
            <p className="text-sm font-bold text-ink">Nenhuma medida cadastrada</p>
            <p className="text-xs text-ink-muted max-w-sm">Cadastre primeiro os tamanhos e preços dos armários em Medidas & Valores para montar a malha física.</p>
            {onOpenConfig && (
              <button onClick={onOpenConfig} className="btn-primary h-10! px-5! rounded-xl! mt-1">
                Configurar Medidas
              </button>
            )}
          </div>
        ) : lockers.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-2 text-center px-6">
            <p className="text-sm font-bold text-ink">Malha vazia</p>
            <p className="text-xs text-ink-muted">Escolha a quantidade e o tamanho acima e clique em Aplicar para gerar os armários no banco.</p>
          </div>
        ) : (
          <div ref={scrollRef} onPointerDown={handlePointerDown} onPointerLeave={handlePointerLeave} onPointerUp={handlePointerUp} onPointerMove={handlePointerMove} className="flex-1 overflow-x-auto overflow-y-hidden no-scrollbar flex items-stretch gap-3 px-4 cursor-grab active:cursor-grabbing">
            {columns.map((col, colIdx) => {
              const emptySpaceAtTop = 200 - 5 - col.height;

              return (
                <div key={`col-${colIdx}`} className="flex flex-col gap-2.5 h-full shrink-0 w-25">
                  {emptySpaceAtTop > 0 && <div style={{ flex: `${emptySpaceAtTop} 1 0px` }} className="pointer-events-none w-full"></div>}

                  {col.rows.map((row) => (
                    <div key={row.id} style={{ flex: `${row.height} 1 0px` }} className="flex gap-2.5 w-full">
                      {row.items.map((locker) => {
                        const tierName = getTierName(locker.tierId);
                        const isReserved = Boolean(locker.reservedUntil);
                        const isMaintenance = locker.status === 'MAINTENANCE';
                        const isOccupied = locker.status === 'IN_USE';

                        let statusColors = 'bg-solid border border-solid-border-strong text-ink hover:border-accent hover:text-accent shadow-sm';
                        if (isReserved) statusColors = 'bg-amber-500/15 border border-amber-500/50 text-ink';
                        if (isOccupied) statusColors = 'bg-danger border border-danger text-white shadow-md hover:brightness-110';
                        if (isMaintenance) statusColors = 'bg-solid-panel border border-dashed border-solid-border-strong opacity-60 text-ink-muted shadow-none hover:opacity-80';

                        return (
                          <button
                            key={locker.id}
                            aria-label={isReserved ? `Armário #${locker.number} reservado` : undefined}
                            disabled={isReserved}
                            onClick={() => { if (!editingLocker) { setErrorMsg(''); setEditingLocker({ ...locker }); } }}
                            className={`h-full flex-1 rounded-sm flex items-center justify-center gap-1 transition-all cursor-pointer hover:scale-[1.03] active:scale-95 ${statusColors} ${editingLocker ? 'opacity-20 grayscale pointer-events-none' : ''}`}
                          >
                            {isReserved ? <span className="px-1 text-[10px] font-bold">{locker.number} · Reservado</span> : <div className={`flex items-center justify-center gap-0.5 ${row.isHalfWidth ? 'flex-col text-[9px]' : 'flex-row text-[11px]'}`}>
                              <span className={`font-bold tabular-nums leading-none ${isMaintenance ? 'line-through' : ''}`}>{locker.number}</span>
                              {!row.isHalfWidth && <span className={`font-bold opacity-40 leading-none ${isOccupied ? 'text-white' : ''}`}>-</span>}
                              <span className={`font-black uppercase leading-none ${!isOccupied && !isMaintenance ? 'text-accent' : ''} ${isMaintenance ? 'line-through' : ''}`}>{tierName}</span>
                            </div>}
                          </button>
                        );
                      })}
                    </div>
                  ))}

                  <div style={{ flex: '5 1 0px' }} className="pointer-events-none w-full border-t border-solid-border-strong/20 mt-1 opacity-50"></div>
                </div>
              );
            })}
          </div>
        )}

        <div className="absolute top-0 right-0 bottom-0 w-16 bg-linear-to-l from-solid via-solid/80 to-transparent pointer-events-none rounded-r-3xl z-10 backdrop-blur-[2px] mask-[linear-gradient(to_left,black_20%,transparent_100%)]"></div>

        {showClearConfirm && (
          <div className="absolute inset-0 z-30 bg-black/50 backdrop-blur-sm flex items-center justify-center animate-in fade-in duration-200" onClick={() => setShowClearConfirm(false)}>
            <div onClick={(e) => e.stopPropagation()} className="surface-solid border border-solid-border-strong p-6 rounded-3xl flex flex-col gap-4 shadow-2xl w-80 animate-in zoom-in-95 duration-200">
              <div className="flex flex-col gap-2 text-center">
                <div className="w-14 h-14 rounded-full bg-danger-soft text-danger flex items-center justify-center mx-auto mb-1"><Trash2 size={24} strokeWidth={2.5} /></div>
                <h3 className="text-lg font-bold text-ink tracking-tight">Apagar toda a malha?</h3>
                <p className="text-xs text-ink-muted leading-relaxed">Isso removerá todos os {lockers.length} armários mapeados. Essa ação não poderá ser desfeita.</p>
              </div>
              <div className="flex items-center gap-3 mt-2">
                <button onClick={() => setShowClearConfirm(false)} className="flex-1 h-11 rounded-xl bg-solid-panel border border-solid-border hover:brightness-95 text-ink font-bold text-[13px] transition-colors cursor-pointer shadow-sm">Cancelar</button>
                <button onClick={handleClearAll} disabled={clearLockersMutation.isPending} className="flex-1 h-11 rounded-xl bg-danger hover:brightness-110 text-white font-bold text-[13px] transition-colors cursor-pointer shadow-md flex items-center justify-center gap-2">
                  {clearLockersMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : 'Apagar Tudo'}
                </button>
              </div>
            </div>
          </div>
        )}

        {editingLocker && (
          <div className="absolute inset-0 z-20 bg-black/40 backdrop-blur-sm rounded-3xl flex items-center justify-center animate-in fade-in duration-200" onClick={() => setEditingLocker(null)}>
            <div onClick={(e) => e.stopPropagation()} className="surface-solid border border-solid-border-strong p-3 rounded-2xl flex items-center gap-3 shadow-2xl animate-in zoom-in-95 duration-200">
              <input
                type="text"
                value={editingLocker.number}
                onChange={(e) => setEditingLocker({ ...editingLocker, number: e.target.value.replace(/[^0-9]/g, '') })}
                className={`pos-input w-16! h-12! rounded-xl! text-center! text-[15px] font-bold px-0! tabular-nums ${noSpinnersClass}`}
                placeholder="Nº"
              />
              <span className="text-ink-muted font-black px-1">-</span>

              <div className="relative" ref={editDropdownRef}>
                <button type="button" onClick={() => setIsEditDropdownOpen(!isEditDropdownOpen)} className={`select-trigger w-32 h-12 rounded-xl bg-solid-card border px-3 text-[13px] font-bold outline-none flex items-center justify-between cursor-pointer transition-colors ${isEditDropdownOpen ? 'border-accent bg-solid-panel' : 'border-solid-border-strong hover:border-ink/30'}`}>
                  <span>{getTierName(editingLocker.tierId)}</span>
                  <ChevronDown size={14} className={`transition-transform duration-200 ${isEditDropdownOpen ? 'rotate-180 text-accent' : 'opacity-50'}`} />
                </button>
                {isEditDropdownOpen && (
                  <div className="dropdown-content no-scrollbar">
                    {tiers.map((t) => (
                      <button key={t.id} type="button" onClick={() => { setEditingLocker({ ...editingLocker, tierId: t.id }); setIsEditDropdownOpen(false); }} className={`dropdown-item ${editingLocker.tierId === t.id ? 'active' : ''}`}>
                        {t.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={editingLocker.status === 'IN_USE'}
                onClick={() => setEditingLocker({ ...editingLocker, status: editingLocker.status === 'MAINTENANCE' ? 'AVAILABLE' : 'MAINTENANCE' })}
                className={`w-12 h-12 rounded-xl border flex items-center justify-center transition-colors cursor-pointer shadow-sm shrink-0 disabled:opacity-40 disabled:cursor-not-allowed ${editingLocker.status === 'MAINTENANCE' ? 'bg-warning border-warning text-white' : 'bg-solid-panel border-solid-border-strong text-ink hover:text-warning'}`}
                title={editingLocker.status === 'MAINTENANCE' ? 'Liberar Armário' : 'Colocar em Manutenção'}
              >
                <ShieldAlert size={18} />
              </button>

              <button
                type="button"
                disabled={editingLocker.status === 'IN_USE' || deleteLockerMutation.isPending}
                onClick={handleDeleteSingleLocker}
                className="w-12 h-12 rounded-xl bg-danger-soft border border-danger/20 text-danger hover:bg-danger hover:text-white flex items-center justify-center transition-colors cursor-pointer shadow-sm shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                title="Excluir Armário"
              >
                {deleteLockerMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={18} />}
              </button>

              <div className="w-px h-8 bg-solid-border-strong mx-1 shrink-0"></div>
              <button onClick={saveLockerEdits} disabled={updateLockerMutation.isPending} className="btn-primary shrink-0 h-12! px-6! rounded-xl! flex items-center justify-center gap-2 shadow-md">
                {updateLockerMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle size={16} />}
                Salvar
              </button>
              <button onClick={() => setEditingLocker(null)} className="w-12 h-12 shrink-0 rounded-xl bg-solid-panel border border-solid-border hover:bg-danger hover:text-white text-ink-muted transition-colors flex items-center justify-center cursor-pointer shadow-sm"><X size={18} /></button>
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center justify-center gap-8 pt-1 shrink-0">
        <span className="flex items-center gap-2 text-xs font-semibold text-ink-muted"><div className="w-3 h-3 rounded-xs bg-solid border border-solid-border-strong"></div> Livre</span>
        <span className="flex items-center gap-2 text-xs font-semibold text-ink-muted"><div className="w-3 h-3 rounded-xs bg-danger border border-danger shadow-sm"></div> Ocupado</span>
        <span className="flex items-center gap-2 text-xs font-semibold text-ink-muted"><div className="w-3 h-3 rounded-xs bg-solid-panel border border-dashed border-solid-border-strong"></div> Manutenção</span>
      </div>
    </div>
  );
}