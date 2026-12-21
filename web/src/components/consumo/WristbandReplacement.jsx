import { useState } from 'react';
import { Fingerprint, Plus } from 'lucide-react';
import { useNfcReader } from '../../hooks/useNfcReader';
import { formatCurrency } from '../checkin/useCheckIn';
import { NfcButton } from '../common/NfcButton';

export function WristbandReplacement({ consumo, product, disabled }) {
  const [open, setOpen] = useState(false);
  const [scannedTag, setScannedTag] = useState('');
  const configuredAmount = Number(product.price ?? 0);
  const priceLabel = configuredAmount > 0 ? formatCurrency(configuredAmount) : 'Sem cobrança';
  const { state, mutations: { replaceWristbandMutation: mutation } } = consumo;
  const reader = useNfcReader({ enabled: state.nfcEnabled, onRead: setScannedTag });

  function start() {
    mutation.reset();
    setScannedTag('');
    setOpen(true);
    void reader.startScanning();
  }

  function cancel() {
    reader.stopScanning();
    reader.setReaderError('');
    mutation.reset();
    setScannedTag('');
    setOpen(false);
  }

  return (
    <section className="surface-solid grid gap-2 rounded-xl border border-solid-border p-2.5" aria-label="TAG NFC">
      <div className="consumption-row">
        <div className="flex min-w-0 items-center gap-2">
          <span className="lost-thumb"><Fingerprint size={17} aria-hidden="true" /></span>
          <div className="min-w-0">
            <strong className="text-sm">TAG NFC</strong>
            <small className="block text-work-muted">Troca de pulseira · {priceLabel}</small>
          </div>
        </div>
        {!open && <button type="button" className="lost-icon" aria-label="Adicionar TAG NFC" title={state.nfcEnabled ? 'Trocar pulseira NFC' : 'NFC desativado nesta unidade'}
          disabled={disabled || !state.nfcEnabled} onClick={start}><Plus size={15} aria-hidden="true" /></button>}
      </div>
      {open && <div className="grid gap-2 border-t border-solid-border pt-2">
        <p className="text-sm text-work-muted" role="status">{scannedTag ? ('Nova TAG lida. Confirme a troca: ' + priceLabel + '.') : 'Aproxime a nova TAG do leitor.'}</p>
        {(reader.readerError || mutation.error) && <p role="alert" className="text-xs font-semibold text-danger">
          {mutation.error?.response?.data?.error || reader.readerError || 'Não foi possível trocar a TAG NFC.'}
        </p>}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {!scannedTag && <NfcButton label={reader.isScanning ? 'Parar leitura da nova TAG' : 'Ler a nova TAG'}
            active={reader.isScanning} disabled={!state.nfcEnabled} onClick={() => reader.isScanning ? reader.stopScanning() : void reader.startScanning()} />}
          <button type="button" className="btn-secondary" disabled={mutation.isPending} onClick={cancel}>Cancelar</button>
          {scannedTag && <button type="button" className="btn-primary" disabled={disabled || !state.nfcEnabled}
            onClick={() => mutation.mutate({ product, scannedTag, expectedPriceCents: Math.round(configuredAmount * 100) }, { onSuccess: cancel })}>Confirmar troca</button>}
        </div>
      </div>}
    </section>
  );
}
