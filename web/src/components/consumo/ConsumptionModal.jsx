import { useEffect, useId, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, CookingPot, Fingerprint, Loader2, Lock, PackagePlus, Search, X } from 'lucide-react';
import { api } from '../../services/api';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { LockerMapModal } from '../armarios/LockerMapModal';
import { useLockers } from '../armarios/useLockers';
import { formatCurrency } from '../checkin/useCheckIn';
import { OperationHeader, OperationLayout } from '../common/OperationLayout';
import { ConsumptionCanvas } from './ConsumptionCanvas';
import { ConsumptionCommand } from './ConsumptionCommand';
import { useConsumption } from './useConsumption';

const sections = [
  { id: 'lockers', label: 'Armários', Icon: Lock },
  { id: 'bar', label: 'Bar & Cozinha', Icon: CookingPot },
  { id: 'additional', label: 'Adicionais', Icon: PackagePlus }
];

export function ConsumptionModal({ unitId, onClose }) {
  const titleId = useId();
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(null, onClose, { verticalInset: 0 });
  const { data: shift } = useQuery({
    queryKey: ['current-shift'],
    queryFn: async () => (await api.get('/shifts/current')).data.shift,
    staleTime: 15000
  });
  const consumo = useConsumption(unitId, shift?.id);
  const { state, actions, mutations } = consumo;
  const { mutations: { swapLockerMutation } } = useLockers();
  const [section, setSection] = useState('lockers');
  const [mapOrigin, setMapOrigin] = useState(null);
  const [lockerNotice, setLockerNotice] = useState(null);
  const lockerButtonRef = useRef(null);
  const pending = mutations.launchMutation.isPending || swapLockerMutation.isPending;
  const tab = state.customerTab;
  const lookupError = state.lookupError || (state.nfcEnabled ? state.nfcReader.readerError : '');

  useEffect(() => {
    const opener = document.activeElement;
    modalRef.current?.querySelector('header button')?.focus();
    return () => { if (opener instanceof HTMLElement && opener.isConnected) opener.focus(); };
  }, [modalRef]);

  function close() {
    if (!pending && !mapOrigin) triggerClose();
  }

  function onKeyDown(event) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      close();
      return;
    }
    if (event.key !== 'Tab') return;
    const controls = Array.from(modalRef.current?.querySelectorAll('button:not(:disabled), input:not(:disabled), [tabindex="0"]') || [])
      .filter((control) => control.getClientRects().length);
    if (!controls.length || document.activeElement !== (event.shiftKey ? controls[0] : controls.at(-1))) return;
    event.preventDefault();
    (event.shiftKey ? controls.at(-1) : controls[0]).focus();
  }

  async function changeLocker(locker) {
    if (!tab?.checkInId) return false;
    try {
      await swapLockerMutation.mutateAsync({ checkInId: tab.checkInId, newLockerId: locker.id });
    } catch (error) {
      setLockerNotice({ error: true, text: error.response?.data?.error || 'Não foi possível trocar o armário.' });
      setMapOrigin(null);
      lockerButtonRef.current?.focus();
      return false;
    }
    setLockerNotice({ text: 'Armário trocado para #' + locker.number + '.' });
    try {
      await actions.refreshCustomer();
    } catch {
      setLockerNotice({ text: 'Armário trocado para #' + locker.number + '. Leia a comanda novamente para atualizar os valores.' });
    }
    return true;
  }

  return (
    <>
      <div ref={backdropRef} className="operation-viewport fixed inset-0 z-50"
        onClick={(event) => { if (event.target === backdropRef.current) close(); }}>
        <div ref={modalRef} role="dialog" aria-modal={!mapOrigin} aria-labelledby={titleId} onKeyDown={onKeyDown}
          className="operation-window relative w-full min-w-0" inert={mapOrigin ? '' : undefined}>
          <div ref={contentRef} className="operation-shell" style={{ opacity: 0 }}>
            <OperationHeader titleId={titleId} title="Lançar consumo" subtitle="Selecione uma comanda aberta." onClose={close} />
            <OperationLayout summaryLabel="Novos pedidos" total={formatCurrency(state.grandTotal)}
              error={state.orderError || (state.limitExceeded ? 'Limite de consumo excedido nesta comanda.' : '')}
              renderSummary={(dock) => <ConsumptionCommand consumo={consumo} dock={dock} />}>
              <div className="grid min-w-0 gap-3">
                <section className="surface-solid grid gap-2 rounded-2xl p-3" aria-label="Identificar comanda">
                  {tab ? (
                    <div className="flex min-w-0 items-center justify-between gap-2">
                      <div className="min-w-0">
                        <strong className="lost-ellipsis">{tab.guestName}</strong>
                        <p className="text-xs text-work-muted break-words">Comanda {tab.comandaCode}{tab.lockerNumber && ' · Armário #' + tab.lockerNumber}</p>
                        <p className="text-xs text-work-muted">Total da comanda: {formatCurrency(tab.tabTotal)}{tab.isVip && ' · VIP'}</p>
                        {tab.consumptionBlocked && <span className="text-xs font-semibold text-danger">Consumo bloqueado</span>}
                      </div>
                      <button type="button" className="operation-close shrink-0" aria-label="Selecionar outra comanda"
                        disabled={pending} onClick={() => { setLockerNotice(null); actions.clearCustomer(); setSection('lockers'); }}>
                        <X size={17} aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <form className="consumption-search-form" onSubmit={(event) => {
                      event.preventDefault();
                      if (state.isLookingUp || !state.searchComanda.trim()) return;
                      state.nfcReader.stopScanning();
                      state.nfcReader.setReaderError('');
                      void actions.lookupCustomer(state.searchComanda);
                    }}>
                      <button type="button" className="operation-search-toggle consumption-nfc"
                        aria-label={state.nfcReader.isScanning ? 'Parar leitura NFC' : 'Buscar com NFC'}
                        title={state.nfcEnabled ? 'Ler pulseira NFC' : 'NFC desativado nesta unidade'}
                        aria-pressed={state.nfcReader.isScanning}
                        disabled={!state.nfcEnabled || state.isLookingUp}
                        onClick={() => state.nfcReader.isScanning ? state.nfcReader.stopScanning() : void state.nfcReader.startScanning()}>
                        <Fingerprint size={19} aria-hidden="true" />
                      </button>
                      <div className="history-search">
                        <Search size={16} aria-hidden="true" />
                        <input className="history-search-input" type="search" aria-label="Buscar comanda"
                          placeholder="Comanda, @usuário ou armário" value={state.searchComanda}
                          onChange={(event) => actions.setSearchComanda(event.target.value)} />
                      </div>
                      <button type="submit" className="btn-primary" disabled={!state.searchComanda.trim() || state.isLookingUp}>
                        {state.isLookingUp ? <Loader2 size={16} className="animate-spin" aria-label="Buscando comanda" /> : 'Buscar'}
                      </button>
                    </form>
                  )}
                  {!tab && state.nfcReader.isScanning && <p role="status" className="text-xs text-work-muted">Aproxime a pulseira do leitor NFC.</p>}
                  {lookupError && <p role="alert" className="text-xs font-semibold text-danger">{lookupError}</p>}
                </section>
                <div className="grid gap-2" role="group" aria-label="Tipo de lançamento">
                  {sections.map(({ id, label, Icon }) => {
                    const expanded = section === id;
                    const headingId = titleId + '-' + id;
                    const panelId = headingId + '-panel';
                    return (
                      <section key={id} className="surface-solid consumption-section rounded-2xl border">
                        <h2>
                          <button id={headingId} type="button" className="consumption-section-toggle"
                            aria-expanded={expanded} aria-controls={panelId}
                            onClick={() => setSection(expanded ? null : id)}>
                            <Icon size={17} aria-hidden="true" />
                            <span>{label}</span>
                            <ChevronDown size={17} aria-hidden="true" />
                          </button>
                        </h2>
                        <div id={panelId} role="region" aria-labelledby={headingId} hidden={!expanded} className="consumption-section-body">
                          {expanded && (!tab ? <p className="text-sm text-work-muted">Busque uma comanda para continuar.</p>
                            : id === 'lockers' ? (
                              <div className="grid gap-2">
                                <p className="text-sm">{tab.lockerNumber ? 'Armário atual #' + tab.lockerNumber : 'Nenhum armário vinculado'}</p>
                                <button ref={lockerButtonRef} type="button" className="btn-secondary w-fit" disabled={pending}
                                  onClick={(event) => { setLockerNotice(null); setMapOrigin(event.currentTarget.getBoundingClientRect()); }}>
                                  {tab.lockerNumber ? 'Trocar armário' : 'Selecionar armário'}
                                </button>
                                {lockerNotice && <p role={lockerNotice.error ? 'alert' : 'status'}
                                  className={lockerNotice.error ? 'text-danger text-sm' : 'text-success text-sm'}>{lockerNotice.text}</p>}
                              </div>
                            ) : <ConsumptionCanvas consumo={consumo} section={id} disabled={pending || tab.consumptionBlocked} />)}
                        </div>
                      </section>
                    );
                  })}
                </div>
              </div>
            </OperationLayout>
          </div>
        </div>
      </div>
      {mapOrigin && <LockerMapModal originRect={mapOrigin} subtitle="Selecione o novo armário"
        onSelectLocker={changeLocker} onClose={() => {
          setMapOrigin(null);
          requestAnimationFrame(() => lockerButtonRef.current?.focus());
        }} />}
    </>
  );
}
