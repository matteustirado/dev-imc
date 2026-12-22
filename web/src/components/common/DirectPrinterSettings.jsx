import { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { getPrintBrowserId, isDirectPrintEnabled } from './directPrint';

const safeInstaller = String(import.meta.env.VITE_VORTICE_PRINT_INSTALLER_URL || '');
const installer = /^\/downloads\/vortice-print-[a-z0-9.-]+\.exe$/i.test(safeInstaller) ? safeInstaller : '';

export function DirectPrinterSettings({ user, paperWidth, compact }) {
  const manager = ['ADMIN','DEVELOPER'].includes(user?.role) && user?.effectiveRole !== 'SYSTEM';
  const [enabled, setEnabled] = useState(false);
  const [label,setLabel]=useState('');
  const [code,setCode]=useState('');
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const queryClient=useQueryClient();
  useEffect(() => { isDirectPrintEnabled().then(setEnabled).catch(() => {}); }, []);
  const {data} = useQuery({
    queryKey:['direct-print-stations',user?.unitId],
    enabled:enabled && manager,
    refetchInterval:5000,
    queryFn:async () => (await api.get('/printer/direct/stations')).data
  });
  if (!enabled || !manager) return null;
  const run = async (task) => {
    setBusy(true);
    setMessage('');
    try { await task(); await queryClient.invalidateQueries({queryKey:['direct-print-stations',user?.unitId]}); }
    catch (error) { setMessage(error.response?.data?.error || error.message || 'Não foi possível concluir.'); }
    finally { setBusy(false); }
  };
  const link = () => run(async () => {
    const browserId=getPrintBrowserId(true);
    if (!browserId) throw new Error('Abra o painel no navegador normal deste caixa para vinculá-lo.');
    const {data:pairing}=await api.post('/printer/direct/stations',{browserId,label:label.trim(),paperWidth});
    setCode(pairing.pairingCode);
    setMessage('Cole o código no conector deste PC. Ele vence em 10 minutos e só funciona uma vez.');
  });
  const content = (
    <div className="workspace-printer-direct">
      <div className="workspace-printer-row">
        {!compact && <h2 className="workspace-printer-caption">Impressão direta</h2>}
        {installer && <a className="btn-secondary px-3 py-2 text-xs" href={installer} download>Instalar impressão direta</a>}
      </div>
      <label className="grid gap-1.5 text-xs text-ink-muted">
        Nome deste caixa
        <input className="pos-input" value={label} maxLength={70} onChange={(e)=>setLabel(e.target.value)} />
      </label>
      <button className="btn-secondary justify-self-start px-3 py-2 text-xs" disabled={busy || label.trim().length<2} type="button" onClick={link}>Vincular este PC</button>
      {code && <div className="flex flex-wrap items-center gap-2"><input className="flex-1 min-w-0 p-2 text-xs bg-current/5" readOnly value={code} aria-label="Código de vinculação" /><button className="btn-secondary p-2 text-xs" type="button" onClick={()=>navigator.clipboard.writeText(code).then(()=>setMessage('Código copiado.')).catch(()=>setMessage('Selecione e copie o código.'))}>Copiar</button></div>}
      {data?.stations?.map((station)=>(
        <div key={station.id} className="grid gap-1 border-t border-current/10 pt-2 sm:flex sm:items-center sm:justify-between">
          <span className="text-xs">{station.label} · {station.online ? 'Conectada' : 'Offline'}{station.id===data.mainStationId ? ' · Principal' : ''}</span>
          <div className="flex gap-2">
            {station.id!==data.mainStationId && <button className="btn-secondary p-2 text-xs" type="button" disabled={busy} onClick={()=>run(()=>api.put('/printer/direct/main',{stationId:station.id}))}>Tornar principal</button>}
            <button className="btn-secondary p-2 text-xs" type="button" disabled={busy} onClick={()=>{if(window.confirm('Desvincular a impressora ' + station.label + '?'))run(()=>api.delete('/printer/direct/stations/'+station.id));}}>Desvincular</button>
          </div>
        </div>
      ))}
      {message && <p className="text-xs text-ink-muted" role="status">{message}</p>}
    </div>
  );
  return compact ? (
    <details className="workspace-printer-card workspace-printer-details">
      <summary>Impressão direta <ChevronDown size={16} aria-hidden="true" /></summary>
      {content}
    </details>
  ) : <section className="workspace-printer-card">{content}</section>;
}
