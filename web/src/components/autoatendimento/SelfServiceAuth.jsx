import { useState } from 'react';
import { Fingerprint, Loader2, Search, Smartphone, ArrowLeft, Ban } from 'lucide-react';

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

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!codeInput.trim() || isLookingUp) return;
    onSubmitCode(codeInput);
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

  return (
    <div className="relative z-10 w-full h-full flex flex-col items-center justify-center p-6 animate-in fade-in duration-500">
      <div className="surface-glass rounded-4xl p-10 md:p-12 max-w-lg w-full flex flex-col items-center gap-6 shadow-2xl border border-white/20 relative">
        <button
          type="button"
          onClick={onCancel}
          className="absolute top-6 left-6 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
          title="Voltar à tela inicial"
        >
          <ArrowLeft size={18} />
        </button>

        <div className={`w-24 h-24 rounded-full border-2 flex items-center justify-center transition-all ${
          isLookingUp
            ? 'bg-accent/20 border-accent text-accent animate-pulse'
            : nfcEnabled && nfcReader.isScanning
              ? 'bg-accent/20 border-accent text-accent animate-pulse'
              : 'bg-white/10 border-white/20 text-white'
        }`}>
          {isLookingUp ? (
            <Loader2 size={44} className="animate-spin" />
          ) : nfcEnabled && nfcReader.supportsWebNfc ? (
            <Smartphone size={44} strokeWidth={2} />
          ) : (
            <Fingerprint size={48} strokeWidth={2} />
          )}
        </div>

        <div className="text-center">
          <h2 className="text-3xl font-black text-white tracking-tight">
            {nfcEnabled ? 'Aproxime sua Pulseira' : 'Informe sua Comanda'}
          </h2>
          <p className="text-white/60 mt-2 text-base">
            {nfcEnabled
              ? 'Encoste sua pulseira NFC no leitor ou digite sua comanda, @username ou armário abaixo.'
              : 'Digite o código da sua comanda, seu @username ou o número do armário para pedir.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="w-full flex flex-col gap-3 mt-2">
          <div className="relative w-full">
            <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40" />
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder={
                nfcEnabled
                  ? 'Ou digite comanda, @username ou armário...'
                  : 'Comanda, @username ou nº do armário...'
              }
              className="w-full h-14 pl-12 pr-4 rounded-2xl bg-black/50 border border-white/20 text-white placeholder-white/40 outline-none focus:border-accent transition-all text-base font-bold"
            />
          </div>

          {(authError || nfcReader.readerError) && (
            <div className="text-xs font-bold text-danger bg-danger-soft border border-danger/40 px-4 py-3 rounded-xl text-center">
              {authError || nfcReader.readerError}
            </div>
          )}

          <button
            type="submit"
            disabled={!codeInput.trim() || isLookingUp}
            className="btn-primary w-full h-14! rounded-2xl! text-base! font-black disabled:opacity-40 cursor-pointer"
          >
            {isLookingUp ? 'Localizando comanda...' : 'Acessar Cardápio'}
          </button>
        </form>
      </div>
    </div>
  );
}
