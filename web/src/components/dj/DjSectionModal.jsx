import { useEffect } from 'react';
import { X, Disc3, ListMusic, Sparkles } from 'lucide-react';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';

const SECTION_META = {
  tracks: {
    title: 'Acervo de Músicas',
    subtitle: 'Cadastro via YouTube Data API v3, filtros completos e ajuste fino de ganho.',
    icon: Disc3
  },
  playlists: {
    title: 'Playlists da Casa',
    subtitle: 'Monte seleções musicais, defina a ordem e coloque em atividade no Maestro.',
    icon: ListMusic
  },
  suggestions: {
    title: 'Sugestões dos Clientes',
    subtitle: 'Pedidos coletados no Modo Descanso da Jukebox para avaliação do DJ.',
    icon: Sparkles
  }
};

export function DjSectionModal({ sectionId, originRect, onClose, rightMeta = null, children }) {
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose);
  const meta = SECTION_META[sectionId] || SECTION_META.tracks;
  const Icon = meta.icon;

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        e.stopPropagation();
        triggerClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [triggerClose]);

  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 md:p-6 bg-black/70 backdrop-blur-md pointer-events-auto"
      onClick={(e) => {
        if (e.target === backdropRef.current) triggerClose();
      }}
    >
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="surface-glass-card relative w-full max-w-6xl h-[90vh] rounded-4xl flex flex-col overflow-hidden shadow-2xl transition-all duration-500 ease-out"
      >
        <div
          ref={contentRef}
          className="flex-1 flex flex-col w-full h-full min-h-0 bg-[radial-gradient(circle_at_top_right,rgba(0,122,255,0.06)_0%,transparent_60%)] relative"
          style={{ opacity: 0 }}
        >
          <div className="flex justify-between items-center px-6 md:px-8 py-5 border-b border-current/10 bg-current/5 shrink-0 z-20 gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <button
                type="button"
                onClick={triggerClose}
                className="btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Fechar"
              >
                <X size={18} strokeWidth={2.5} />
              </button>
              <div className="w-10 h-10 rounded-2xl bg-accent/15 border border-accent/30 text-accent flex items-center justify-center shrink-0">
                <Icon size={18} />
              </div>
              <div className="flex flex-col min-w-0">
                <h1 className="text-lg md:text-xl font-bold tracking-tight leading-tight truncate">
                  {meta.title}
                </h1>
                <p className="text-xs opacity-65 mt-0.5 truncate">{meta.subtitle}</p>
              </div>
            </div>

            {rightMeta && <div className="hidden sm:flex shrink-0">{rightMeta}</div>}
          </div>

          <div className="flex-1 flex flex-col min-h-0 p-5 md:p-7 overflow-hidden">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
