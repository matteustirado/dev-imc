import { createContext, useContext, useState, useEffect, useId } from 'react';
import { createPortal } from 'react-dom';
import { X, Globe, Layers, Newspaper, Ticket, Mail } from 'lucide-react';
import { ModuleChatButton } from '../dashboard/WorkspaceNavigation';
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
    subtitle: 'Hero, lotação ao vivo, redes sociais, localização e privacidade',
    icon: Globe,
    accentClass: 'icon-sky'
  },
  spaces: {
    title: 'Espaços & Drinks',
    subtitle: 'Ambientes, programação semanal e carta editorial de drinks (PT / EN / ES)',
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
  titleOverride,
  originRect,
  onClose,
  rightMeta = null,
  children
}) {
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose);
  const [headerSlot, setHeaderSlot] = useState(null);
  const meta = SECTION_META[sectionId] || SECTION_META.site;
  const titleId = useId();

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
    <div ref={backdropRef} className="operation-viewport fixed inset-0 z-50 pointer-events-auto"
      onClick={(e) => { if (e.target === backdropRef.current) triggerClose(); }}>
      <div ref={modalRef} role="dialog" aria-modal="true" aria-labelledby={titleId}
        className="operation-window marketing-section-window relative w-full min-w-0"
        onClick={(e) => e.stopPropagation()}>
        <div ref={contentRef} className="operation-shell" style={{ opacity: 0 }}>
          <header className="operation-header marketing-section-header">
            <button type="button" className="operation-close" onClick={triggerClose} aria-label="Fechar seção"><X size={18} /></button>
            <div className="marketing-section-heading">
              <h1 id={titleId} className="operation-title">{titleOverride || meta.title}</h1>
              <p className="operation-subtitle">{meta.subtitle}</p>
            </div>
            <div className="marketing-section-actions">
              <div ref={setHeaderSlot} className="marketing-header-actions" />
              {rightMeta && <div className="marketing-header-meta">{rightMeta}</div>}
              <ModuleChatButton />
            </div>
          </header>
          <ModalHeaderActionsContext.Provider value={headerSlot}>
            <div className="marketing-section-body">{children}</div>
          </ModalHeaderActionsContext.Provider>
        </div>
      </div>
    </div>
  );
}