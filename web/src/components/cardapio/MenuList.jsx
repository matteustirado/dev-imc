import { useState, useRef, useEffect } from 'react';
import { Loader2, Edit2, Ban, Trash2, CheckCircle2, X as XIcon, Plus, ChevronDown, FileEdit } from 'lucide-react';
import { useDragToScroll } from '../../hooks/useDragToScroll';

export function MenuList({
  items,
  allItems,
  isLoading,
  activeGroup,
  setActiveGroup,
  activeCategory,
  setActiveCategory,
  menuGroups,
  onEdit,
  onToggleAvailability,
  isTogglePending,
  onDelete,
  isDeletePending,
  onAddPromo,
  onRemovePromo
}) {
  const formatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const isPromoView = activeGroup === 'Descontos' && activeCategory !== 'Todos';

  const [selectedProductToAdd, setSelectedProductToAdd] = useState('');
  const [isGroupOpen, setIsGroupOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState(null);
  const [promoToRemove, setPromoToRemove] = useState(null);

  const groupRef = useRef(null);
  const groupListDrag = useDragToScroll('y');
  const catsDrag = useDragToScroll('x');
  const mainListDrag = useDragToScroll('y');

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (groupRef.current && !groupRef.current.contains(e.target)) setIsGroupOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        if (itemToDelete || promoToRemove || isGroupOpen) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          setItemToDelete(null);
          setPromoToRemove(null);
          setIsGroupOpen(false);
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [itemToDelete, promoToRemove, isGroupOpen]);

  const handleAddPromo = () => {
    if (!selectedProductToAdd) return;
    onAddPromo(selectedProductToAdd, activeCategory);
    setSelectedProductToAdd('');
  };

  const handleOptionClick = (group) => {
    setActiveGroup(group);
    setIsGroupOpen(false);
  };

  const availableToAdd = allItems.filter((item) => !item.isDraft && !item.promotions?.includes(activeCategory));
  const currentCategories = menuGroups[activeGroup] || [];

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 relative">
      <div className="bg-solid-panel rounded-3xl p-3 flex items-center gap-4 mb-5 shrink-0 shadow-sm border border-solid-border-strong">
        <div className="relative shrink-0" ref={groupRef}>
          <button
            type="button"
            onClick={() => setIsGroupOpen(!isGroupOpen)}
            className={`select-trigger w-40 h-10 rounded-xl text-sm font-bold transition-all flex items-center justify-between px-4 border shadow-md cursor-pointer ${
              activeGroup === 'Descontos'
                ? 'bg-warning-soft text-warning border-warning/40 hover:bg-warning/20'
                : 'bg-(--color-solid-card) text-(--color-ink) border-(--color-solid-border-strong) hover:border-(--color-ink)'
            }`}
          >
            <span className="truncate">{activeGroup}</span>
            <ChevronDown size={16} className={`transition-transform duration-200 opacity-60 ${isGroupOpen ? 'rotate-180' : ''}`} />
          </button>

          {isGroupOpen && (
            <div
              {...groupListDrag.dragProps}
              className="dropdown-content no-scrollbar cursor-grab active:cursor-grabbing"
            >
              {Object.keys(menuGroups).map((group) => (
                <button
                  key={group}
                  type="button"
                  onClick={() => handleOptionClick(group)}
                  className={`dropdown-item ${activeGroup === group ? 'active' : ''}`}
                >
                  {group}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="w-px h-8 bg-solid-border-strong shrink-0" />

        <div
          {...catsDrag.dragProps}
          className="flex items-center gap-2 overflow-x-auto no-scrollbar flex-1 py-1 cursor-grab active:cursor-grabbing"
        >
          <button
            type="button"
            onClick={() => setActiveCategory('Todos')}
            className={`w-28 shrink-0 h-10 rounded-xl text-[13px] font-semibold transition-all flex items-center justify-center border cursor-pointer ${
              activeCategory === 'Todos'
                ? (activeGroup === 'Descontos' ? 'bg-warning text-white shadow-md border-warning' : 'bg-(--color-ink) text-(--color-solid) border-(--color-solid) shadow-md')
                : 'bg-(--color-solid-card) border-(--color-solid-border-strong) text-(--color-ink-muted) hover:text-(--color-ink) hover:border-(--color-ink)'
            }`}
          >
            Todos
          </button>

          {currentCategories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`w-28 shrink-0 h-10 px-1 truncate rounded-xl text-[13px] font-semibold transition-all flex items-center justify-center border cursor-pointer ${
                activeCategory === cat
                  ? (activeGroup === 'Descontos' ? 'bg-warning text-white shadow-md border-warning' : 'bg-(--color-ink) text-(--color-solid) border-(--color-solid) shadow-md')
                  : 'bg-(--color-solid-card) border-(--color-solid-border-strong) text-(--color-ink-muted) hover:text-(--color-ink) hover:border-(--color-ink)'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {isPromoView && (
        <div className="w-full bg-warning-soft border border-warning/30 rounded-2xl p-4 mb-4 shrink-0 flex items-end gap-4 shadow-sm">
          <div className="flex-1 flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-warning">Adicionar produto à promoção {activeCategory}</label>
            <select
              value={selectedProductToAdd}
              onChange={(e) => setSelectedProductToAdd(e.target.value)}
              className="pos-input h-10! rounded-xl! text-sm font-semibold border-warning/40 cursor-pointer bg-solid!"
            >
              <option value="">Selecione um produto do cardápio...</option>
              {availableToAdd.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} - {item.price !== null && item.price !== undefined ? formatter.format(item.price) : 'Sem preço'}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={handleAddPromo}
            disabled={!selectedProductToAdd}
            className="h-10 px-6 shrink-0 rounded-xl bg-warning hover:brightness-110 text-white font-bold text-sm transition-all disabled:opacity-50 cursor-pointer flex items-center gap-2 shadow-md"
          >
            <Plus size={16} /> Adicionar
          </button>
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.5fr)] gap-4 px-5 py-3 mb-2 text-[11px] font-bold text-ink-muted uppercase tracking-wider border-b border-solid-border-strong bg-solid/80 backdrop-blur-md z-10 shrink-0">
        <span>Produto</span>
        <span>Seção</span>
        <span className="text-right">Valores</span>
        <span className="text-center">Estoque PDV</span>
        <span className="text-right pr-2">Ações</span>
      </div>

      <div
        {...mainListDrag.dragProps}
        className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-10 cursor-grab active:cursor-grabbing"
      >
        <div className="flex flex-col gap-2">
          {isLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3">
              <Loader2 size={24} className="animate-spin text-accent" />
              <span className="text-sm font-semibold opacity-60">Carregando catálogo...</span>
            </div>
          ) : items?.length === 0 ? (
            <div className="py-12 text-center text-ink-muted text-sm border border-dashed border-solid-border-strong rounded-2xl">
              Nenhum produto listado nesta seleção.
            </div>
          ) : items?.map((item) => {
            const isDraft = Boolean(item.isDraft);
            const hasPrice = item.price !== null && item.price !== undefined;

            return (
              <div
                key={item.id}
                className={`list-card shrink-0 grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.5fr)] gap-4 items-center px-5 py-3 group ${!item.isAvailable ? 'opacity-65 grayscale hover:grayscale-0' : ''}`}
              >
                <div className="flex items-center gap-3 min-w-0 overflow-hidden">
                  <div className="w-11 h-11 rounded-xl bg-solid-panel border border-solid-border-strong flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
                    {item.imageBase64 ? (
                      <img src={item.imageBase64} alt={item.name} className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-ink-muted font-bold text-xs opacity-50">IMG</span>
                    )}
                  </div>
                  <div className="flex flex-col min-w-0 flex-1 overflow-hidden">
                    <strong className="block text-sm font-semibold text-ink truncate">{item.name}</strong>
                    {item.description && (
                      <span className="block text-[11px] font-medium text-ink-muted mt-0.5 truncate" title={item.description}>
                        {item.description}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-0.5 min-w-0 overflow-hidden">
                  <span className="text-xs font-semibold text-ink truncate">{item.group}</span>
                  <span className="text-[10px] text-ink-muted font-bold truncate">{item.category}</span>
                </div>

                <div className="flex flex-col items-end gap-1 min-w-0">
                  {hasPrice ? (
                    <span className="text-[14px] font-bold text-ink tabular-nums">{formatter.format(item.price)}</span>
                  ) : (
                    <span className="text-xs font-bold text-warning">Sem preço</span>
                  )}
                  {item.vipPrice !== null && item.vipPrice !== undefined && (
                    <span className="text-[10px] font-bold text-success uppercase tracking-wider bg-success-soft px-2 py-0.5 rounded-full border border-success/20">
                      VIP {formatter.format(item.vipPrice)}
                    </span>
                  )}
                </div>

                <div className="flex justify-center">
                  {isDraft ? (
                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[10px] font-bold tracking-wide uppercase shadow-sm bg-danger-soft text-danger border border-danger/30">
                      <FileEdit size={11} strokeWidth={2.5} />
                      Rascunho
                    </span>
                  ) : (
                    <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[10px] font-bold tracking-wide uppercase shadow-sm ${item.isAvailable ? 'bg-success-soft text-success border border-success/30' : 'bg-warning-soft text-warning border border-warning/30'}`}>
                      {item.isAvailable ? <CheckCircle2 size={12} strokeWidth={2.5} /> : <Ban size={12} strokeWidth={2.5} />}
                      {item.isAvailable ? 'Disponível' : 'Esgotado'}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 opacity-60 group-hover:opacity-100 transition-opacity">
                  {isPromoView ? (
                    <button
                      type="button"
                      onClick={() => setPromoToRemove({ id: item.id, name: item.name, promo: activeCategory })}
                      className="px-3 h-8 rounded-full flex items-center justify-center gap-1.5 bg-danger-soft hover:bg-danger hover:text-white text-danger font-semibold text-[11px] uppercase tracking-wide transition-colors cursor-pointer border border-danger/20"
                      title="Remover da Promoção"
                    >
                      <XIcon size={14} /> Remover
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => onEdit(item)}
                        className="w-8 h-8 rounded-full flex items-center justify-center bg-solid hover:bg-accent hover:text-white text-ink-muted transition-colors cursor-pointer border border-solid-border shadow-sm"
                        title="Editar Produto"
                      >
                        <Edit2 size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleAvailability(item.id)}
                        disabled={isTogglePending || isDraft}
                        className="w-8 h-8 rounded-full flex items-center justify-center bg-solid hover:bg-warning hover:text-white text-ink-muted transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed border border-solid-border shadow-sm"
                        title={isDraft ? 'Finalize o rascunho e defina o preço para disponibilizar no PDV' : 'Marcar Esgotado/Disponível'}
                      >
                        <Ban size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setItemToDelete(item)}
                        disabled={isDeletePending}
                        className="w-8 h-8 rounded-full flex items-center justify-center bg-solid hover:bg-danger hover:text-white text-ink-muted transition-colors cursor-pointer disabled:opacity-30 border border-solid-border shadow-sm"
                        title="Excluir do Cardápio"
                      >
                        <Trash2 size={14} />
                      </button>
                    </>
                  )}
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
              <h3 className="text-lg font-bold text-ink tracking-tight">Excluir Produto?</h3>
              <p className="text-xs text-ink-muted leading-relaxed">
                Remover <strong>{itemToDelete.name}</strong> apagará o produto definitivamente de todo o cardápio e pdv.
              </p>
            </div>
            <div className="flex items-center gap-3 mt-2">
              <button type="button" onClick={() => setItemToDelete(null)} className="flex-1 h-11 rounded-xl bg-solid-panel border border-solid-border hover:brightness-95 text-ink font-bold text-[13px] transition-colors cursor-pointer shadow-sm">Cancelar</button>
              <button type="button" onClick={() => { onDelete(itemToDelete.id); setItemToDelete(null); }} className="flex-1 h-11 rounded-xl bg-danger hover:brightness-110 text-white font-bold text-[13px] transition-colors cursor-pointer shadow-md">Excluir</button>
            </div>
          </div>
        </div>
      )}

      {promoToRemove && (
        <div className="absolute inset-0 z-30 bg-black/50 backdrop-blur-sm flex items-center justify-center animate-in fade-in duration-200" onClick={() => setPromoToRemove(null)}>
          <div onClick={(e) => e.stopPropagation()} className="surface-solid border border-solid-border-strong p-6 rounded-3xl flex flex-col gap-4 shadow-2xl w-80 animate-in zoom-in-95 duration-200">
            <div className="flex flex-col gap-2 text-center">
              <div className="w-14 h-14 rounded-full bg-warning-soft text-warning flex items-center justify-center mx-auto mb-1">
                <XIcon size={24} strokeWidth={2.5} />
              </div>
              <h3 className="text-lg font-bold text-ink tracking-tight">Remover Promoção?</h3>
              <p className="text-xs text-ink-muted leading-relaxed">
                Retirar <strong>{promoToRemove.name}</strong> da lista de descontos <strong>{promoToRemove.promo}</strong>?
              </p>
            </div>
            <div className="flex items-center gap-3 mt-2">
              <button type="button" onClick={() => setPromoToRemove(null)} className="flex-1 h-11 rounded-xl bg-solid-panel border border-solid-border hover:brightness-95 text-ink font-bold text-[13px] transition-colors cursor-pointer shadow-sm">Cancelar</button>
              <button type="button" onClick={() => { onRemovePromo(promoToRemove.id, promoToRemove.promo); setPromoToRemove(null); }} className="flex-1 h-11 rounded-xl bg-warning hover:brightness-110 text-white font-bold text-[13px] transition-colors cursor-pointer shadow-md">Remover</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
