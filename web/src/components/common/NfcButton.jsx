import { Fingerprint, Loader2 } from 'lucide-react';

export function NfcButton({ label, onClick, disabled = false, active = false, busy = false, title = label }) {
  return (
    <button type="button" className="operation-search-toggle consumption-nfc" aria-label={label} title={title}
      aria-pressed={active} disabled={disabled || busy} onClick={onClick}>
      {busy ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Fingerprint size={19} aria-hidden="true" />}
    </button>
  );
}
