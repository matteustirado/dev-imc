import {useState} from 'react';
import {BookOpen,ChevronRight,Loader2} from 'lucide-react';
import {TUTORIALS} from './catalog';
import {CARD_TUTORIALS} from './cardCatalog';

export function TutorialSettings({tutorials,onReplay}){
  const [error,setError]=useState('');
  async function open(key,role){
    setError('');
    if(!await onReplay(key,role))setError('Não foi possível abrir o tutorial. Tente novamente.');
  }
  function row(key,label){
    const record=tutorials.records.find(r=>r.moduleKey===key);
    return <button key={key} type="button" className="tutorial-settings-row" disabled={tutorials.replayLoading} onClick={()=>open(key)}>
      <BookOpen size={19} aria-hidden="true"/><span><strong>{label}</strong><small>{record?.disposition==='COMPLETED'?'Concluído':record?.disposition==='SKIPPED'?'Pulado':record?'Já apresentado':'Ainda não visto'}</small></span>{tutorials.replayLoading?<Loader2 size={17} className="animate-spin"/>:<ChevronRight size={17}/>}
    </button>;
  }
  const groups=new Map();
  for(const key of tutorials.availableCards||[]){
    const item=CARD_TUTORIALS[key];if(!item)continue;
    const list=groups.get(item.mode)||[];list.push(key);groups.set(item.mode,list);
  }
  return <div className="workspace-settings-stack"><section className="workspace-settings-card">
    <h2 className="workspace-settings-caption"><BookOpen size={17}/> Tutoriais</h2>
    <p className="text-sm text-work-muted">Reveja os roteiros do seu perfil. A revisão de cards não altera o progresso de primeiro acesso.</p>
    {tutorials.loading?<p role="status" className="text-sm">Carregando tutoriais.</p>:tutorials.error?<div role="alert" className="text-sm">Não foi possível consultar os tutoriais. <button type="button" className="voucher-secondary" onClick={tutorials.retry}>Tentar novamente</button></div>:<>
      <details open className="tutorial-settings-group"><summary>Modos do sistema</summary><div className="tutorial-settings-list">{tutorials.available.map(key=>row(key,TUTORIALS[key].label))}</div></details>
      {tutorials.isDev&&tutorials.available.includes('admin')&&<details className="tutorial-settings-group"><summary>Prévia DEV por cargo (sem alterar progresso)</summary><div className="tutorial-settings-list">
        <button type="button" className="tutorial-settings-row" onClick={()=>open('admin','SUPERVISOR')}><BookOpen size={19}/><span>Administração · Supervisão</span><ChevronRight size={17}/></button>
        <button type="button" className="tutorial-settings-row" onClick={()=>open('admin','ADMIN')}><BookOpen size={19}/><span>Administração · Gerência</span><ChevronRight size={17}/></button>
      </div></details>}
      {[...groups.entries()].map(([group,keys])=><details className="tutorial-settings-group" key={group}><summary>{group==='common'?'Ferramentas comuns':TUTORIALS[group]?.label||group} · Cards ({keys.length})</summary><div className="tutorial-settings-list">{keys.map(key=>row(key,CARD_TUTORIALS[key].label))}</div></details>)}
    </>}
    {error&&<p role="alert" className="text-sm text-danger">{error}</p>}
  </section></div>;
}
