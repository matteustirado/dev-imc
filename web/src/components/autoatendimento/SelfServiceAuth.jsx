import { useState, useEffect, useRef } from 'react';
import {
  Fingerprint,
  Loader2,
  Search,
  Smartphone,
  ArrowLeft,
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
  onSubmitCode,
  onCancel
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
      <div className="relative z-10 w-full h-full flex flex-col items-center justify-center p-6 animate-in fade-in duration-500">
        <div className="surface-glass rounded-4xl p-12 max-w-lg w-full flex flex-col items-center gap-6 shadow-2xl border border-white/20 text-center">
          <div className="w-20 h-20 rounded-3xl bg-warning/20 border border-warning/40 text-warning flex items-center justify-center">
            <Ban size={40} />
          </div>
          <div>
            <h2 className="text-2xl font-black text-white tracking-tight">Autoatendimento Desativado</h2>
            <p className="text-white/60 mt-2 text-base">
              Este terminal está temporariamente indisponível nas configurações do sistema.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="h-12 px-8 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-bold text-sm transition-colors cursor-pointer"
          >
            Voltar
          </button>
        </div>
      </div>
    );
  }

  if (nfcEnabled) {
    return (
      <div className="relative z-10 w-full h-full flex flex-col items-center justify-center p-4 md:p-6 animate-in fade-in duration-500 select-none">
        <div className="surface-glass rounded-4xl p-8 md:p-12 max-w-lg w-full flex flex-col items-center gap-6 shadow-2xl border border-white/20 relative text-center">
          <button
            type="button"
            onClick={onCancel}
            className="absolute top-5 left-5 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
            title="Voltar à tela inicial"
          >
            <ArrowLeft size={18} />
          </button>

          <button
            type="button"
            onClick={() => {
              if (!isLookingUp && !nfcReader.isScanning) nfcReader.startScanning();
            }}
            className={`w-28 h-28 rounded-full border-4 flex items-center justify-center transition-all mt-2 cursor-pointer ${
              isLookingUp || nfcReader.isScanning
                ? 'bg-accent/20 border-accent text-accent animate-pulse shadow-[0_0_40px_rgba(0,0,0,0.25)]'
                : 'bg-white/10 border-white/20 text-white hover:border-accent'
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

          <div>
            <h2 className="text-3xl font-black text-white tracking-tight">
              Aproxime sua Pulseira
            </h2>
            <p className="text-white/65 mt-2 text-base">
              Encoste sua pulseira NFC no leitor para abrir o cardápio.
            </p>
          </div>

          <span className="px-4 py-2 rounded-full bg-white/10 border border-white/15 text-xs font-bold uppercase tracking-widest text-white/80">
            {isLookingUp
              ? 'Identificando comanda...'
              : nfcReader.isScanning
                ? 'Leitor NFC pronto'
                : 'Toque no ícone para ativar o leitor'}
          </span>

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
    <div className="relative z-10 w-full h-full flex flex-col items-center justify-center p-4 md:p-6 animate-in fade-in duration-500 select-none">
      <div className="surface-glass rounded-4xl p-6 md:p-8 max-w-2xl w-full flex flex-col items-center gap-5 shadow-2xl border border-white/20 relative">
        <button
          type="button"
          onClick={onCancel}
          className="absolute top-5 left-5 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
          title="Voltar à tela inicial"
        >
          <ArrowLeft size={18} />
        </button>

        <div className="flex flex-col items-center gap-3 pt-1">
          <div className={`w-16 h-16 rounded-full border-2 flex items-center justify-center transition-all ${
            isLookingUp
              ? 'bg-accent/20 border-accent text-accent animate-pulse'
              : 'bg-white/10 border-white/20 text-white'
          }`}>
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
            <div className="relative flex-1">
              <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40 pointer-events-none" />
              <input
                type="text"
                readOnly
                inputMode="none"
                autoComplete="off"
                value={codeInput}
                placeholder="Comanda, @username ou nº do armário..."
                className="w-full h-14 pl-12 pr-12 rounded-2xl bg-black/50 border border-white/20 text-white placeholder-white/40 outline-none focus:border-accent transition-all text-lg font-black tracking-wide"
              />
              {codeInput && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white/70 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                  aria-label="Limpar campo"
                >
                  <X size={16} />
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={!codeInput.trim() || isLookingUp}
              className="btn-primary h-14! px-6! rounded-2xl! text-sm! md:text-base! font-black shrink-0 disabled:opacity-40 cursor-pointer"
            >
              {isLookingUp ? 'Buscando...' : 'Acessar'}
            </button>
          </div>

          {authError && (
            <div className="text-xs font-bold text-danger bg-danger-soft border border-danger/40 px-4 py-2.5 rounded-xl text-center">
              {authError}
            </div>
          )}

          <div className="w-full rounded-3xl bg-black/40 border border-white/15 p-3 flex flex-col gap-2">
            {KEYBOARD_ROWS.map((row, rowIndex) => (
              <div key={rowIndex} className="flex items-center justify-center gap-1.5">
                {row.map((key) => (
                  <button
                    key={key}
                    type="button"
                    disabled={isLookingUp}
                    onClick={() => handleKeyPress(key)}
                    className="flex-1 h-11 md:h-12 min-w-0 rounded-xl bg-white/10 hover:bg-white/20 active:bg-accent active:text-black border border-white/10 text-white font-bold text-base md:text-lg flex items-center justify-center transition-colors cursor-pointer touch-manipulation"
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
                className="h-12 px-5 rounded-xl bg-white/10 hover:bg-white/20 active:bg-white/30 border border-white/10 text-white/80 font-bold text-sm transition-colors disabled:opacity-35 cursor-pointer touch-manipulation"
              >
                Limpar
              </button>

              <button
                type="button"
                disabled={!codeInput || isLookingUp}
                onClick={handleBackspace}
                className="flex-1 h-12 rounded-xl bg-white/10 hover:bg-white/20 active:bg-white/30 border border-white/10 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-35 cursor-pointer touch-manipulation"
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
