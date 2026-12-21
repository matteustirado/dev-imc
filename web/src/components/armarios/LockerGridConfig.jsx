import { useState, useRef, useEffect, useMemo } from 'react';
import {
  ShieldAlert,
  X,
  CheckCircle,
  Trash2,
  Plus,
  ChevronDown,
  Loader2
} from 'lucide-react';
import { buildLockerColumns } from './useLockers';
import { LockerBoard, LockerLegend, LockerTile } from './LockerVisuals';

export function LockerGridConfig({ lockerHook, onOpenConfig, active = true }) {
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

  const addDropdownRef = useRef(null);
  const editDropdownRef = useRef(null);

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
    if (!active) return;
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
  }, [active, editingLocker, showClearConfirm, isAddDropdownOpen, isEditDropdownOpen]);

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

  const columns = useMemo(() => buildLockerColumns(lockers, tiers), [lockers, tiers]);
  const getTierName = (id) => tiers.find((t) => t.id === id)?.name || '?';
  const alertAction = editingLocker?.status === 'MAINTENANCE' ? 'Liberar armário' : 'Colocar em manutenção';

  const tierSelect = (ref, value, open, toggle, choose, name) => (
    <div className="lockers-select-wrap" ref={ref}>
      <button
        type="button"
        disabled={tiers.length === 0}
        onClick={toggle}
        className="lockers-select disabled:opacity-50"
        aria-label={name + ': ' + (tiers.length ? getTierName(value) : 'sem medidas')}
        aria-expanded={open}
      >
        <span className="truncate">{tiers.length ? getTierName(value) : 'Sem medidas'}</span>
        <ChevronDown size={15} className={open ? 'rotate-180' : ''} aria-hidden="true" />
      </button>
      {open && (
        <div className="dropdown-content no-scrollbar">
          {tiers.map((t) => (
            <button key={t.id} type="button" onClick={() => choose(t.id)}
              className={`dropdown-item ${value === t.id ? 'active' : ''}`}
            >{t.name}</button>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="lockers-stack">
      <div className="lockers-toolbar">
        <div className="lockers-toolbar-info">
          <strong>Malha de armários</strong>
          <small>{lockers.length} armários · {columns.length} colunas</small>
        </div>
        <div className="lockers-add">
          <label className="lockers-label">
            Quantidade
            <input type="number" min="1" max="200" value={addQty}
              onChange={(e) => setAddQty(Number(e.target.value))}
              className={`pos-input lockers-input text-center tabular-nums ${noSpinnersClass}`}
            />
          </label>
          <div className="lockers-label">
            <span>Medida</span>
            {tierSelect(addDropdownRef, addTierId, isAddDropdownOpen, () => setIsAddDropdownOpen(!isAddDropdownOpen), (id) => {
              setAddTierId(id);
              setIsAddDropdownOpen(false);
            }, 'Medida dos novos armários')}
          </div>
          <button type="button" onClick={handleAddLockers}
            disabled={tiers.length === 0 || addLockersBatchMutation.isPending}
            className="btn-primary lockers-action px-3 disabled:opacity-50"
          >
            {addLockersBatchMutation.isPending ? <Loader2 size={15} className="animate-spin" /> : <Plus size={16} aria-hidden="true" />}
            Adicionar
          </button>
          <button type="button" onClick={() => setShowClearConfirm(true)} disabled={lockers.length === 0}
            className="btn-secondary lockers-icon text-danger hover:text-danger disabled:opacity-40"
            title="Limpar malha" aria-label="Limpar malha"
          ><Trash2 size={16} /></button>
        </div>
      </div>

      {errorMsg && !editingLocker && <p role="alert" className="lockers-notice">{errorMsg}</p>}

      <LockerBoard columns={columns} renderLocker={!isLoading && tiers.length && lockers.length ? (locker, row) => (
        <LockerTile
          key={locker.id}
          locker={locker}
          tierName={getTierName(locker.tierId)}
          half={row.isHalfWidth}
          disabled={Boolean(locker.reservedUntil) || Boolean(editingLocker)}
          onClick={() => {
            if (!editingLocker) {
              setErrorMsg('');
              setIsEditDropdownOpen(false);
              setEditingLocker({ ...locker });
            }
          }}
        />
      ) : null}>
        {isLoading ? (
          <div className="flex items-center gap-2" role="status"><Loader2 size={20} className="animate-spin" />Carregando armários…</div>
        ) : tiers.length === 0 ? (
          <div className="space-y-2">
            <strong>Nenhuma medida cadastrada</strong>
            <p className="text-sm">Cadastre uma medida antes de montar a malha.</p>
            {onOpenConfig && <button type="button" onClick={onOpenConfig} className="btn-primary lockers-action px-4">Configurar medidas</button>}
          </div>
        ) : (
          <div><strong>Malha vazia</strong><p className="mt-1 text-sm">Escolha a quantidade e a medida para adicionar armários.</p></div>
        )}
      </LockerBoard>
      <LockerLegend />

      {showClearConfirm && (
        <div className="lockers-overlay" onClick={() => setShowClearConfirm(false)}>
          <div role="alertdialog" aria-modal="true" aria-label="Apagar toda a malha"
            onClick={(e) => e.stopPropagation()} className="lockers-dialog flex flex-col gap-3"
          >
            <div className="flex items-center gap-2 text-danger"><Trash2 size={20} /><h3 className="text-base font-bold">Apagar toda a malha?</h3></div>
            <p className="text-sm text-work-muted">Isso removerá todos os {lockers.length} armários mapeados. Essa ação não pode ser desfeita.</p>
            <div className="lockers-dialog-actions">
              <button type="button" onClick={() => setShowClearConfirm(false)} className="btn-secondary lockers-action px-3" autoFocus>Cancelar</button>
              <button type="button" onClick={handleClearAll} disabled={clearLockersMutation.isPending}
                className="lockers-action rounded-xl bg-danger px-4 text-white font-bold disabled:opacity-50"
              >
                {clearLockersMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : 'Apagar tudo'}
              </button>
            </div>
          </div>
        </div>
      )}

      {editingLocker && (
        <div className="lockers-overlay" onClick={() => setEditingLocker(null)}>
          <div role="dialog" aria-modal="true" aria-label="Editar armário"
            onClick={(e) => e.stopPropagation()} className="lockers-dialog flex flex-col gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold">Editar armário</h3>
              <button type="button" onClick={() => setEditingLocker(null)} className="btn-secondary lockers-icon" aria-label="Fechar edição"><X size={17} /></button>
            </div>

            <div className="lockers-dialog-form">
              <label className="lockers-label">
                Número
                <input type="text" inputMode="numeric" value={editingLocker.number}
                  onChange={(e) => setEditingLocker({ ...editingLocker, number:e.target.value.replace(/[^0-9]/g, '') })}
                  className="pos-input lockers-input px-3 tabular-nums" autoFocus
                />
              </label>
              <div className="lockers-label">
                <span>Medida</span>
                {tierSelect(editDropdownRef, editingLocker.tierId, isEditDropdownOpen, () => setIsEditDropdownOpen(!isEditDropdownOpen), (id) => {
                  setEditingLocker({ ...editingLocker, tierId:id });
                  setIsEditDropdownOpen(false);
                }, 'Medida do armário')}
              </div>
            </div>
            {errorMsg && <p role="alert" className="lockers-notice">{errorMsg}</p>}
            <div className="lockers-dialog-actions">
              <button type="button" disabled={editingLocker.status === 'IN_USE'}
                onClick={() => setEditingLocker({ ...editingLocker, status:editingLocker.status === 'MAINTENANCE' ? 'AVAILABLE' : 'MAINTENANCE' })}
                className="btn-secondary lockers-icon disabled:opacity-40"
                aria-label={alertAction} title={alertAction}
                aria-pressed={editingLocker.status === 'MAINTENANCE'}
              ><ShieldAlert size={18} /></button>
              <button type="button" disabled={editingLocker.status === 'IN_USE' || deleteLockerMutation.isPending}
                onClick={handleDeleteSingleLocker} className="btn-secondary lockers-icon text-danger disabled:opacity-40"
                aria-label="Excluir armário" title="Excluir armário"
              >{deleteLockerMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={18} />}</button>
              <button type="button" onClick={saveLockerEdits} disabled={updateLockerMutation.isPending}
                className="btn-primary lockers-action px-4 disabled:opacity-50"
              >{updateLockerMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle size={16} />}Salvar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
