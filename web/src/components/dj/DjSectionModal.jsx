import { useEffect, useState, createContext, useCallback } from 'react';
import { X, ArrowLeft } from 'lucide-react';
import { ModuleChatButton } from '../dashboard/WorkspaceNavigation';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';

export const DjSectionDetailContext = createContext(null);

const SECTION_META = {
  queue: { title:'Fila e histórico', subtitle:'Próximas músicas e reprodução.' },
  tracks: {
    title: 'Acervo',
    subtitle: 'Músicas e videoclipes.'
  },
  playlists: {
    title: 'Playlists',
    subtitle: 'Seleções musicais do acervo.'
  },
  suggestions: {
    title: 'Sugestões',
    subtitle: 'Pedidos coletados no Modo Descanso da Jukebox para avaliação do DJ.'
  }
};

export function DjSectionModal({ sectionId, originRect, onClose, rightMeta = null, headerAction = null, children }) {
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose);
  const meta = SECTION_META[sectionId] || SECTION_META.tracks;
  const [detail,setDetail] = useState(null);
  const goBack = useCallback(()=>{if(detail&&(!detail.mobileOnly||window.matchMedia('(max-width:63.999rem)').matches)){detail.onBack();return;}triggerClose();},[detail,triggerClose]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        e.stopPropagation();
        goBack();
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [goBack]);

  return (
    <div ref={backdropRef} className="operation-viewport fixed inset-0 z-50 pointer-events-auto" onClick={(e) => { if (e.target === backdropRef.current) triggerClose(); }}>
      <div ref={modalRef} role="dialog" aria-modal="true" aria-label={meta.title} onClick={(e) => e.stopPropagation()} className="operation-window dj-section-window relative w-full min-w-0">
        <div ref={contentRef} className="operation-shell" style={{ opacity: 0 }}>
          <header className="operation-header dj-section-header">
            <div className="procurement-section-heading">
              <button type="button" className="operation-close" onClick={goBack} aria-label={detail?"Voltar":"Fechar seção"}><X size={18} strokeWidth={2.5} className={detail?(detail.mobileOnly?"dj-header-close-desktop":"hidden"):""}/>{detail&&<ArrowLeft size={18} strokeWidth={2.5} className={detail.mobileOnly?"dj-header-back-mobile":""}/>}</button>
              <div className="min-w-0"><h1 className="operation-title">{detail&&!detail.mobileOnly?detail.title:meta.title}</h1><p className="operation-subtitle">{meta.subtitle}</p></div>
            </div>
            {rightMeta && <div className="dj-section-meta">{rightMeta}</div>}
            {headerAction}
            <ModuleChatButton />
          </header>
          <div className="dj-section-body"><DjSectionDetailContext.Provider value={setDetail}>{children}</DjSectionDetailContext.Provider></div>
        </div>
      </div>
    </div>
  );
}
