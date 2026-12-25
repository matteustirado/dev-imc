import { useState } from 'react';
import { BookOpen, ChevronRight, Loader2 } from 'lucide-react';
import { TUTORIALS } from './catalog';

export function TutorialSettings({ tutorials, onReplay }) {
  const [error, setError] = useState('');
  const open = async key => {
    setError('');
    if (!await onReplay(key)) setError('Não foi possível abrir o tutorial. Tente novamente.');
  };
  return <div className="workspace-settings-stack"><section className="workspace-settings-card">
    <h2 className="workspace-settings-caption"><BookOpen size={17}/> Tutoriais</h2>
    <p className="text-sm text-work-muted">Reveja os tutoriais dos modos disponíveis no seu perfil. A revisão não reinicia os tutoriais de primeiro acesso.</p>
    {tutorials.loading ? <p role="status" className="text-sm">Carregando tutoriais…</p> : tutorials.error ? <div role="alert" className="text-sm">Não foi possível consultar os tutoriais. <button type="button" className="voucher-secondary" onClick={tutorials.retry}>Tentar novamente</button></div> :
      <div className="tutorial-settings-list">{tutorials.available.map(key => {
        const record = tutorials.records.find(item => item.moduleKey === key);
        return <button key={key} type="button" className="tutorial-settings-row" disabled={tutorials.replayLoading} onClick={() => open(key)}>
          <BookOpen size={19} aria-hidden="true"/><span><strong>{TUTORIALS[key].label}</strong><small>{record?.disposition === 'COMPLETED' ? 'Concluído' : record?.disposition === 'SKIPPED' ? 'Pulado' : record ? 'Já apresentado' : 'Ainda não visto'}</small></span>
          {tutorials.replayLoading ? <Loader2 size={17} className="animate-spin"/> : <ChevronRight size={17}/>}
        </button>;
      })}</div>}
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
  </section></div>;
}
