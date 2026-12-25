import {combineJourneyPages} from './journeyPages';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../contexts/AuthContext';
import { reportQueryKey } from '../../services/operationalRealtime';
import { api } from '../../services/api';

export { REPORTS_DATA } from './reportCatalog';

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
      const first=response.data;
      if(request.reportId!=='rh_journey'||!first.pagination)return first;
      const pages=[first];let next=first.pagination.nextPage;
      while(next){
        if(signal.aborted)throw new Error('Consulta cancelada.');
        if(next>100)throw new Error('Consulta excede a quantidade permitida.');
        const {data}=await api.post('/reports/generate',{...request,journeyPage:next,journeySnapshot:first.pagination.snapshot},{signal});
        if(!data.pagination||data.pagination.snapshot!==first.pagination.snapshot||data.status==='unavailable')throw new Error('A consulta oficial ficou incompleta. Gere novamente.');
        pages.push(data);next=data.pagination.nextPage;
      }
      return combineJourneyPages(pages);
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
        ? report.error?.response?.data?.error || report.error?.message || 'Erro ao extrair dados do relatório.'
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
