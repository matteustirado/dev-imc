import { useState, useEffect, useRef } from 'react';
import {
  Fingerprint,
  Loader2,
  Search,
  Smartphone,
  Ban,
  Delete,
  X
} from 'lucide-react';

const KEYBOARD_ROWS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['@', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', '.', '_', '-']
];

export function SelfServiceAuth({
  selfServiceEnabled,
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
    if (prevLookingUpRef.current && !isLookingUp && nfcEnabled && selfServiceEnabled) {
      nfcReaderRef.current.startScanning();
    }
    prevLookingUpRef.current = isLookingUp;
  }, [isLookingUp, nfcEnabled, selfServiceEnabled]);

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

  if (!selfServiceEnabled) {
    return (
      <div className="relative z-10 w-full h-full terminal-scroll overflow-y-auto flex flex-col items-center p-3 sm:p-6 animate-in fade-in duration-500">
        <div className="terminal-surface shrink-0 my-auto rounded-3xl p-5 sm:p-10 max-w-lg w-full flex flex-col items-center gap-6 shadow-2xl border border-white/20 text-center">
          <div className="w-20 h-20 rounded-3xl bg-warning/20 border border-warning/40 text-warning flex items-center justify-center">
            <Ban size={40} />
          </div>
          <div>
            <h2 className="text-2xl font-semibold text-white tracking-tight">Autoatendimento Desativado</h2>
            <p className="text-white/60 mt-2 text-base">
              Este terminal está temporariamente indisponível nas configurações do sistema.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (nfcEnabled) {
    return (
      <div className="relative z-10 w-full h-full terminal-scroll overflow-y-auto flex flex-col items-center p-2 sm:p-6 animate-in fade-in duration-500 select-none">
        <div className="terminal-surface shrink-0 my-auto rounded-3xl p-5 sm:p-10 max-w-lg w-full flex flex-col items-center gap-6 shadow-2xl border border-white/20 relative text-center">

          <button
            type="button"
            onClick={() => {
              if (!isLookingUp && !nfcReader.isScanning) nfcReader.startScanning();
            }}
            className={`w-24 h-24 sm:w-28 sm:h-28 rounded-full border flex items-center justify-center transition-all mt-2 cursor-pointer ${
              isLookingUp || nfcReader.isScanning
                ? 'bg-white/10 border-white/25 text-white animate-pulse'
                : 'bg-white/[0.06] border-white/15 text-white hover:border-white/30'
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

          <h2 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">
            {isLookingUp ? 'Identificando comanda...' : 'Encoste sua pulseira no leitor'}
          </h2>

          {(authError || nfcReader.readerError) && (
            <div className="w-full text-xs font-bold text-danger bg-danger-soft border border-danger/40 px-4 py-3 rounded-xl text-center">
              {authError || nfcReader.readerError}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="relative z-10 w-full h-full terminal-scroll overflow-y-auto flex flex-col items-center p-2 sm:p-6 animate-in fade-in duration-500 select-none">
      <div className="terminal-surface shrink-0 my-auto rounded-3xl p-2 sm:p-6 md:p-8 max-w-2xl w-full flex flex-col items-center gap-3 sm:gap-5 shadow-2xl border border-white/20 relative">

        <div className="flex flex-col items-center gap-3 pt-1">
          <div className={`w-16 h-16 rounded-full border-2 flex items-center justify-center transition-all ${
            isLookingUp
              ? 'bg-white/20 border-white/40 text-white animate-pulse'
              : 'bg-white/10 border-white/20 text-white'
          }`}>
            {isLookingUp ? (
              <Loader2 size={32} className="animate-spin" />
            ) : (
              <Search size={30} strokeWidth={2} />
            )}
          </div>

          <div className="text-center">
            <h2 className="text-2xl md:text-2xl sm:text-3xl font-semibold text-white tracking-tight">
              Informe sua Comanda
            </h2>
            <p className="text-white/60 mt-1 text-sm md:text-base">
              Use o teclado abaixo para digitar sua comanda (UUID), @username ou nº do armário.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="w-full flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row items-stretch gap-2 w-full">
            <div className="relative flex-1 min-w-0">
              <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40 pointer-events-none" />
              <input
                type="text"
                readOnly
                inputMode="none"
                autoComplete="off"
                value={codeInput}
                placeholder="Comanda, @username ou nº do armário..."
                className="terminal-control w-full h-14 pl-12 pr-12 rounded-xl text-white placeholder-white/40 outline-none focus:border-accent transition-all text-lg font-semibold tracking-wide"
              />
              {codeInput && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 text-white/70 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                  aria-label="Limpar campo"
                >
                  <X size={16} />
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={!codeInput.trim() || isLookingUp}
              className="terminal-primary min-h-12 px-6 rounded-xl text-sm md:text-base font-semibold shrink-0 disabled:opacity-40 cursor-pointer"
            >
              {isLookingUp ? 'Buscando...' : 'Acessar'}
            </button>
          </div>

          {authError && (
            <div className="text-xs font-bold text-danger bg-danger-soft border border-danger/40 px-4 py-2.5 rounded-xl text-center">
              {authError}
            </div>
          )}

          <div className="terminal-card w-full rounded-2xl p-2 sm:p-3 flex flex-col gap-2">
            {KEYBOARD_ROWS.map((row, rowIndex) => (
              <div key={rowIndex} className="flex flex-wrap items-center justify-center gap-1 sm:gap-1.5">
                {row.map((key) => (
                  <button
                    key={key}
                    type="button"
                    disabled={isLookingUp}
                    onClick={() => handleKeyPress(key)}
                    className="terminal-control grow basis-12 min-w-12 h-12 rounded-lg hover:bg-white/20 active:bg-white/25 text-white font-bold text-base md:text-lg flex items-center justify-center transition-colors cursor-pointer touch-manipulation"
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
                className="terminal-control h-12 px-5 rounded-xl hover:bg-white/20 active:bg-white/30 text-white/80 font-bold text-sm transition-colors disabled:opacity-35 cursor-pointer touch-manipulation"
              >
                Limpar
              </button>

              <button
                type="button"
                disabled={!codeInput || isLookingUp}
                onClick={handleBackspace}
                className="terminal-control flex-1 h-12 rounded-xl hover:bg-white/20 active:bg-white/30 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-35 cursor-pointer touch-manipulation"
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
