import { useState, useRef } from 'react';
import { X, List, Search, UserPlus, ShoppingCart, Loader2 } from 'lucide-react';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { useOperationalHistory } from './useOperational';

export function HistoryModal({ originRect, onClose, isOverlay = false }) {
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose, {
    isOverlay
  });

  const [historyFilter, setHistoryFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const { data, isLoading } = useOperationalHistory({
    filter: historyFilter,
    search: searchQuery.trim()
  });

  const events = data?.events || [];
  const totalCount = data?.total ?? events.length;

  const scrollRef = useRef(null);
  const drag = useRef({ isDown: false, startY: 0, scrollTop: 0 });

  const handlePointerDown = (e) => {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    if (e.target.closest('button, input')) return;
    drag.current.isDown = true;
    drag.current.startY = e.clientY;
    drag.current.scrollTop = scrollRef.current.scrollTop;
    scrollRef.current.style.cursor = 'grabbing';
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerUp = (e) => {
    if (!drag.current.isDown) return;
    drag.current.isDown = false;
    if (scrollRef.current) scrollRef.current.style.cursor = 'grab';
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e) => {
    if (!drag.current.isDown) return;
    e.preventDefault();
    const walk = (e.clientY - drag.current.startY) * 1.5;
    scrollRef.current.scrollTop = drag.current.scrollTop - walk;
  };

  return (
    <div
      ref={backdropRef}
      className={`fixed inset-0 ${isOverlay ? 'z-120' : 'z-50'} flex items-center justify-center p-6 bg-black/70 backdrop-blur-md pointer-events-auto`}
      onClick={(e) => { if (e.target === backdropRef.current) triggerClose(); }}
    >
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="surface-glass-card relative w-full max-w-6xl h-[90vh] rounded-4xl flex flex-col overflow-hidden shadow-2xl transition-all duration-500 ease-out"
      >
        <div ref={contentRef} className="flex-1 flex flex-col w-full h-full min-h-0 bg-[radial-gradient(circle_at_top_right,rgba(0,122,255,0.04)_0%,transparent_60%)] relative" style={{ opacity: 0 }}>

          <div className="flex justify-between items-center px-8 py-5 border-b border-current/10 bg-current/5 shrink-0 z-20">
            <div className="flex items-center gap-5">
              <button type="button" onClick={triggerClose} className="btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer">
                <X size={18} strokeWidth={2.5} />
              </button>
              <div className="flex flex-col min-w-0">
                <h1 className="text-xl font-bold tracking-tight leading-tight truncate">Histórico de Movimentação</h1>
                <p className="text-xs opacity-60 mt-0.5">Entradas, Saídas e Retornos Registrados</p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div className="hidden md:flex flex-col items-end border-l border-current/10 pl-6">
                <span className="text-xs font-semibold uppercase tracking-wider opacity-60">Registros</span>
                <span className="text-sm font-bold text-accent tabular">{totalCount} Eventos</span>
              </div>
            </div>
          </div>

          <div className="flex-1 flex flex-col min-h-0 relative p-8">
            <div className="bg-solid-panel rounded-3xl p-3 flex items-center gap-3 mb-6 shrink-0 shadow-sm border border-solid-border-strong overflow-x-auto no-scrollbar">
              <div className="flex items-center gap-2 w-full justify-between sm:justify-start">
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setHistoryFilter('ALL')} className={`px-5 h-11 rounded-xl text-[13px] font-bold transition-all flex items-center gap-2 border cursor-pointer whitespace-nowrap ${historyFilter === 'ALL' ? 'bg-(--color-ink) text-(--color-solid) border-(--color-solid) shadow-md' : 'bg-(--color-solid-card) border-(--color-solid-border-strong) text-(--color-ink-muted) hover:text-(--color-ink) hover:border-(--color-ink)'}`}>
                    <List size={16} strokeWidth={historyFilter === 'ALL' ? 2.5 : 2} />
                    <span className="hidden sm:inline">Todos</span>
                  </button>
                  <button type="button" onClick={() => setHistoryFilter('IN')} className={`px-5 h-11 rounded-xl text-[13px] font-bold transition-all flex items-center gap-2 border cursor-pointer whitespace-nowrap ${historyFilter === 'IN' ? 'bg-(--color-ink) text-(--color-solid) border-(--color-solid) shadow-md' : 'bg-(--color-solid-card) border-(--color-solid-border-strong) text-(--color-ink-muted) hover:text-(--color-ink) hover:border-(--color-ink)'}`}>
                    <UserPlus size={16} strokeWidth={historyFilter === 'IN' ? 2.5 : 2} />
                    <span className="hidden sm:inline">Entradas</span>
                  </button>
                  <button type="button" onClick={() => setHistoryFilter('OUT')} className={`px-5 h-11 rounded-xl text-[13px] font-bold transition-all flex items-center gap-2 border cursor-pointer whitespace-nowrap ${historyFilter === 'OUT' ? 'bg-(--color-ink) text-(--color-solid) border-(--color-solid) shadow-md' : 'bg-(--color-solid-card) border-(--color-solid-border-strong) text-(--color-ink-muted) hover:text-(--color-ink) hover:border-(--color-ink)'}`}>
                    <ShoppingCart size={16} strokeWidth={historyFilter === 'OUT' ? 2.5 : 2} />
                    <span className="hidden sm:inline">Saídas</span>
                  </button>
                </div>

                <div className="relative ml-auto hidden sm:block">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-muted"><Search size={16} /></span>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar comanda, armário ou nome..."
                    className="pos-input h-11! pl-11! text-[13px]! w-72! bg-solid-card! border-solid-border-strong!"
                  />
                </div>
              </div>
            </div>

            <div
              ref={scrollRef}
              onPointerDown={handlePointerDown}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onPointerMove={handlePointerMove}
              className="flex-1 overflow-y-auto no-scrollbar pb-24 cursor-grab active:cursor-grabbing px-1 flex flex-col gap-2"
            >
              {isLoading ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-3 text-accent">
                  <Loader2 size={28} className="animate-spin" />
                  <span className="text-xs font-bold opacity-60">Carregando histórico...</span>
                </div>
              ) : events.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center opacity-50 pointer-events-none">
                  <Search size={32} className="mb-3" />
                  <span className="text-[13px] font-bold">Nenhum registro encontrado.</span>
                </div>
              ) : (
                events.map((item) => (
                  <div key={item.id} className="list-card flex items-center justify-between p-3 px-4 shrink-0 select-none">
                    <div className="flex items-center gap-4 min-w-0 pointer-events-none">
                      <span className={`w-22 flex justify-center text-[10px] font-bold px-2 py-1 rounded border ${
                        item.type === 'out'
                          ? 'bg-red-500/10 border-red-500/20 text-red-500'
                          : item.type === 'return'
                            ? 'bg-sky-500/10 border-sky-500/20 text-sky-400'
                            : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-500'
                      }`}>
                        {item.label}
                      </span>
                      <div className="flex flex-col min-w-0">
                        <span className="text-[14px] font-bold truncate">{item.name}</span>
                        {item.lockerNumber && (
                          <span className="text-[11px] opacity-55">Armário #{item.lockerNumber}</span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-6 shrink-0 pointer-events-none">
                      <span className="text-[13px] font-bold text-ink opacity-80 tabular-nums">{item.comanda}</span>
                      <span className="text-[13px] font-bold text-ink opacity-50 tabular-nums">{item.time}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}