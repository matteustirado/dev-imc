import { NfcButton } from './NfcButton';

export function WristbandField({ state, onToggle }) {
  const active = state.nfcReader.isScanning;
  const label = state.nfcLinked ? 'Desvincular pulseira NFC' : active ? 'Parar leitura NFC' : 'Vincular pulseira NFC';
  const status = !state.nfcEnabled ? 'NFC desativado' : state.nfcLinked ? 'Pulseira vinculada' : active ? 'Aproxime a pulseira do leitor' : 'Vincular pulseira NFC';
  const error = state.nfcError || state.nfcReader.readerError;

  return (
    <div className="grid min-w-0 gap-2 shrink-0">
      <div className="surface-solid flex min-w-0 items-center gap-2 rounded-2xl border p-2">
        <NfcButton label={label} title={state.nfcEnabled ? label : 'NFC desativado nesta unidade'} onClick={onToggle}
          active={active} disabled={!state.nfcEnabled} busy={state.isValidatingNfc} />
        <span className={state.nfcLinked ? 'text-sm font-semibold text-success' : 'text-sm font-semibold text-work-muted'} role="status">{status}</span>
      </div>
      {state.nfcEnabled && error && <p className="text-xs font-semibold text-danger" role="alert">{error}</p>}
    </div>
  );
}
