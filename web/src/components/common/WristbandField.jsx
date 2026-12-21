import { NfcButton } from './NfcButton';

export function WristbandButton({ state, onToggle, disabled = false }) {
  const active = state.nfcReader.isScanning;
  const label = state.nfcLinked ? 'Desvincular pulseira NFC' : active ? 'Parar leitura NFC' : 'Vincular pulseira NFC';

  return (
    <NfcButton label={label} title={!state.nfcEnabled ? 'NFC desativado nesta unidade' : disabled ? 'Selecione o cliente primeiro' : label}
      onClick={onToggle} active={active} disabled={disabled || !state.nfcEnabled} busy={state.isValidatingNfc} />
  );
}

export function WristbandFeedback({ state }) {
  if (!state.nfcEnabled) return null;
  const error = state.nfcError || state.nfcReader.readerError;

  if (error) return <p className="text-xs font-semibold text-danger" role="alert">{error}</p>;
  if (state.nfcLinked) return <p className="text-xs font-semibold text-success" role="status">Pulseira vinculada</p>;
  if (state.nfcReader.isScanning) return <p className="text-xs text-work-muted" role="status">Aproxime a pulseira do leitor.</p>;
  return null;
}
