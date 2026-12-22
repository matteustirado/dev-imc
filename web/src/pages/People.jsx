import { useState } from 'react';
import { UsersRound, UserRound, ArrowUpRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { resolveEffectiveRole } from '../utils/rbac';
import { StageReveal } from '../components/common/StageReveal';
import { TeamModal } from '../components/team/TeamModal';
import { ClientsModal } from '../components/clientes/ClientsModal';

const sections = [
  { id: 'team', title: 'Equipes', icon: UsersRound, subtitle: 'Colaboradores e sistemas', tone: 'entrada' },
  { id: 'clients', title: 'Clientes', icon: UserRound, subtitle: 'Cadastro e acesso', tone: 'return' }
];

export function People({ unitId }) {
  const { user } = useAuth();
  const [active, setActive] = useState(null);
  if (!['ADMIN', 'DEVELOPER'].includes(resolveEffectiveRole(user))) return null;
  const open = (id,event) => setActive({id,rect:event.currentTarget.getBoundingClientRect()});
  const close = () => setActive(null);
  return <>
    <StageReveal className="workspace-dashboard pointer-events-auto no-scrollbar">
      <div className="grid grid-cols-2 gap-3 md:gap-6 w-full max-w-3xl mx-auto">
        {sections.map(({id,title,icon:Icon,subtitle,tone})=><article key={id} className="workspace-operation-card surface-glass-card">
          <button type="button" className="workspace-operation-main" onClick={e=>open(id,e)}>
            <span className="workspace-card-line"><span className="workspace-icon" data-tone={tone}><Icon size={21}/></span><ArrowUpRight className="workspace-card-arrow" size={15}/></span>
            <strong>{title}</strong><span className="workspace-card-stat"><span>{subtitle}</span></span>
          </button>
        </article>)}
      </div>
    </StageReveal>
    {active?.id==='team'&&<TeamModal originRect={active.rect} onClose={close}/>}
    {active?.id==='clients'&&<ClientsModal unitId={unitId} originRect={active.rect} onClose={close}/>}
  </>;
}
