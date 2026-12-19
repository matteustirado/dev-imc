import { useState, useEffect } from 'react';
import {
  LayoutDashboard,
  Scale,
  PackageCheck,
  Boxes,
  FlaskConical,
  TrendingUp
} from 'lucide-react';

const PROCUREMENT_NAV_ITEMS = [
  { id: 'central', label: 'Central de Compras', icon: LayoutDashboard },
  { id: 'quotes', label: 'Cotações & Fornecedores', icon: Scale },
  { id: 'orders', label: 'Pedidos & Recebimentos', icon: PackageCheck },
  { id: 'stock', label: 'Estoque & Validade', icon: Boxes },
  { id: 'recipes', label: 'Fichas & Produção', icon: FlaskConical },
  { id: 'cmv', label: 'CMV & Preços', icon: TrendingUp }
];

export function ProcurementQuickNav({ activeSection, onSwitch, expiredLotsCount = 0 }) {
  const [isVisible, setIsVisible] = useState(Boolean(activeSection));
  const [isExiting, setIsExiting] = useState(false);

  useEffect(() => {
    if (activeSection) {
      setIsVisible(true);
      setIsExiting(false);
    } else if (isVisible && !isExiting) {
      setIsExiting(true);
      const timer = setTimeout(() => setIsVisible(false), 200);
      return () => clearTimeout(timer);
    }
  }, [activeSection, isVisible, isExiting]);

  useEffect(() => {
    const handleModalClosing = () => setIsExiting(true);
    window.addEventListener('modalClosingStart', handleModalClosing);
    return () => window.removeEventListener('modalClosingStart', handleModalClosing);
  }, []);

  if (!isVisible) return null;

  return (
    <nav
      aria-label="Navegação rápida de Compras e Estoque"
      className={`hidden min-[1360px]:flex fixed left-4 2xl:left-6 top-1/2 -translate-y-1/2 z-100 flex-col gap-2 transition-all duration-200 ease-out ${
        isExiting
          ? 'opacity-0 -translate-x-4 pointer-events-none'
          : 'opacity-100 translate-x-0'
      }`}
    >
      <div className="surface-glass-card p-2 rounded-3xl flex flex-col gap-2 border border-solid-border-strong shadow-2xl">
        {PROCUREMENT_NAV_ITEMS.map((item) => {
          const isActive = activeSection === item.id;
          const Icon = item.icon;
          const showValidityDot = item.id === 'stock' && expiredLotsCount > 0;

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

              {showValidityDot && (
                <span
                  aria-hidden="true"
                  className="absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-danger ring-2 ring-[#050a07] animate-pulse"
                />
              )}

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
