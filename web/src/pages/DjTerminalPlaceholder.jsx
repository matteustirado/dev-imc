import { Radio, Tv, ArrowLeft } from 'lucide-react';

export function DjTerminalPlaceholder({ mode = 'jukebox', onExitDisplay }) {
  const isScreen = mode === 'telao_clipes';
  const Icon = isScreen ? Tv : Radio;

  return (
    <div className="w-full h-screen bg-[#0b1220] text-white flex items-center justify-center p-6">
      <div className="surface-glass rounded-4xl p-10 max-w-lg w-full flex flex-col items-center text-center gap-5 border border-white/15 shadow-2xl">
        <div className="w-16 h-16 rounded-3xl bg-accent/20 border border-accent/40 text-accent flex items-center justify-center">
          <Icon size={32} />
        </div>
        <div>
          <h1 className="text-2xl font-black tracking-tight">
            {isScreen ? 'Telão de Clipes' : 'Totem Jukebox'}
          </h1>
          <p className="text-sm text-white/65 mt-2 leading-relaxed">
            {isScreen
              ? 'Terminal dedicado autenticado. O player duplo será conectado na Etapa 5 (App Electron).'
              : 'Terminal dedicado autenticado. A interface Liquid Glass da Jukebox será ativada na Etapa 7.'}
          </p>
        </div>
        {onExitDisplay ? (
          <button
            type="button"
            onClick={onExitDisplay}
            className="h-11 px-6 rounded-2xl bg-white/10 hover:bg-white/20 text-sm font-bold flex items-center gap-2 cursor-pointer transition-colors"
          >
            <ArrowLeft size={16} />
            <span>Voltar ao Painel</span>
          </button>
        ) : (
          <span className="text-[11px] font-mono text-white/40">
            Terminal restrito · Ctrl+Shift+L para encerrar sessão
          </span>
        )}
      </div>
    </div>
  );
}
