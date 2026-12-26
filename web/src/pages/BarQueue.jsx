import { useState } from 'react';
import {
  RefreshCw,
  Loader2,
  CheckCircle2,
  LogOut,
  MessageCircle,
  BriefcaseBusiness,
  Settings,
  Sun,
  Moon,
  Bug
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useBarQueue } from '../components/bar/useBarQueue';
import { useBarPresence } from '../components/bar/useBarPresence';
import { BarQueueCard } from '../components/bar/BarQueueCard';
import { BarRecipeModal } from '../components/bar/BarRecipeModal';
import { UserShiftMenu } from '../components/caixa/UserShiftMenu';
import { CopyrightFooter } from '../components/common/CopyrightFooter';

const SHELL_CONTROL = 'terminal-control w-11 h-11 rounded-full text-ink grid place-items-center shrink-0 cursor-pointer';

export function BarQueue({
  station = 'SOFT',
  unitId,
  socket,
  theme = 'night',
  onToggleTheme,
  onExitDisplay,
  onOpenChat,
  onOpenMyRh,
  onOpenSettings,
  onOpenBugReport,
  unreadChatCount = 0
}) {
  const { logout } = useAuth();
  const { state, actions, mutations } = useBarQueue({ station, unitId, socket });
  const presence = useBarPresence(unitId, socket);
  const [selectedRecipeItem, setSelectedRecipeItem] = useState(null);

  const isPrep = station === 'PREP';
  const liveClientsCount = Number.isFinite(presence.data?.count) ? presence.data.count : null;

  return (
    <div className="terminal-root w-full h-dvh overflow-hidden relative flex flex-col bg-transparent text-ink">
      <div className="relative z-10 flex-1 flex flex-col max-w-[1600px] w-full mx-auto px-3 pt-3 pb-2 sm:px-5 sm:pt-5 md:px-7 md:pt-6 gap-4 md:gap-5 min-h-0">
        <header data-tutorial-zone="bar-controls" className="relative z-20 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-1.5 sm:gap-3 shrink-0">
          <div className="flex items-center gap-1.5 sm:gap-2">
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className={SHELL_CONTROL}
                title="Configurações Pessoais"
                aria-label="Configurações Pessoais"
              >
                <Settings size={18} />
              </button>
            )}

            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                className={SHELL_CONTROL}
                title={theme === 'night' ? 'Alternar para tema Dia' : 'Alternar para tema Noite'}
                aria-label="Alternar tema Dia e Noite"
              >
                {theme === 'night' ? <Moon size={18} /> : <Sun size={18} />}
              </button>
            )}
          </div>

          <div className="flex justify-center min-w-0">
            <UserShiftMenu terminal />
          </div>

          <div className="flex items-center justify-end gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => {
                actions.refetch();
                presence.refetch();
              }}
              className={SHELL_CONTROL}
              title="Atualizar fila"
              aria-label="Atualizar fila"
            >
              <RefreshCw size={18} className={state.isFetching || presence.isFetching ? 'animate-spin text-accent' : ''} />
            </button>

            {(onExitDisplay || logout) && (
              <button
                type="button"
                onClick={onExitDisplay || logout}
                className={`${SHELL_CONTROL} hover:text-danger`}
                title={onExitDisplay ? 'Voltar ao painel' : 'Encerrar sessão'}
                aria-label={onExitDisplay ? 'Voltar ao painel' : 'Encerrar sessão'}
              >
                <LogOut size={18} />
              </button>
            )}
          </div>
        </header>

        {state.deliverError && (
          <div role="alert" className="px-4 py-3 rounded-xl bg-danger-soft border border-danger/40 text-danger text-sm font-semibold shrink-0">
            {state.deliverError}
          </div>
        )}

        <main data-tutorial-card={!state.isLoading && state.queue.length ? (isPrep ? "bar-prep-order" : "bar-soft-order") : undefined} data-tutorial-zone="bar-queue" className="terminal-scroll flex-1 min-h-0 overflow-y-auto no-scrollbar pb-3">
          {state.isLoading ? (
            <div className="w-full h-full flex items-center justify-center px-3" role="status">
              <div className="terminal-surface rounded-3xl px-7 py-6 flex flex-col items-center gap-3 text-accent">
                <Loader2 size={32} className="animate-spin" />
                <span className="text-sm font-semibold text-ink-muted">Carregando fila de pedidos...</span>
              </div>
            </div>
          ) : state.queue.length === 0 ? (
            <div className="w-full h-full flex items-center justify-center px-3">
              <div data-tutorial-zone="bar-queue" className="terminal-surface rounded-[1.8rem] px-6 py-8 sm:px-9 sm:py-9 flex flex-col items-center gap-4 text-center max-w-sm w-full">
                <div className="w-16 h-16 rounded-2xl bg-success-soft text-success flex items-center justify-center">
                  <CheckCircle2 size={32} />
                </div>
                <div>
                  <h2 className="text-2xl font-bold text-ink">Fila zerada</h2>
                  <p className="text-sm text-ink-muted mt-1">Novos pedidos aparecerão aqui.</p>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3 md:gap-4">
              {state.queue.map((item, idx) => (
                <BarQueueCard
                  key={item.id}
                  item={item}
                  position={idx + 1}
                  station={station}
                  nowMs={state.nowMs}
                  onDeliver={actions.deliverItem}
                  onInspectRecipe={setSelectedRecipeItem}
                />
              ))}
            </div>
          )}
        </main>

        <footer data-tutorial-zone="bar-footer" className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 shrink-0">
          <div className="justify-self-start flex items-center gap-2">
            {onOpenChat && (
              <button
                type="button"
                onClick={onOpenChat}
                className={`${SHELL_CONTROL} relative`}
                title="Chat Interno"
                aria-label={unreadChatCount > 0 ? `Chat Interno, ${unreadChatCount} mensagens não lidas` : 'Chat Interno'}
              >
                <MessageCircle size={18} />
                {unreadChatCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-accent text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadChatCount > 99 ? '99+' : unreadChatCount}
                  </span>
                )}
              </button>
            )}
            {onOpenMyRh && <button type="button" className={SHELL_CONTROL} onClick={onOpenMyRh} title="Meu RH" aria-label="Meu RH"><BriefcaseBusiness size={18} aria-hidden="true"/></button>}
          </div>

          <div
            className="terminal-card h-11 px-4 sm:px-6 rounded-full flex items-center justify-center gap-2 text-sm font-bold tabular-nums select-none"
            role="status"
            title="Clientes presentes"
            aria-label={liveClientsCount === null ? 'Clientes presentes: carregando' : `Clientes presentes: ${liveClientsCount}`}
          >
            <span className="w-2.5 h-2.5 rounded-full bg-success shrink-0" aria-hidden="true" />
            <span>{liveClientsCount ?? '—'}</span>
          </div>

          <div className="justify-self-end">
            {onOpenBugReport && (
              <button
                type="button"
                onClick={onOpenBugReport}
                className={`${SHELL_CONTROL} text-warning!`}
                title="Reportar problema"
                aria-label="Reportar problema"
              >
                <Bug size={18} />
              </button>
            )}
          </div>
        </footer>
        <CopyrightFooter tone="over-media" className="shrink-0 leading-tight!" />
      </div>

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
