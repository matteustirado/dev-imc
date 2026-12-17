import { Tv, LogOut } from 'lucide-react';

export function DjTerminalPlaceholder({ onLogout }) {
  return (
    <div className="w-full h-screen bg-[#0b1220] text-white flex items-center justify-center p-6">
      <div className="surface-glass rounded-4xl p-10 max-w-lg w-full flex flex-col items-center text-center gap-5 border border-white/15 shadow-2xl">
        <div className="w-16 h-16 rounded-3xl bg-accent/20 border border-accent/40 text-accent flex items-center justify-center">
          <Tv size={32} />
        </div>
        <div>
          <h1 className="text-2xl font-black tracking-tight">
            Credencial do App Telão de Clipes
          </h1>
          <p className="text-sm text-white/65 mt-2 leading-relaxed">
            Esta conta é exclusiva para autenticação do aplicativo desktop <strong>Vórtice Telão (Electron)</strong> e não opera pelo navegador web.
          </p>
        </div>
        {onLogout && (
          <button
            type="button"
            onClick={onLogout}
            className="h-11 px-6 rounded-2xl bg-white/10 hover:bg-white/20 text-sm font-bold flex items-center gap-2 cursor-pointer transition-colors"
          >
            <LogOut size={16} />
            <span>Encerrar Sessão</span>
          </button>
        )}
      </div>
    </div>
  );
}
