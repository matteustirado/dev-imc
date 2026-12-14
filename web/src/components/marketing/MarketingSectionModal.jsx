import { createContext, useContext, useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Globe, Layers, Newspaper, Ticket, Mail } from 'lucide-react';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';

const ModalHeaderActionsContext = createContext(null);

export function MarketingModalHeaderActions({ children }) {
  const slot = useContext(ModalHeaderActionsContext);
  if (!slot) return null;
  return createPortal(children, slot);
}

const SECTION_META = {
  site: {
    title: 'Site & Identidade',
    subtitle: 'Hero, lotação ao vivo, mídias dos 7 capítulos, redes sociais, localização e privacidade',
    icon: Globe,
    accentClass: 'icon-sky'
  },
  spaces: {
    title: 'Espaços & Drinks',
    subtitle: 'Tour virtual dos ambientes e carta editorial de drinks (PT / EN / ES)',
    icon: Layers,
    accentClass: 'icon-amber'
  },
  posts: {
    title: 'Novidades & Blog',
    subtitle: 'Publicações, agenda da casa e editor de 10 blocos editoriais',
    icon: Newspaper,
    accentClass: 'icon-emerald'
  },
  coupons: {
    title: 'Cupons do Site',
    subtitle: 'Publicação de vouchers nominais do Vórtice, cotas diárias e regras multilíngues',
    icon: Ticket,
    accentClass: 'icon-sky'
  },
  contacts: {
    title: 'Contato Geral',
    subtitle: 'Caixa de entrada exclusiva das mensagens enviadas pelo site institucional',
    icon: Mail,
    accentClass: 'icon-emerald'
  }
};

export function MarketingSectionModal({
  sectionId,
  originRect,
  onClose,
  rightMeta = null,
  children
}) {
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose);
  const [headerSlot, setHeaderSlot] = useState(null);
  const meta = SECTION_META[sectionId] || SECTION_META.site;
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
        className="surface-glass-card relative w-full max-w-6xl h-[90vh] rounded-4xl flex flex-col overflow-hidden shadow-2xl"
      >
        <div
          ref={contentRef}
          className="flex-1 flex flex-col w-full h-full min-h-0 bg-[radial-gradient(circle_at_top_right,rgba(0,122,255,0.05)_0%,transparent_60%)] relative"
          style={{ opacity: 0 }}
        >
          <div className="flex justify-between items-center px-6 md:px-8 py-5 border-b border-current/10 bg-current/5 shrink-0 gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <button
                type="button"
                onClick={triggerClose}
                className="btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Fechar janela"
              >
                <X size={18} strokeWidth={2.5} />
              </button>

              <div className={`w-10 h-10 rounded-2xl ${meta.accentClass} hidden sm:flex items-center justify-center shrink-0`}>
                <Icon size={18} strokeWidth={2.3} />
              </div>

              <div className="flex flex-col min-w-0">
                <h1 className="text-lg md:text-xl font-bold tracking-tight leading-tight truncate">
                  {meta.title}
                </h1>
                <p className="text-xs opacity-65 mt-0.5 truncate">{meta.subtitle}</p>
              </div>
            </div>

            <div className="flex items-center gap-4 shrink-0">
              <div ref={setHeaderSlot} className="flex items-center gap-2.5 shrink-0" />

              {rightMeta && (
                <div className="hidden lg:flex items-center gap-5 border-l border-current/10 pl-5 shrink-0">
                  {rightMeta}
                </div>
              )}
            </div>
          </div>

          <ModalHeaderActionsContext.Provider value={headerSlot}>
            <div className="flex-1 min-h-0 p-5 md:p-7 flex flex-col overflow-hidden">
              {children}
            </div>
          </ModalHeaderActionsContext.Provider>
        </div>
      </div>
    </div>
  );
}