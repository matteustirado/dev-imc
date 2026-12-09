import { useState, useEffect } from 'react';
import { Plus, Edit2, CheckCircle, Trash2, Box, Loader2 } from 'lucide-react';

export function LockerTierConfig({ lockerHook }) {
  const { state, mutations } = lockerHook;
  const { tiers, isLoadingTiers } = state;
  const { saveTierMutation, deleteTierMutation } = mutations;

  const [draftTier, setDraftTier] = useState(null);
  const [expandedTierId, setExpandedTierId] = useState(null);
  const [editingData, setEditingData] = useState(null);
  const [itemToDelete, setItemToDelete] = useState(null);
  const [closingIds, setClosingIds] = useState([]);
  const [errorMsg, setErrorMsg] = useState('');

  const formatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const noSpinnersClass = "[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none";

  const displayedTiers = draftTier ? [draftTier, ...tiers] : tiers;

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        if (expandedTierId || itemToDelete) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();

          if (expandedTierId && editingData?.id?.startsWith('new_')) {
            const idToRemove = editingData.id;
            setClosingIds((prev) => [...prev, idToRemove]);
            setTimeout(() => {
              setDraftTier(null);
              setClosingIds((prev) => prev.filter((c) => c !== idToRemove));
            }, 300);
          }
          setExpandedTierId(null);
          setItemToDelete(null);
          setErrorMsg('');
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [expandedTierId, itemToDelete, editingData]);

  const handleEdit = (tier) => {
    setErrorMsg('');
    setEditingData({ ...tier });
    setExpandedTierId(tier.id);
  };

  const handleAdd = () => {
    setErrorMsg('');
    const newTier = { id: `new_${Date.now()}`, name: '', price: 0, width: 30, height: 30, depth: 40 };
    setDraftTier(newTier);
    setEditingData(newTier);
    setExpandedTierId(null);

    setTimeout(() => {
      setExpandedTierId(newTier.id);
    }, 50);
  };

  const handleSave = () => {
    if (!editingData?.name?.trim()) {
      setErrorMsg('A medida precisa de uma letra ou sigla.');
      return;
    }

    setErrorMsg('');
    saveTierMutation.mutate(
      {
        id: editingData.id.startsWith('new_') ? null : editingData.id,
        name: editingData.name.trim().toUpperCase(),
        price: parseFloat(editingData.price) || 0,
        width: parseInt(editingData.width, 10) || 30,
        height: parseInt(editingData.height, 10) || 30,
        depth: parseInt(editingData.depth, 10) || 40
      },
      {
        onSuccess: () => {
          setDraftTier(null);
          setExpandedTierId(null);
          setEditingData(null);
        },
        onError: (err) => {
          setErrorMsg(err.response?.data?.error || 'Erro ao salvar medida.');
        }
      }
    );
  };

  const handleCancel = (id) => {
    setErrorMsg('');
    setExpandedTierId(null);
    if (id.startsWith('new_')) {
      setClosingIds((prev) => [...prev, id]);
      setTimeout(() => {
        setDraftTier(null);
        setClosingIds((prev) => prev.filter((c) => c !== id));
      }, 300);
    }
  };

  const confirmDelete = () => {
    if (!itemToDelete) return;
    setErrorMsg('');
    deleteTierMutation.mutate(itemToDelete.id, {
      onSuccess: () => {
        setItemToDelete(null);
      },
      onError: (err) => {
        setErrorMsg(err.response?.data?.error || 'Erro ao excluir medida.');
        setItemToDelete(null);
      }
    });
  };

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 relative">

      <div className="flex items-center justify-between mb-6 shrink-0">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-ink">Tabela de Medidas</h2>
          <p className="text-xs text-ink-muted mt-1">Configuração de tamanhos disponíveis para a malha física</p>
        </div>
        <button
          onClick={handleAdd}
          disabled={expandedTierId !== null}
          className="btn-primary h-10! px-5! rounded-full! shadow-lg disabled:opacity-50!"
        >
          <Plus size={16} strokeWidth={2.5} /> Adicionar Nova
        </button>
      </div>

      {errorMsg && (
        <div className="mb-4 px-4 py-3 rounded-2xl bg-danger-soft border border-danger/30 text-danger text-xs font-bold shrink-0">
          {errorMsg}
        </div>
      )}

      <div className="flex-1 overflow-y-auto no-scrollbar pb-10">

        <div className="grid grid-cols-[1.5fr_2fr_1fr_1fr] gap-4 px-5 py-3 mb-2 text-[11px] font-bold text-ink-muted uppercase tracking-wider border-b border-solid-border-strong sticky top-0 bg-solid/80 backdrop-blur-md z-10">
          <span>Letra / Sigla</span>
          <span>Dimensões (L x A x P)</span>
          <span className="text-right">Adicional Check-in</span>
          <span className="text-right pr-2">Ações</span>
        </div>

        <div className="flex flex-col gap-2">
          {isLoadingTiers ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3">
              <Loader2 size={24} className="animate-spin text-accent" />
              <span className="text-xs font-semibold opacity-60">Carregando medidas...</span>
            </div>
          ) : displayedTiers.length === 0 ? (
            <div className="py-12 text-center text-ink-muted text-sm border border-dashed border-solid-border-strong rounded-2xl">
              Nenhuma medida cadastrada. Clique em "Adicionar Nova" para começar.
            </div>
          ) : displayedTiers.map((tier) => {
            const isExpanded = expandedTierId === tier.id;
            const isClosing = closingIds.includes(tier.id);

            const currentName = isExpanded && editingData ? editingData.name : tier.name;
            const currentPrice = isExpanded && editingData ? editingData.price : tier.price;
            const currentWidth = isExpanded && editingData ? editingData.width : tier.width;
            const currentHeight = isExpanded && editingData ? editingData.height : tier.height;
            const currentDepth = isExpanded && editingData ? editingData.depth : tier.depth;

            return (
              <div
                key={tier.id}
                className={`flex flex-col transition-all duration-300 ease-out origin-top ${
                  isClosing ? 'opacity-0 scale-95' : tier.id.startsWith('new_') ? 'animate-in fade-in slide-in-from-top-4' : ''
                }`}
              >

                <div className={`grid transition-all duration-300 ease-out ${isExpanded ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr] opacity-100'}`}>
                  <div className="overflow-hidden">
                    <div className="list-card grid grid-cols-[1.5fr_2fr_1fr_1fr] gap-4 items-center px-5 py-3 group mb-2">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 shrink-0 rounded-xl bg-accent-soft border border-accent/20 text-accent flex items-center justify-center font-black text-base">
                          {tier.name || '?'}
                        </div>
                        <div className="flex flex-col min-w-0">
                          <span className="font-bold uppercase text-ink truncate">{tier.name ? `Tamanho ${tier.name}` : 'Sem Nome'}</span>
                          {typeof tier.lockersCount === 'number' && (
                            <span className="text-[10px] font-semibold text-ink-muted">{tier.lockersCount} armário(s)</span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 text-xs font-semibold text-ink-muted truncate">
                        <Box size={14} className="opacity-50 shrink-0" />
                        {tier.width || 0} x {tier.height || 0} x {tier.depth || 0} cm
                      </div>

                      <div className="text-right">
                        <span className="text-sm font-bold text-success tabular-nums">{formatter.format(Number(tier.price) || 0)}</span>
                      </div>

                      <div className="flex items-center justify-end gap-2 opacity-60 group-hover:opacity-100 transition-opacity">
                        <button onClick={() => handleEdit(tier)} className="w-8 h-8 rounded-full flex items-center justify-center bg-solid hover:bg-accent hover:text-white text-ink-muted transition-colors cursor-pointer border border-solid-border shadow-sm" title="Editar Medida">
                          <Edit2 size={14} />
                        </button>
                        <button onClick={() => setItemToDelete(tier)} className="w-8 h-8 rounded-full flex items-center justify-center bg-solid hover:bg-danger hover:text-white text-ink-muted transition-colors cursor-pointer border border-solid-border shadow-sm" title="Excluir Medida">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className={`grid transition-all duration-300 ease-out ${isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                  <div className="overflow-hidden">
                    <div className="list-card-expanded flex flex-col gap-5 p-6 mb-2 mt-1">
                      <div className="grid grid-cols-2 md:grid-cols-5 gap-5">
                        <div className="col-span-2 md:col-span-1 flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-ink-muted">Letra/Sigla</label>
                          <input
                            type="text"
                            value={currentName}
                            onChange={(e) => setEditingData({ ...editingData, name: e.target.value.toUpperCase() })}
                            placeholder="Ex: VIP"
                            maxLength={5}
                            className="pos-input h-11! rounded-xl! px-3! font-bold text-center uppercase border-accent"
                          />
                        </div>
                        <div className="col-span-2 flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-success">Preço Adicional (Check-in)</label>
                          <div className="relative">
                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-muted font-semibold text-sm">R$</span>
                            <input
                              type="text"
                              value={currentPrice}
                              onChange={(e) => setEditingData({ ...editingData, price: e.target.value.replace(',', '.').replace(/[^0-9.]/g, '') })}
                              placeholder="0.00"
                              className="pos-input h-11! rounded-xl! pl-10! pr-4! tabular-nums font-bold border-success"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-5">
                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-ink-muted">Largura (cm)</label>
                          <input type="number" value={currentWidth} onChange={(e) => setEditingData({ ...editingData, width: e.target.value })} className={`pos-input h-11! rounded-xl! px-3! text-center ${noSpinnersClass}`} />
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-ink-muted">Altura (cm)</label>
                          <input type="number" value={currentHeight} onChange={(e) => setEditingData({ ...editingData, height: e.target.value })} className={`pos-input h-11! rounded-xl! px-3! text-center ${noSpinnersClass}`} />
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-ink-muted">Profundidade (cm)</label>
                          <input type="number" value={currentDepth} onChange={(e) => setEditingData({ ...editingData, depth: e.target.value })} className={`pos-input h-11! rounded-xl! px-3! text-center ${noSpinnersClass}`} />
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-3 mt-2">
                        <button onClick={() => handleCancel(tier.id)} disabled={saveTierMutation.isPending} className="h-10 px-6 rounded-xl bg-solid hover:bg-solid-panel border border-solid-border-strong text-ink font-bold text-sm transition-colors cursor-pointer shadow-sm">
                          Cancelar
                        </button>
                        <button onClick={handleSave} disabled={saveTierMutation.isPending} className="btn-primary h-10! px-8! rounded-xl! flex items-center gap-2 shadow-md">
                          {saveTierMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle size={16} />}
                          Salvar
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

              </div>
            );
          })}
        </div>
      </div>

      {itemToDelete && (
        <div className="absolute inset-0 z-30 bg-black/50 backdrop-blur-sm flex items-center justify-center animate-in fade-in duration-200" onClick={() => setItemToDelete(null)}>
          <div onClick={(e) => e.stopPropagation()} className="surface-solid border border-solid-border-strong p-6 rounded-3xl flex flex-col gap-4 shadow-2xl w-80 animate-in zoom-in-95 duration-200">
            <div className="flex flex-col gap-2 text-center">
              <div className="w-14 h-14 rounded-full bg-danger-soft text-danger flex items-center justify-center mx-auto mb-1">
                <Trash2 size={24} strokeWidth={2.5} />
              </div>
              <h3 className="text-lg font-bold text-ink tracking-tight">Excluir Medida?</h3>
              <p className="text-xs text-ink-muted leading-relaxed">
                Você está prestes a apagar o Tamanho <strong>{itemToDelete.name || '?'}</strong>. Esta ação removerá a medida do sistema.
              </p>
            </div>
            <div className="flex items-center gap-3 mt-2">
              <button onClick={() => setItemToDelete(null)} className="flex-1 h-11 rounded-xl bg-solid-panel border border-solid-border hover:brightness-95 text-ink font-bold text-[13px] transition-colors cursor-pointer shadow-sm">
                Cancelar
              </button>
              <button
                onClick={confirmDelete}
                disabled={deleteTierMutation.isPending}
                className="flex-1 h-11 rounded-xl bg-danger hover:brightness-110 text-white font-bold text-[13px] transition-colors cursor-pointer shadow-md flex items-center justify-center gap-2"
              >
                {deleteTierMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : 'Excluir'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}