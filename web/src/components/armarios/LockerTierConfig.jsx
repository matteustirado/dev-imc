import { useState, useEffect } from 'react';
import { Plus, Edit2, CheckCircle, Trash2, Box, Loader2 } from 'lucide-react';

export function LockerTierConfig({ lockerHook, active = true }) {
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
    if (!active) return;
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
  }, [active, expandedTierId, itemToDelete, editingData]);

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
    <div className="lockers-stack">
      <div className="lockers-toolbar">
        <div className="lockers-toolbar-info">
          <strong>Tabela de medidas</strong>
          <small>Dimensões e adicional por tamanho</small>
        </div>
        <button type="button" onClick={handleAdd} disabled={expandedTierId !== null}
          className="btn-primary lockers-action px-4 disabled:opacity-50"
        ><Plus size={16} aria-hidden="true" />Nova medida</button>
      </div>

      {errorMsg && <p role="alert" className="lockers-notice">{errorMsg}</p>}

      <div className="lockers-tier-row lockers-tier-heading px-3 py-1 text-xs font-semibold text-work-muted" aria-hidden="true">
        <span>Medida</span><span>Dimensões (L × A × P)</span><span>Adicional</span><span>Ações</span>
      </div>

      {isLoadingTiers ? (
        <p className="lockers-notice flex items-center gap-2" role="status"><Loader2 size={18} className="animate-spin" />Carregando medidas…</p>
      ) : displayedTiers.length === 0 ? (
        <p className="lockers-notice">Nenhuma medida cadastrada.</p>
      ) : displayedTiers.map((tier) => {
        const isExpanded = expandedTierId === tier.id;
        const isClosing = closingIds.includes(tier.id);
        const data = isExpanded && editingData ? editingData : tier;

        return (
          <div key={tier.id} className={`transition-opacity ${isClosing ? 'opacity-0' : ''}`}>
            {!isExpanded ? (
              <div className="lockers-tier-row lockers-tier-card">
                <div className="min-w-0">
                  <strong className="block truncate text-sm">{tier.name ? `Tamanho ${tier.name}` : 'Sem nome'}</strong>
                  {typeof tier.lockersCount === 'number' && <span className="text-xs text-work-muted">{tier.lockersCount} armário(s)</span>}
                </div>
                <div className="text-xs text-work-muted flex items-center gap-1.5 min-w-0">
                  <Box size={14} className="shrink-0" aria-hidden="true" />
                  <span>{tier.width || 0} × {tier.height || 0} × {tier.depth || 0} cm</span>
                </div>
                <div className="lockers-tier-price text-sm font-bold tabular-nums">{formatter.format(Number(tier.price) || 0)}</div>
                <div className="lockers-tier-actions">
                  <button type="button" onClick={() => handleEdit(tier)} className="btn-secondary lockers-icon" aria-label={`Editar medida ${tier.name || 'sem nome'}`} title="Editar medida"><Edit2 size={15} /></button>
                  <button type="button" onClick={() => setItemToDelete(tier)} className="btn-secondary lockers-icon text-danger" aria-label={`Excluir medida ${tier.name || 'sem nome'}`} title="Excluir medida"><Trash2 size={15} /></button>
                </div>
              </div>
            ) : (
              <section className="lockers-tier-card flex flex-col gap-3" aria-label="Editar medida">
                <div className="grid grid-cols-2 gap-2 sm:gap-3">
                  <label className="lockers-label">
                    Letra ou sigla
                    <input type="text" value={data.name} onChange={(e) => setEditingData({ ...editingData, name:e.target.value.toUpperCase() })}
                      placeholder="Ex.: VIP" maxLength={5} className="pos-input lockers-input px-3 uppercase" autoFocus
                    />
                  </label>
                  <label className="lockers-label">
                    Adicional no check-in
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-work-muted">R$</span>
                      <input type="text" inputMode="decimal" value={data.price}
                        onChange={(e) => setEditingData({ ...editingData, price:e.target.value.replace(',', '.').replace(/[^0-9.]/g, '') })}
                        placeholder="0,00" className="pos-input lockers-input pl-8 pr-2 tabular-nums"
                      />
                    </div>
                  </label>
                </div>
                <fieldset className="grid grid-cols-3 gap-2 sm:gap-3 min-w-0">
                  <legend className="mb-1 text-xs font-semibold text-work-muted">Dimensões (cm)</legend>
                  {[
                    ['width', 'Largura'], ['height', 'Altura'], ['depth', 'Profundidade']
                  ].map(([key, label]) => (
                    <label className="lockers-label" key={key}>{label}
                      <input type="number" value={data[key]} onChange={(e) => setEditingData({ ...editingData, [key]:e.target.value })}
                        className={`pos-input lockers-input px-2 text-center tabular-nums ${noSpinnersClass}`} />
                    </label>
                  ))}
                </fieldset>
                <div className="lockers-dialog-actions">
                  <button type="button" onClick={() => handleCancel(tier.id)} disabled={saveTierMutation.isPending} className="btn-secondary lockers-action px-3">Cancelar</button>
                  <button type="button" onClick={handleSave} disabled={saveTierMutation.isPending} className="btn-primary lockers-action px-4">
                    {saveTierMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle size={16} />}Salvar
                  </button>
                </div>
              </section>
            )}
          </div>
        );
      })}

      {itemToDelete && (
        <div className="lockers-overlay" onClick={() => setItemToDelete(null)}>
          <div role="alertdialog" aria-modal="true" aria-label="Excluir medida" className="lockers-dialog flex flex-col gap-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 text-danger"><Trash2 size={20} /><h3 className="text-base font-bold">Excluir medida?</h3></div>
            <p className="text-sm text-work-muted">A medida <strong>{itemToDelete.name || '?'}</strong> será removida do sistema.</p>
            <div className="lockers-dialog-actions">
              <button type="button" onClick={() => setItemToDelete(null)} className="btn-secondary lockers-action px-3" autoFocus>Cancelar</button>
              <button type="button" onClick={confirmDelete} disabled={deleteTierMutation.isPending} className="lockers-action rounded-xl bg-danger px-4 text-white font-bold disabled:opacity-50">
                {deleteTierMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : 'Excluir'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
