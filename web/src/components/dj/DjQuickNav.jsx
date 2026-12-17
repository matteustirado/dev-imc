import { useEffect, useState } from 'react';
import { Disc3, ListMusic, Sparkles } from 'lucide-react';

const DJ_NAV_ITEMS = [
  { id: 'tracks', label: 'Acervo de Músicas', icon: Disc3 },
  { id: 'playlists', label: 'Playlists', icon: ListMusic },
  { id: 'suggestions', label: 'Sugestões', icon: Sparkles }
];

export function DjQuickNav({ activeModule, onSwitch, newSuggestionsCount = 0 }) {
  const [isVisible, setIsVisible] = useState(Boolean(activeModule));
  const [isExiting, setIsExiting] = useState(false);

  useEffect(() => {
    if (activeModule) {
      setIsVisible(true);
      setIsExiting(false);
    } else if (isVisible && !isExiting) {
      setIsExiting(true);
      const timer = setTimeout(() => setIsVisible(false), 200);
      return () => clearTimeout(timer);
    }
  }, [activeModule, isVisible, isExiting]);

  useEffect(() => {
    const handleModalClosing = () => setIsExiting(true);
    window.addEventListener('modalClosingStart', handleModalClosing);
    return () => window.removeEventListener('modalClosingStart', handleModalClosing);
  }, []);

  if (!isVisible) return null;

  return (
    <nav
      aria-label="Navegação rápida do Modo DJ"
      className={`hidden min-[1360px]:flex fixed left-4 2xl:left-6 top-1/2 -translate-y-1/2 z-100 flex-col gap-2 transition-all duration-200 ease-out pointer-events-auto ${
        isExiting ? 'opacity-0 -translate-x-4 pointer-events-none' : 'opacity-100 translate-x-0'
      }`}
    >
      <div className="surface-glass-card p-2 rounded-3xl flex flex-col gap-2 border border-solid-border-strong shadow-2xl">
        {DJ_NAV_ITEMS.map((item) => {
          const isActive = activeModule === item.id;
          const Icon = item.icon;
          const showBadge = item.id === 'suggestions' && newSuggestionsCount > 0;

          return (
            <button
              key={item.id}
              type="button"
              aria-label={item.label}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSwitch(item.id)}
              className={`w-12 h-12 rounded-xl flex items-center justify-center transition-all cursor-pointer relative group ${
                isActive
                  ? 'bg-accent text-white shadow-[0_0_15px_rgba(0,122,255,0.4)] ring-2 ring-accent ring-offset-2 ring-offset-[#050a07] scale-105'
                  : 'bg-transparent text-ink-muted hover:bg-solid-panel hover:text-ink'
              }`}
            >
              <Icon size={20} strokeWidth={isActive ? 2.5 : 2} />

              {showBadge && (
                <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-amber-500 text-black text-[10px] font-black flex items-center justify-center tabular-nums shadow">
                  {newSuggestionsCount > 99 ? '99+' : newSuggestionsCount}
                </span>
              )}

              <span
                aria-hidden="true"
                className="absolute left-full ml-4 px-3 py-2 rounded-xl surface-glass-card border border-solid-border-strong text-ink text-xs font-bold whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity shadow-2xl z-100"
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
