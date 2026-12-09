import { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../services/api';
import { useCheckIn } from './useCheckIn';
import { CheckInCanvas } from './CheckInCanvas';
import { CheckInCommand } from './CheckInCommand';
import { CheckInConfirmation } from './CheckInConfirmation';
import { LockerMapModal } from '../armarios/LockerMapModal';
import { FullMenuModal } from '../cardapio/FullMenuModal';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';

export function CheckInModal({ unitId, originRect, onClose }) {
  const { data: shift } = useQuery({
    queryKey: ['current-shift'],
    queryFn: async () => {
      const response = await api.get('/shifts/current');
      return response.data.shift;
    },
    staleTime: 15000
  });
  const checkIn = useCheckIn(unitId, shift?.id);
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose);

  const [showMap, setShowMap] = useState(false);
  const [mapOriginRect, setMapOriginRect] = useState(null);

  const [menuInitialGroup, setMenuInitialGroup] = useState(null);
  const [menuOriginRect, setMenuOriginRect] = useState(null);

  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        if (showMap || menuInitialGroup) return;
        e.stopPropagation();
        triggerClose();
      }
    };
    document.addEventListener('keydown', handleEsc, true);
    return () => document.removeEventListener('keydown', handleEsc, true);
  }, [showMap, menuInitialGroup, triggerClose]);

  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-50 grid place-items-center p-6 bg-black/70 backdrop-blur-md"
      onClick={(e) => { if (e.target === backdropRef.current) triggerClose(); }}
    >
      <CheckInConfirmation checkIn={checkIn} />

      {showMap && (
        <LockerMapModal
          originRect={mapOriginRect}
          onClose={() => {
            setShowMap(false);
            setMapOriginRect(null);
          }}
          onSelectLocker={(locker) => {
            checkIn.actions.selectSpecificLocker(locker);
          }}
        />
      )}

      {menuInitialGroup && (
        <FullMenuModal
          initialGroup={menuInitialGroup}
          originRect={menuOriginRect}
          onClose={() => {
            setMenuInitialGroup(null);
            setMenuOriginRect(null);
          }}
          onConfirm={(localCart) => {
            checkIn.actions.mergeMenuSelection(localCart);
          }}
        />
      )}

      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="surface-glass-card relative w-[calc(100vw-48px)] max-w-6xl h-[90vh] rounded-4xl flex flex-col overflow-hidden"
      >
        <div ref={contentRef} className="flex-1 flex flex-col w-full h-full" style={{ opacity: 0 }}>

          <div className="flex justify-between items-center px-8 py-5 border-b border-current/10 bg-current/5 shrink-0">
            <div className="flex items-center gap-5">
              <button type="button" onClick={triggerClose} className="btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer">
                <X size={18} strokeWidth={2.5} />
              </button>
              <div>
                <h1 className="text-xl font-bold tracking-tight leading-tight">Novo Check-in</h1>
                <p className="text-xs opacity-60 mt-0.5">
                  {checkIn.state.nfcEnabled
                    ? 'Entrada & Vinculação de Pulseira NFC'
                    : 'Entrada & Identificação por Comanda (NFC Desativado)'}
                </p>
              </div>
            </div>
            <div className="hidden md:flex flex-col items-end">
              <span className="text-xs font-semibold uppercase tracking-wider opacity-60">Status</span>
              <span className="text-sm font-bold text-accent tabular">
                {checkIn.state.isGuestActive ? 'Em Preenchimento' : 'Aguardando Cliente'}
              </span>
            </div>
          </div>

          <div className="flex-1 min-h-0 p-8 grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-8 overflow-hidden">
            <CheckInCanvas
              checkIn={checkIn}
              onOpenLockerMap={(rect) => {
                setMapOriginRect(rect);
                setShowMap(true);
              }}
              onOpenFullMenu={(group, rect) => {
                setMenuInitialGroup(group || 'Adicionais');
                setMenuOriginRect(rect);
              }}
            />
            <CheckInCommand checkIn={checkIn} />
          </div>

        </div>
      </div>
    </div>
  );
}