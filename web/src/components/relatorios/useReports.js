import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  PieChart, Wallet, Receipt, Percent, Package, ClipboardCheck,
  Trash2, FileDown, AlertTriangle, TrendingDown, Users, CalendarClock, DoorOpen, RotateCcw, AlertCircle
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { reportQueryKey } from '../../services/operationalRealtime';
import { api } from '../../services/api';

export const REPORTS_DATA = [
  {
    category: 'Financeiro & Faturamento',
    items: [
      { id: 'fin_dre', title: 'Faturamento Consolidado', desc: 'Resumo de entradas (Pix, Cartões, Dinheiro) vs Saídas.', icon: PieChart },
      { id: 'fin_auditoria', title: 'Fechamentos e Diferenças de Caixa', desc: 'Auditoria de caixas abertos, valor esperado e quebras reais.', icon: Wallet },
      { id: 'fin_sangrias', title: 'Sangrias e Despesas Avulsas', desc: 'Registro de todas as retiradas de caixa e pagamentos informais.', icon: Receipt },
      { id: 'fin_cupons', title: 'Impacto de Vouchers e Descontos', desc: 'Valor total investido em promoções, cortesias e descontos.', icon: Percent },
    ]
  },
  {
    category: 'Estoque & Compras',
    items: [
      { id: 'est_position', title: 'Posição Atual de Estoque (Valuation)', desc: 'Fotografia financeira e física do almoxarifado neste exato momento.', icon: Package, noDate: true },
      { id: 'est_count', title: 'Folha de Contagem Cega (Impressão)', desc: 'Gera um PDF estruturado por setor para contagem física manual.', icon: ClipboardCheck, noDate: true },
      { id: 'est_losses', title: 'Movimentação e Perdas de Estoque', desc: 'Auditoria de baixas manuais (quebras, vencimentos e estornos).', icon: Trash2 },
      { id: 'est_invoices', title: 'Conciliação de Entradas (NFs e Pedidos)', desc: 'Tudo o que foi injetado no estoque vs notas fiscais recebidas.', icon: FileDown },
      { id: 'est_rotation', title: 'Giro de Estoque e Alertas de Ruptura', desc: 'Itens com maior saída e produtos abaixo do estoque mínimo.', icon: AlertTriangle },
    ]
  },
  {
    category: 'Vendas & Cardápio',
    items: [
      { id: 'ven_abc', title: 'Curva ABC de Produtos', desc: 'Ranking de itens mais e menos vendidos vs margem de lucro.', icon: TrendingDown },
      { id: 'ven_cancel', title: 'Cancelamentos e Estornos', desc: 'Lista de produtos cancelados após lançamento e quem autorizou.', icon: AlertCircle },
    ]
  },
  {
    category: 'Portaria & Fluxo de Clientes',
    items: [
      { id: 'port_flow', title: 'Fluxo de Portaria e Horários de Pico', desc: 'Volume de check-ins, retornos e checkouts por faixa horária.', icon: DoorOpen },
      { id: 'port_return', title: 'Taxa de Retornos (Reabertura)', desc: 'Quantidade de clientes que usaram o Retorno e tempo médio fora.', icon: RotateCcw },
    ]
  },
  {
    category: 'Equipe & RH',
    items: [
      { id: 'rh_freela', title: 'Relatório de Pagamento (Freelancers)', desc: 'Soma total a ser paga aos freelancers pelos dias trabalhados.', icon: Users },
      { id: 'rh_escala', title: 'Escala e Assiduidade', desc: 'Turnos operados e registros de atividade da equipe fixa.', icon: CalendarClock },
    ]
  }
];

export const PERIOD_OPTIONS = [
  { value: 'today', label: 'Hoje' },
  { value: '7d', label: 'Últimos 7 dias' },
  { value: '30d', label: 'Últimos 30 dias' },
  { value: 'custom', label: 'Período Personalizado' }
];

export function useReports() {
  const { user } = useAuth();
  const [selectedReport, setSelectedReport] = useState(null);
  const [period, setPeriod] = useState('7d');
  const [customDates, setCustomDates] = useState({ start: '', end: '' });
  const [request, setRequest] = useState(null);
  const [sequence, setSequence] = useState(0);
  const [dismissedErrorAt, setDismissedErrorAt] = useState(0);
  const active = Boolean(user?.unitId && selectedReport && request?.reportId === selectedReport.id);

  const report = useQuery({
    queryKey: reportQueryKey(user?.unitId, request?.reportId, user?.id, request, sequence),
    enabled: active,
    queryFn: async ({ signal }) => {
      const response = await api.post('/reports/generate', request, { signal });
      return response.data;
    },
    retry: false
  });

  const handleGenerate = () => {
    if (!selectedReport || report.isFetching) return;
    setDismissedErrorAt(0);
    setRequest({
      reportId: selectedReport.id,
      period: selectedReport.noDate ? 'all_time' : period,
      start: selectedReport.noDate ? null : customDates.start || null,
      end: selectedReport.noDate ? null : customDates.end || null
    });
    setSequence((prev) => prev + 1);
  };

  return {
    state: {
      selectedReport,
      period,
      customDates,
      reportData: active ? report.data ?? null : null,
      error: active && report.isError && report.errorUpdatedAt > dismissedErrorAt
        ? report.error?.response?.data?.error || 'Erro ao extrair dados do relatório.'
        : '',
      isGenerating: active && report.isFetching && !report.data,
      isRefreshing: active && report.isRefetching
    },
    actions: {
      setSelectedReport,
      setPeriod,
      setCustomDates,
      setReportData: () => setRequest(null),
      setError: () => setDismissedErrorAt(report.errorUpdatedAt),
      handleGenerate
    }
  };
}
