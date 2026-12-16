import { useState } from 'react';
import {
  RefreshCw,
  Wine,
  Coffee,
  Loader2,
  CheckCircle2,
  LogOut,
  Wifi,
  WifiOff,
  MessageCircle,
  Settings,
  Sun,
  Moon
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useBarQueue } from '../components/bar/useBarQueue';
import { BarQueueCard } from '../components/bar/BarQueueCard';
import { BarRecipeModal } from '../components/bar/BarRecipeModal';
import { CopyrightFooter } from '../components/common/CopyrightFooter';

export function BarQueue({
  station = 'SOFT',
  unitId,
  socket,
  theme = 'night',
  onToggleTheme,
  onExitDisplay,
  onOpenChat,
  onOpenSettings,
  unreadChatCount = 0
}) {
  const { logout } = useAuth();
  const { state, actions, mutations } = useBarQueue({ station, unitId, socket });
  const [selectedRecipeItem, setSelectedRecipeItem] = useState(null);

  const isPrep = station === 'PREP';

  return (
    <div className="w-full h-screen overflow-hidden relative flex flex-col bg-transparent text-ink">
      <div className="relative z-10 flex-1 flex flex-col max-w-[1600px] w-full mx-auto px-5 pt-5 pb-7 md:px-7 md:pt-7 md:pb-8 gap-5 min-h-0">
        <header className="surface-solid rounded-3xl px-6 py-4 flex items-center justify-between gap-4 border border-solid-border-strong shrink-0 shadow-xl">
          <div className="flex items-center gap-4 min-w-0">
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${isPrep ? 'bg-accent/20 text-accent' : 'bg-emerald-500/20 text-emerald-400'}`}>
              {isPrep ? <Wine size={24} /> : <Coffee size={24} />}
            </div>
            <div className="min-w-0">
              <h1 className="text-xl md:text-2xl font-black tracking-tight text-ink truncate">
                {isPrep ? 'Tablet Barman · Preparo' : 'Tablet Atendente · Itens Prontos'}
              </h1>
              <p className="text-xs text-ink-muted mt-0.5 truncate">
                {isPrep
                  ? 'Clique 1x ou em Detalhar para ver a receita · Clique 2x para marcar como entregue'
                  : 'Águas, latas, cervejas e alimentos prontos · Clique 2x no card para entregar'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 md:gap-3 shrink-0">
            <div className="hidden sm:flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-solid-panel border border-solid-border-strong text-xs font-bold">
              {state.isConnected ? (
                <>
                  <Wifi size={14} className="text-success" />
                  <span className="text-success">Ao vivo</span>
                </>
              ) : (
                <>
                  <WifiOff size={14} className="text-warning" />
                  <span className="text-warning">Sincronizando</span>
                </>
              )}
            </div>

            <div className="px-4 py-2 rounded-2xl bg-accent-soft border border-accent/25 text-accent text-sm font-black tabular-nums">
              {state.queue.length} na fila
            </div>

            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                className="w-11 h-11 rounded-2xl bg-solid-panel hover:bg-solid-border border border-solid-border-strong text-ink flex items-center justify-center cursor-pointer transition-colors"
                title={theme === 'night' ? 'Alternar para tema Dia' : 'Alternar para tema Noite'}
                aria-label="Alternar tema Dia e Noite"
              >
                {theme === 'night' ? <Moon size={18} /> : <Sun size={18} />}
              </button>
            )}

            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="w-11 h-11 rounded-2xl bg-solid-panel hover:bg-solid-border border border-solid-border-strong text-ink flex items-center justify-center cursor-pointer transition-colors"
                title="Configurações Pessoais"
                aria-label="Configurações Pessoais"
              >
                <Settings size={18} />
              </button>
            )}

            {onOpenChat && (
              <button
                type="button"
                onClick={onOpenChat}
                className="w-11 h-11 rounded-2xl bg-solid-panel hover:bg-solid-border border border-solid-border-strong text-ink flex items-center justify-center cursor-pointer transition-colors relative"
                title="Chat Interno"
                aria-label="Chat Interno"
              >
                <MessageCircle size={18} />
                {unreadChatCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full bg-accent text-white text-[10px] font-black flex items-center justify-center tabular-nums shadow-md">
                    {unreadChatCount > 99 ? '99+' : unreadChatCount}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => actions.refetch()}
              className="w-11 h-11 rounded-2xl bg-solid-panel hover:bg-solid-border border border-solid-border-strong text-ink flex items-center justify-center cursor-pointer transition-colors"
              title="Atualizar fila"
              aria-label="Atualizar fila"
            >
              <RefreshCw size={18} className={state.isFetching ? 'animate-spin text-accent' : ''} />
            </button>

            {onExitDisplay ? (
              <button
                type="button"
                onClick={onExitDisplay}
                className="w-11 h-11 rounded-2xl bg-solid-panel hover:bg-danger-soft hover:text-danger border border-solid-border-strong text-ink-muted flex items-center justify-center cursor-pointer transition-colors"
                title="Voltar ao painel"
                aria-label="Voltar ao painel"
              >
                <LogOut size={18} />
              </button>
            ) : logout ? (
              <button
                type="button"
                onClick={logout}
                className="w-11 h-11 rounded-2xl bg-solid-panel hover:bg-danger-soft hover:text-danger border border-solid-border-strong text-ink-muted flex items-center justify-center cursor-pointer transition-colors"
                title="Encerrar sessão"
                aria-label="Encerrar sessão"
              >
                <LogOut size={18} />
              </button>
            ) : null}
          </div>
        </header>

        {state.deliverError && (
          <div className="px-5 py-3 rounded-2xl bg-danger-soft border border-danger/40 text-danger text-xs font-bold shrink-0">
            {state.deliverError}
          </div>
        )}

        <main className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-2">
          {state.isLoading ? (
            <div className="w-full h-full flex items-center justify-center px-6">
              <div className="surface-solid rounded-3xl px-8 py-6 border border-solid-border-strong shadow-xl flex flex-col items-center gap-3 text-accent">
                <Loader2 size={36} className="animate-spin" />
                <span className="text-sm font-bold text-ink-muted">Carregando fila de pedidos...</span>
              </div>
            </div>
          ) : state.queue.length === 0 ? (
            <div className="w-full h-full flex items-center justify-center px-6">
              <div className="surface-solid rounded-4xl px-10 py-9 border border-solid-border-strong shadow-xl flex flex-col items-center gap-4 text-center max-w-md w-full">
                <div className="w-20 h-20 rounded-3xl bg-success-soft border border-success/30 text-success flex items-center justify-center">
                  <CheckCircle2 size={40} />
                </div>
                <div>
                  <h2 className="text-2xl font-black text-ink">Fila zerada</h2>
                  <p className="text-sm text-ink-muted mt-1">
                    Novos pedidos de {isPrep ? 'preparo' : 'itens prontos'} aparecerão aqui automaticamente.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {state.queue.map((item, idx) => (
                <BarQueueCard
                  key={item.id}
                  item={item}
                  position={idx + 1}
                  station={station}
                  nowMs={state.nowMs}
                  onDeliver={actions.deliverItem}
                  onInspectRecipe={(selected) => setSelectedRecipeItem(selected)}
                />
              ))}
            </div>
          )}
        </main>
      </div>

      <CopyrightFooter
        tone="over-media"
        className="absolute bottom-1.5 inset-x-0 z-10 px-4 md:px-6"
      />

      {isPrep && selectedRecipeItem && (
        <BarRecipeModal
          item={selectedRecipeItem}
          onClose={() => setSelectedRecipeItem(null)}
          onDeliver={actions.deliverItem}
          isDelivering={mutations.deliverMutation.isPending}
        />
      )}
    </div>
  );
}
