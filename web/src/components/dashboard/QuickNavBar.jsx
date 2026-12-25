import { Fragment, useContext, useEffect, useId, useRef, useState } from 'react';
import { LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import { WorkspaceNavigation } from './WorkspaceNavigation';
import { UsersRound, UserPlus, ShoppingCart, RotateCcw, Wallet, Grid2X2, Coffee, Ticket, Inbox, PieChart, Settings, Terminal } from 'lucide-react';

const OPERATIONS = [
  { id: 'checkin', label: 'Check-in', icon: UserPlus, related: ['launch_consumption'] },
  { id: 'checkout', label: 'Checkout', icon: ShoppingCart, related: ['client_block'] },
  { id: 'retorno', label: 'Retorno', icon: RotateCcw, related: ['block_returns'] },
  { id: 'fechamento', label: 'Fechar caixa', icon: Wallet }
];

export const WORKSPACE_MODULES = [
  { id: 'armarios', label: 'Armários', desc: 'Mapeamento e chaves', icon: Grid2X2 },
  { id: 'cardapio', label: 'Cardápio', desc: 'Produtos e preços', icon: Coffee },
  { id: 'cupons', label: 'Vouchers', desc: 'Descontos e regras', icon: Ticket },
  { id: 'ap', label: 'Achados e Perdidos', desc: 'Registro e devolução', icon: Inbox },
  { id: 'relatorios', label: 'Relatórios', desc: 'DRE e exportações', icon: PieChart, admin: true },
  { id: 'sistemas', label: 'Sistemas', desc: 'Configurações globais', icon: Settings, admin: true }
];

export const DEVELOPER_MODULE = { id: 'suporte_dev', label: 'Suporte DEV', icon: Terminal };

function QuickNavPresence() {
  const { liveClientsCount, onOpenHistory } = useContext(WorkspaceNavigation) ?? {};
  const [visible, setVisible] = useState(false);
  const timeout = useRef(null);
  const bubbleId = useId();

  useEffect(() => () => window.clearTimeout(timeout.current), []);

  if (liveClientsCount == null || !onOpenHistory) return null;

  const reveal = () => {
    window.clearTimeout(timeout.current);
    setVisible(true);
    timeout.current = window.setTimeout(() => setVisible(false), 5000);
  };

  return (
    <div className="workspace-quicknav-presence">
      <button type="button" className="workspace-presence-trigger" aria-label="Mostrar clientes presentes" title="Clientes presentes"
        aria-expanded={visible} aria-controls={bubbleId} onClick={reveal}>
        <span className="workspace-presence-dot" aria-hidden="true" />
      </button>
      <button type="button" id={bubbleId} className="workspace-presence-bubble surface-glass" data-visible={visible}
        aria-label={`Clientes presentes: ${liveClientsCount}. Ver histórico`} title="Ver histórico de movimentação"
        disabled={!visible} aria-hidden={!visible} onClick={onOpenHistory}>
        <span className="workspace-presence-dot" aria-hidden="true" />
        <UsersRound size={15} aria-hidden="true" />
        <strong className="tabular">{liveClientsCount}</strong>
      </button>
      <span className="sr-only" role="status">{visible ? 'Clientes presentes: ' + liveClientsCount : ''}</span>
    </div>
  );
}

export function QuickNavBar({ activeGroup, activeModule, onSwitch, modules = WORKSPACE_MODULES, showPresence = true }) {
  const layoutId = useId();
  const reduceMotion = useReducedMotion();

  if (!activeGroup) return null;

  const items = activeGroup === 'operation' ? OPERATIONS : modules;

  return (
    <nav className="workspace-quicknav surface-glass-card" aria-label="Navegação rápida de módulos">
      <LayoutGroup id={layoutId}>{items.map(({ id, label, icon: Icon, related, badge, badgeTone, badgeDescription, pending, status }, index) => {
        const isCurrent = activeModule === id;
        const isSection = isCurrent || related?.includes(activeModule);

        return (
          <Fragment key={id}>
            {showPresence && index === Math.floor(items.length / 2) && <QuickNavPresence key={activeGroup} />}
            <button type="button" data-tutorial-zone={"nav-"+id} aria-label={badge > 0 ? `${label}: ${badge} ${badgeDescription || 'novas'}` : label} title={status==='yellow'?label+' - Integração parcial':status==='green'?label+' - Disponível':pending?label+' - Em implantação':label} aria-description={status==='yellow'?'Integração parcial':status==='green'?'Disponível':pending?'Funcionalidade incompleta':undefined}
              aria-current={isCurrent ? 'page' : undefined} data-section={isSection || undefined}
              onClick={() => { if (!isCurrent) onSwitch(id); }}>
              {isSection && (
                <motion.span className="workspace-nav-lens" aria-hidden="true"
                  layoutId={reduceMotion ? undefined : 'active-lens'}
                  transition={{ layout: { type: 'spring', stiffness: 430, damping: 34, mass: .72 } }}>
                  <span />
                </motion.span>
              )}
              <Icon size={19} strokeWidth={isSection ? 2.4 : 1.9} aria-hidden="true" />
              {pending && <span className="workspace-pending-dot" data-tone={status} aria-hidden="true" />}
              {badge > 0 && <span className="workspace-nav-badge" data-tone={badgeTone} aria-hidden="true">{badge > 99 ? '99+' : badge}</span>}
            </button>
          </Fragment>
        );
      })}</LayoutGroup>
    </nav>
  );
}
