import { useState, useMemo, useRef, useEffect } from 'react';
import { X, Search, ChevronDown, Loader2 } from 'lucide-react';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { MenuProductDetails } from './MenuProductDetails';
import { useMenu, MENU_GROUPS } from './useMenu';
import { MenuProductCard } from './MenuProductCard';
import { FullMenuCart } from './FullMenuCart';

export function FullMenuModal({ onClose, onConfirm, initialGroup = 'Bebidas', originRect }) {
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose);
  const { state } = useMenu();
  const { menuItems, isLoading } = state;

  const [activeGroup, setActiveGroup] = useState(initialGroup);
  const [activeCategory, setActiveCategory] = useState('Todos');
  const [searchQuery, setSearchQuery] = useState('');
  
  const [isGroupOpen, setIsGroupOpen] = useState(false);
  const [detailItem, setDetailItem] = useState(null); 
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [localCart, setLocalCart] = useState({});
  
  const groupRef = useRef(null);
  const listRef = useRef(null);
  const drag = useRef({ isDown: false, startY: 0, scrollTop: 0, dragged: false });

  const syncChannel = useRef(null);
  useEffect(() => {
    syncChannel.current = new BroadcastChannel('vortice_cfd_sync');
    return () => { syncChannel.current?.postMessage({ type: 'CLOSE_MENU' }); syncChannel.current?.close(); };
  }, []);

  useEffect(() => { setActiveGroup(initialGroup); setActiveCategory('Todos'); }, [initialGroup]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        if (detailItem) { e.stopPropagation(); setDetailItem(null); return; }
        if (isGroupOpen) { e.stopPropagation(); setIsGroupOpen(false); return; }
        e.stopPropagation(); triggerClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [triggerClose, isGroupOpen, detailItem]);

  useEffect(() => {
    const handleClickOutside = (e) => { if (groupRef.current && !groupRef.current.contains(e.target)) setIsGroupOpen(false); };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const formatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

  const filteredItems = useMemo(() => {
    if (!menuItems) return [];
    let items = menuItems;
    if (searchQuery.trim() !== '') {
      const q = searchQuery.toLowerCase();
      items = items.filter(i => i.name.toLowerCase().includes(q) || i.description?.toLowerCase().includes(q));
    } else {
      if (activeGroup === 'Descontos') {
        items = activeCategory === 'Todos' ? items.filter(i => i.promotions?.length > 0) : items.filter(i => i.promotions?.includes(activeCategory));
      } else {
        items = items.filter(i => i.group === activeGroup);
        if (activeCategory !== 'Todos') items = items.filter(i => i.category === activeCategory);
      }
    }
    return items;
  }, [menuItems, activeGroup, activeCategory, searchQuery]);

  useEffect(() => {
    if (syncChannel.current && !isLoading) {
      syncChannel.current.postMessage({ type: 'OPEN_MENU', payload: { activeGroup, activeCategory, categories: ['Todos', ...(MENU_GROUPS[activeGroup] || [])], items: filteredItems } });
    }
  }, [activeGroup, activeCategory, filteredItems, isLoading]);

  useEffect(() => {
    if (syncChannel.current) {
      if (detailItem) syncChannel.current.postMessage({ type: 'OPEN_MENU_DETAIL', payload: detailItem });
      else syncChannel.current.postMessage({ type: 'CLOSE_MENU_DETAIL' });
    }
  }, [detailItem]);

  const updateQty = (id, delta) => {
    setLocalCart(prev => {
      const current = prev[id] || 0;
      const next = Math.max(0, current + delta);
      if (next === 0) { const copy = { ...prev }; delete copy[id]; return copy; }
      return { ...prev, [id]: next };
    });
  };

  const handleConfirm = () => { if (onConfirm) onConfirm(localCart); triggerClose(); };

  const totalItems = Object.values(localCart).reduce((acc, q) => acc + q, 0);
  const totalPrice = Object.entries(localCart).reduce((acc, [id, qty]) => {
    const item = menuItems?.find(i => i.id === id);
    return acc + (item ? item.price * qty : 0);
  }, 0);

  const handlePointerDown = (e) => {
    if (e.button !== 0) return;
    drag.current.isDown = true; drag.current.dragged = false; drag.current.startY = e.pageY - listRef.current.offsetTop; drag.current.scrollTop = listRef.current.scrollTop;
    if (listRef.current) listRef.current.style.cursor = 'grabbing';
  };
  const handlePointerLeave = () => { drag.current.isDown = false; if (listRef.current) listRef.current.style.cursor = 'auto'; };
  const handlePointerUp = () => { drag.current.isDown = false; if (listRef.current) listRef.current.style.cursor = 'auto'; };
  const handlePointerMove = (e) => {
    if (!drag.current.isDown) return; e.preventDefault();
    const walk = (e.pageY - listRef.current.offsetTop - drag.current.startY) * 1.5;
    if (Math.abs(walk) > 5) drag.current.dragged = true; 
    if (listRef.current) listRef.current.scrollTop = drag.current.scrollTop - walk;
  };
  
  const handleOptionClick = (group, e) => {
    if (drag.current.dragged) { e.preventDefault(); e.stopPropagation(); return; }
    setActiveGroup(group); setActiveCategory('Todos'); setSearchQuery(''); setIsGroupOpen(false);
  };

  return (
    <div ref={backdropRef} className="fixed inset-0 z-70 grid place-items-center p-6 bg-black/70 backdrop-blur-md" onClick={(e) => { if (e.target === backdropRef.current) triggerClose(); }}>
      <div ref={modalRef} onClick={e => e.stopPropagation()} className="surface-glass-card relative w-[calc(100vw-48px)] max-w-6xl h-[90vh] rounded-4xl flex flex-col overflow-hidden shadow-2xl">
        <div ref={contentRef} className="flex-1 flex flex-col w-full h-full min-h-0 bg-[radial-gradient(circle_at_top_right,rgba(0,122,255,0.03)_0%,transparent_60%)] relative" style={{ opacity: 0 }}>
          
          <div className="flex justify-between items-center px-8 py-5 border-b border-current/10 bg-current/5 shrink-0">
            <div className="flex items-center gap-5">
              <button type="button" onClick={triggerClose} className="btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer"><X size={18} strokeWidth={2.5} /></button>
              <div><h1 className="text-xl font-bold tracking-tight leading-tight">Cardápio Completo</h1><p className="text-xs opacity-60 mt-0.5">Catálogo PDV · Unidade Ipanema</p></div>
            </div>
            <div className="hidden md:flex flex-col items-end">
              <span className="text-xs font-semibold uppercase tracking-wider opacity-60">Seleção Atual</span>
              <span className="text-sm font-bold text-accent tabular">{totalItems > 0 ? `${totalItems} Itens Separados` : 'Nenhum Item'}</span>
            </div>
          </div>

          <div className="flex-1 min-h-0 flex flex-col p-8 pb-0 relative">
            <div className="bg-solid-panel rounded-3xl p-3 flex items-center gap-4 mb-5 shrink-0 shadow-sm border border-solid-border-strong">
              <div className="relative shrink-0" ref={groupRef}>
                <button onClick={() => setIsGroupOpen(!isGroupOpen)} className={`select-trigger w-40 h-10 rounded-xl text-sm font-bold transition-all flex items-center justify-between px-4 border shadow-md cursor-pointer ${activeGroup === 'Descontos' ? 'bg-warning-soft text-warning border-warning/40 hover:bg-warning/20' : 'bg-(--color-solid-card) text-(--color-ink) border-(--color-solid-border-strong) hover:border-(--color-ink)'}`}>
                  <span className="truncate">{activeGroup}</span><ChevronDown size={16} className={`transition-transform duration-200 opacity-60 ${isGroupOpen ? 'rotate-180' : ''}`} />
                </button>
                {isGroupOpen && (
                  <div ref={listRef} onPointerDown={handlePointerDown} onPointerLeave={handlePointerLeave} onPointerUp={handlePointerUp} onPointerMove={handlePointerMove} className="dropdown-content no-scrollbar">
                    {Object.keys(MENU_GROUPS).map(group => (
                      <button key={group} onClick={(e) => handleOptionClick(group, e)} className={`dropdown-item ${activeGroup === group ? 'active' : ''}`}>{group}</button>
                    ))}
                  </div>
                )}
              </div>
              <div className="w-px h-8 bg-solid-border-strong shrink-0"></div>
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar flex-1 py-1">
                <button onClick={() => { setActiveCategory('Todos'); setSearchQuery(''); }} className={`w-28 shrink-0 h-10 rounded-xl text-[13px] font-semibold transition-all flex items-center justify-center border cursor-pointer ${activeCategory === 'Todos' && !searchQuery ? (activeGroup === 'Descontos' ? 'bg-warning text-white shadow-md border-warning' : 'bg-(--color-ink) text-(--color-solid) border-(--color-solid) shadow-md') : 'bg-(--color-solid-card) border-(--color-solid-border-strong) text-(--color-ink-muted) hover:text-(--color-ink) hover:border-(--color-ink)'}`}>Todos</button>
                {(MENU_GROUPS[activeGroup] || []).map(cat => (
                  <button key={cat} onClick={() => { setActiveCategory(cat); setSearchQuery(''); }} className={`w-28 shrink-0 h-10 px-1 truncate rounded-xl text-[13px] font-semibold transition-all flex items-center justify-center border cursor-pointer ${activeCategory === cat && !searchQuery ? (activeGroup === 'Descontos' ? 'bg-warning text-white shadow-md border-warning' : 'bg-(--color-ink) text-(--color-solid) border-(--color-solid) shadow-md') : 'bg-(--color-solid-card) border-(--color-solid-border-strong) text-(--color-ink-muted) hover:text-(--color-ink) hover:border-(--color-ink)'}`}>{cat}</button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between mb-5 shrink-0 px-2">
              <h2 className="text-xl font-bold tracking-tight text-ink">{searchQuery ? `Resultados para "${searchQuery}"` : (activeCategory === 'Todos' ? activeGroup : activeCategory)}</h2>
              <div className="relative w-70 shrink-0">
                <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 opacity-40 text-ink" />
                <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Buscar produto..." className="pos-input w-full h-10! rounded-xl! pl-10! pr-4! text-[13px] bg-(--color-solid-card)! border-(--color-solid-border-strong)!" />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto no-scrollbar pb-32 pt-2 px-2 -mx-2">
              {isLoading ? (
                <div className="w-full h-40 flex flex-col items-center justify-center gap-3 text-accent"><Loader2 size={32} className="animate-spin" /><span className="text-sm font-semibold opacity-60">Carregando catálogo...</span></div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-x-5 gap-y-4 md:gap-y-6">
                  {filteredItems.map(item => (
                    <MenuProductCard key={item.id} item={item} qty={localCart[item.id] || 0} updateQty={updateQty} setDetailItem={setDetailItem} formatter={formatter} />
                  ))}
                  {filteredItems.length === 0 && <div className="col-span-full py-20 text-center text-ink-muted"><p className="text-[15px] font-medium">Nenhum produto encontrado.</p></div>}
                </div>
              )}
            </div>
            <div className="h-24 shrink-0 w-full" />
          </div>

          {totalItems > 0 && (
            <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center justify-between w-[90%] md:w-auto md:justify-start gap-4 surface-solid p-3 pr-4 pl-6 rounded-3xl shadow-2xl z-50 animate-in slide-in-from-bottom-6 duration-300 border border-solid-border-strong">
              <div className="flex flex-col shrink-0"><span className="text-[10px] md:text-[11px] font-semibold text-ink-muted uppercase tracking-wider">{totalItems} {totalItems === 1 ? 'item' : 'itens'}</span><span className="text-[15px] md:text-[16px] font-bold text-ink leading-tight tabular-nums">{formatter.format(totalPrice)}</span></div>
              <div className="hidden md:block w-px h-8 bg-solid-border-strong shrink-0"></div>
              <button onClick={handleConfirm} className="btn-primary h-12! px-4 md:px-8! rounded-xl! shadow-md text-[13px] md:text-[15px] whitespace-nowrap flex-1 md:flex-none">Adicionar Tudo</button>
            </div>
          )}

          <FullMenuCart localCart={localCart} menuItems={menuItems} updateQty={updateQty} isCommandOpen={isCommandOpen} setIsCommandOpen={setIsCommandOpen} totalItems={totalItems} totalPrice={totalPrice} formatter={formatter} handleConfirm={handleConfirm} />
          {detailItem && <MenuProductDetails item={detailItem} onClose={() => setDetailItem(null)} />}
        </div>
      </div>
    </div>
  );
}