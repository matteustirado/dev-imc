import { useState, useEffect } from 'react';
import {
  UserPlus,
  ShoppingCart,
  RotateCcw,
  Wallet,
  Grid,
  Coffee,
  Ticket,
  Inbox,
  Package,
  Users,
  UserCheck,
  PieChart,
  Settings,
  Terminal
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { resolveEffectiveRole } from '../../utils/rbac';

const OPERATION_ITEMS = [
  { id: 'checkin', label: 'Check-in', icon: UserPlus },
  { id: 'checkout', label: 'Checkout', icon: ShoppingCart },
  { id: 'retorno', label: 'Retorno', icon: RotateCcw },
  { id: 'fechamento', label: 'Fechar Caixa', icon: Wallet }
];

export function QuickNavBar({ activeGroup, activeModule, onSwitch, currentView }) {
  const { user } = useAuth();
  const effectiveRole = resolveEffectiveRole(user);
  const canAccessClients = ['SUPERVISOR', 'ADMIN', 'DEVELOPER'].includes(effectiveRole);
  const canAccessReports = effectiveRole === 'ADMIN' || effectiveRole === 'DEVELOPER';
  const canAccessSystems = effectiveRole === 'ADMIN' || effectiveRole === 'DEVELOPER';
  const canAccessSupportDev = user?.role === 'DEVELOPER' && currentView === 'dev';

  const [visibleGroup, setVisibleGroup] = useState(activeGroup);
  const [isExiting, setIsExiting] = useState(false);

  useEffect(() => {
    if (activeGroup) {
      setVisibleGroup(activeGroup);
      setIsExiting(false);
    } else if (visibleGroup && !isExiting) {
      setIsExiting(true);
      const timer = setTimeout(() => setVisibleGroup(null), 200);
      return () => clearTimeout(timer);
    }
  }, [activeGroup, visibleGroup, isExiting]);

  useEffect(() => {
    const handleModalClosing = () => setIsExiting(true);

    window.addEventListener('modalClosingStart', handleModalClosing);

    return () => {
      window.removeEventListener('modalClosingStart', handleModalClosing);
    };
  }, []);

  if (!visibleGroup) return null;

  const TOOLS_ITEMS = [
    { id: 'armarios', label: 'Armários', icon: Grid },
    { id: 'cardapio', label: 'Cardápio PDV', icon: Coffee },
    { id: 'cupons', label: 'Vouchers & Regras', icon: Ticket },
    { id: 'ap', label: 'Achados e Perdidos', icon: Inbox },
    { id: 'estoque', label: 'Estoque & Compras', icon: Package },
    { id: 'team', label: 'Equipe & Recrutamento', icon: Users },
    ...(canAccessClients ? [{ id: 'clientes', label: 'Clientes do Portal', icon: UserCheck }] : []),
    ...(canAccessReports ? [{ id: 'relatorios', label: 'Relatórios Financeiros', icon: PieChart }] : []),
    ...(canAccessSystems ? [{ id: 'sistemas', label: 'Sistemas & Config', icon: Settings }] : []),
    ...(canAccessSupportDev ? [{ id: 'suporte_dev', label: 'Console DEV', icon: Terminal }] : [])
  ];

  const items = visibleGroup === 'operation' ? OPERATION_ITEMS : TOOLS_ITEMS;

  return (
    <nav
      aria-label="Navegação rápida"
      className={`hidden min-[1360px]:flex fixed left-4 2xl:left-6 top-1/2 -translate-y-1/2 z-100 flex-col gap-2 transition-all duration-200 ease-out ${isExiting ? 'opacity-0 -translate-x-4 pointer-events-none' : 'opacity-100 translate-x-0'}`}
    >
      <div className="surface-glass-card p-2 rounded-3xl flex flex-col gap-2 border border-solid-border-strong shadow-2xl">
        {items.map((item) => {
          const isActive = activeModule === item.id;
          const Icon = item.icon;

          return (
            <button
              key={item.id}
              type="button"
              aria-label={item.label}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSwitch(item.id)}
              className={`w-12 h-12 rounded-xl flex items-center justify-center transition-all cursor-pointer relative group ${
                isActive
                  ? 'bg-accent text-white shadow-[0_0_15px_rgba(0,122,255,0.4)] ring-2 ring-accent ring-offset-2 ring-offset-[#050a07] scale-105'
                  : 'bg-transparent text-ink-muted hover:bg-solid-panel hover:text-ink'
              }`}
            >
              <Icon size={20} strokeWidth={isActive ? 2.5 : 2} />

              <span
                aria-hidden="true"
                className="absolute left-full ml-4 px-3 py-2 rounded-xl surface-glass-card border border-solid-border-strong text-ink text-xs font-bold whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity shadow-2xl z-100"
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}