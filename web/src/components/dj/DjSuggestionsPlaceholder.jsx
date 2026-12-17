import { Sparkles, Clock } from 'lucide-react';

export function DjSuggestionsPlaceholder() {
  return (
    <div className="flex-1 surface-glass rounded-3xl p-8 flex flex-col items-center justify-center text-center gap-4">
      <div className="w-16 h-16 rounded-3xl bg-accent/15 border border-accent/30 text-accent flex items-center justify-center">
        <Sparkles size={28} />
      </div>
      <div className="max-w-md">
        <h2 className="text-lg font-black tracking-tight">Sugestões do Modo Descanso</h2>
        <p className="text-xs opacity-70 mt-2 leading-relaxed">
          Quando a Jukebox estiver fora do horário liberado, os clientes poderão sugerir músicas informando o WhatsApp. A fila de triagem e adição rápida ao acervo entra na <strong>Etapa 7</strong>.
        </p>
      </div>
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-bold opacity-75">
        <Clock size={12} /> Disponível na Etapa 7
      </span>
    </div>
  );
}
