import {
  PackageCheck,
  Boxes,
  Scale,
  FlaskConical,
  TrendingUp,
  FileBarChart2
} from 'lucide-react';
import { QuickNavBar } from '../dashboard/QuickNavBar';

const PROCUREMENT_NAV_ITEMS = [
  { id: 'orders', label: 'Pedidos & Recebimentos', icon: PackageCheck },
  { id: 'stock', label: 'Estoque & Validade', icon: Boxes },
  { id: 'quotes', label: 'Cotações & Fornecedores', icon: Scale },
  { id: 'recipes', label: 'Fichas & Produção', icon: FlaskConical },
  { id: 'cmv', label: 'CMV & Preços', icon: TrendingUp },
  { id: 'reports', label: 'Relatórios', icon: FileBarChart2 }
];

export function ProcurementQuickNav({ activeSection, onSwitch, expiredLotsCount = 0 }) {
  const modules = PROCUREMENT_NAV_ITEMS.map((item) => item.id === 'stock' && expiredLotsCount > 0 ? { ...item, badge: expiredLotsCount, badgeTone: 'danger', badgeDescription: 'lotes vencidos' } : item);
  return <QuickNavBar activeGroup={activeSection ? 'procurement' : null} activeModule={activeSection} modules={modules} onSwitch={onSwitch} showPresence={false} />;
}
