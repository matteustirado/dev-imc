import { useState, useEffect, useRef } from 'react';
import {
  Fingerprint,
  Loader2,
  Search,
  Smartphone,
  Delete,
  X
} from 'lucide-react';

const KEYBOARD_ROWS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['@', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', '.', '_', '-']
];

export function JukeboxAuth({
  nfcEnabled,
  nfcReader,
  isLookingUp,
  authError,
  onSubmitCode
}) {
  const [codeInput, setCodeInput] = useState('');
  const prevLookingUpRef = useRef(isLookingUp);
  const nfcReaderRef = useRef(nfcReader);
  nfcReaderRef.current = nfcReader;

  useEffect(() => {
    if (prevLookingUpRef.current && !isLookingUp && nfcEnabled) {
      nfcReaderRef.current.startScanning();
    }
    prevLookingUpRef.current = isLookingUp;
  }, [isLookingUp, nfcEnabled]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!codeInput.trim() || isLookingUp) return;
    onSubmitCode(codeInput);
  };

  const handleKeyPress = (key) => {
    if (isLookingUp) return;
    setCodeInput((prev) => (prev.length >= 40 ? prev : `${prev}${key}`));
  };

  const handleBackspace = () => {
    if (isLookingUp) return;
    setCodeInput((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    if (isLookingUp) return;
    setCodeInput('');
  };

  if (nfcEnabled) {
    return (
      <div className="relative z-10 w-full h-full overflow-y-auto terminal-scroll flex flex-col items-center p-2 sm:p-4 md:p-5 animate-in fade-in duration-500 select-none">
        <div className="terminal-surface shrink-0 rounded-2xl sm:rounded-[28px] p-5 md:p-9 my-auto max-w-lg w-full flex flex-col items-center gap-6 shadow-2xl border border-white/20 relative text-center">
          <button
            type="button"
            onClick={() => {
              if (!isLookingUp && !nfcReader.isScanning) nfcReader.startScanning();
            }}
            className={`w-28 h-28 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
              isLookingUp || nfcReader.isScanning
                ? 'bg-white/8 border-white/25 text-white'
                : 'bg-white/5 border-white/15 text-white hover:border-white/35'
            }`}
            aria-label="Ativar leitura NFC"
          >
            {isLookingUp ? (
              <Loader2 size={46} className="animate-spin" />
            ) : nfcReader.supportsWebNfc ? (
              <Smartphone size={46} strokeWidth={2} />
            ) : (
              <Fingerprint size={50} strokeWidth={2} />
            )}
          </button>

          <h2 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight" aria-live="polite">
            {isLookingUp ? 'Identificando comanda...' : 'Encoste sua pulseira no leitor'}
          </h2>

          {(authError || nfcReader.readerError) && (
            <div className="w-full text-base font-semibold text-amber-300 bg-amber-400/10 border border-amber-400/35 px-4 py-3 rounded-xl text-center">
              {authError || nfcReader.readerError}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="relative z-10 w-full h-full overflow-y-auto terminal-scroll flex flex-col items-center p-2 sm:p-4 md:p-5 animate-in fade-in duration-500 select-none">
      <div className="terminal-surface shrink-0 rounded-2xl sm:rounded-[28px] p-3 sm:p-5 my-auto shrink-0 max-w-2xl w-full flex flex-col items-center gap-5 shadow-2xl border border-white/20 relative">
        <div className="flex flex-col items-center gap-3 pt-1">
          <div
            className={`w-16 h-16 rounded-full border-2 flex items-center justify-center transition-all ${
              isLookingUp
                ? 'bg-accent/20 border-accent text-accent animate-pulse'
                : 'bg-white/10 border-white/20 text-white'
            }`}
          >
            {isLookingUp ? (
              <Loader2 size={32} className="animate-spin" />
            ) : (
              <Search size={30} strokeWidth={2} />
            )}
          </div>

          <div className="text-center">
            <h2 className="text-2xl md:text-3xl font-black text-white tracking-tight">
              Informe sua Comanda
            </h2>
            <p className="text-white/60 mt-1 text-sm md:text-base">
              Use o teclado abaixo para digitar sua comanda (UUID), @username ou nº do armário.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="w-full flex flex-col gap-3">
          <div className="flex items-center gap-2.5 w-full">
            <div className="relative flex-1 min-w-0">
              <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40 pointer-events-none" />
              <input
                type="text"
                readOnly
                inputMode="none"
                autoComplete="off"
                value={codeInput}
                placeholder="Comanda, @username ou nº do armário..."
                className="terminal-control w-full h-14 pl-9 sm:pl-12 pr-12 rounded-xl text-white placeholder-white/40 outline-none focus:border-accent transition-all text-lg font-black tracking-wide"
              />
              {codeInput && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="absolute right-0 top-1/2 -translate-y-1/2 w-12 h-12 rounded-xl hover:bg-white/10 text-white/70 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                  aria-label="Limpar campo"
                >
                  <X size={16} />
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={!codeInput.trim() || isLookingUp}
              className="terminal-primary h-14! px-3! sm:px-6! rounded-xl! text-sm! md:text-base! font-black shrink-0 disabled:opacity-40 cursor-pointer"
            >
              {isLookingUp ? 'Buscando...' : 'Acessar'}
            </button>
          </div>

          {authError && (
            <div className="text-base font-semibold text-amber-300 bg-amber-400/10 border border-amber-400/35 px-4 py-2.5 rounded-xl text-center">
              {authError}
            </div>
          )}

          <div className="terminal-card w-full rounded-xl sm:rounded-2xl p-1.5 sm:p-3 flex flex-col gap-1 sm:gap-1.5">
            {KEYBOARD_ROWS.map((row, rowIndex) => (
              <div key={rowIndex} className="flex items-center justify-center gap-1.5">
                {row.map((key) => (
                  <button
                    key={key}
                    type="button"
                    disabled={isLookingUp}
                    onClick={() => handleKeyPress(key)}
                    className="flex-1 h-12 min-w-0 rounded-xl terminal-control active:bg-white/20 text-white font-bold text-base md:text-lg flex items-center justify-center transition-colors cursor-pointer touch-manipulation"
                  >
                    {key}
                  </button>
                ))}
              </div>
            ))}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                disabled={!codeInput || isLookingUp}
                onClick={handleClear}
                className="h-12 px-2 sm:px-4 rounded-xl terminal-control active:bg-white/20 text-white/80 font-bold text-sm transition-colors disabled:opacity-35 cursor-pointer touch-manipulation"
              >
                Limpar
              </button>

              <button
                type="button"
                disabled={!codeInput || isLookingUp}
                onClick={handleBackspace}
                className="flex-1 h-12 rounded-xl terminal-control active:bg-white/20 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-35 cursor-pointer touch-manipulation"
              >
                <Delete size={18} />
                <span>Apagar</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
