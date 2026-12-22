import { Tv, LogOut, ArrowLeft } from 'lucide-react';

export function DjTerminalPlaceholder({ onLogout, onBack }) {
  return (
    <div className="terminal-root w-full h-dvh relative overflow-hidden flex items-center justify-center p-4 sm:p-6 bg-[#090909]" data-theme="night">
      <div className="absolute inset-0 bg-center bg-cover opacity-45 blur-sm pointer-events-none" style={{ backgroundImage: 'url("/assets/bg-full-logo.webp")' }} />
      <div className="terminal-surface relative rounded-3xl p-6 sm:p-10 max-w-lg w-full flex flex-col items-center text-center gap-5">
        <div className="terminal-card w-16 h-16 rounded-2xl flex items-center justify-center"><Tv size={31} /></div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Telão de Clipes</h1>
          <p className="terminal-muted text-sm mt-2 leading-relaxed">O Telão de Clipes é executado no aplicativo desktop Vórtice Telão.</p>
        </div>
        {onBack ? (
          <button type="button" onClick={onBack} className="terminal-control h-12 rounded-full px-6 flex items-center gap-2 font-semibold"><ArrowLeft size={17} /> Voltar</button>
        ) : onLogout && (
          <button type="button" onClick={onLogout} className="terminal-control h-12 rounded-full px-6 flex items-center gap-2 font-semibold"><LogOut size={17} /> Encerrar sessão</button>
        )}
      </div>
    </div>
  );
}
