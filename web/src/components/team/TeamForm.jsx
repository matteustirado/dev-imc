import { useRef, useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { Camera, IdCard, UserCog, Shield, Fingerprint, ChevronDown, Contact, Wifi, Lock, Info, Monitor, X } from 'lucide-react';
import { useNfcReader } from '../../hooks/useNfcReader';
import { resolveConsumptionProfile, resolveAdministrativeProfile } from '../../utils/rbac';
import {
  DEFAULT_SHIFT,
  DEFAULT_SYSTEM_RELEASE,
  validateCPF,
  isNoSystemAccessPosition,
  getDefaultRoleForPosition
} from './useTeam';

function CustomSelect({ label, value, options, onChange, icon, disabled }) {
  const [isOpen, setIsOpen] = useState(false);

  const ref = useRef(null);
  const listRef = useRef(null);
  const drag = useRef({ isDown: false, startY: 0, scrollTop: 0, dragged: false });

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handlePointerDown = (e) => {
    if (e.button !== 0 || disabled) return;
    drag.current.isDown = true;
    drag.current.dragged = false;
    drag.current.startY = e.pageY - listRef.current.offsetTop;
    drag.current.scrollTop = listRef.current.scrollTop;
    if (listRef.current) listRef.current.style.cursor = 'grabbing';
  };
  const handlePointerLeave = () => {
    drag.current.isDown = false;
    if (listRef.current) listRef.current.style.cursor = 'auto';
  };
  const handlePointerUp = () => {
    drag.current.isDown = false;
    if (listRef.current) listRef.current.style.cursor = 'auto';
  };
  const handlePointerMove = (e) => {
    if (!drag.current.isDown || disabled) return;
    e.preventDefault();
    const y = e.pageY - listRef.current.offsetTop;
    const walk = (y - drag.current.startY) * 1.5;
    if (Math.abs(walk) > 5) drag.current.dragged = true;
    if (listRef.current) listRef.current.scrollTop = drag.current.scrollTop - walk;
  };
  const handleOptionClick = (val, e) => {
    if (drag.current.dragged || disabled) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    onChange(val);
    setIsOpen(false);
  };

  return (
    <div className={`flex flex-col gap-1.5 relative ${disabled ? 'opacity-50' : ''}`} ref={ref}>
      <label className="text-xs font-semibold text-ink-muted flex items-center gap-1.5 pointer-events-none">
        {icon} {label}
      </label>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen(!isOpen)}
        className={`select-trigger w-full h-11 rounded-xl border px-4 text-[13px] font-bold outline-none transition-all flex items-center justify-between ${disabled ? 'bg-solid border-transparent text-ink-muted cursor-not-allowed' : 'bg-solid-card border-solid-border-strong text-ink hover:border-ink/30 cursor-pointer'} ${isOpen && !disabled ? 'border-accent bg-solid-panel' : ''}`}
      >
        <span className="truncate pr-2">
          {options.find((o) => (o.value || o) === value)?.label || value || 'Selecione'}
        </span>
        <ChevronDown size={16} className={`transition-transform duration-200 ${isOpen ? 'rotate-180 text-accent' : 'opacity-50'}`} />
      </button>

      {isOpen && !disabled && (
        <div
          ref={listRef}
          data-scroll-grab="legacy" onPointerDown={handlePointerDown}
          onPointerLeave={handlePointerLeave}
          onPointerUp={handlePointerUp}
          onPointerMove={handlePointerMove}
          className="dropdown-content no-scrollbar z-50"
        >
          {options.map((opt) => {
            const val = opt.value || opt;
            const lbl = opt.label || opt;
            return (
              <button
                key={val}
                type="button"
                onClick={(e) => handleOptionClick(val, e)}
                className={`dropdown-item ${value === val ? 'active' : ''}`}
              >
                {lbl}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function TeamForm({
  formData,
  setFormData,
  error,
  actorRole,
  roleOptions,
  sectorOptions,
  shiftOptions,
  releaseOptions = [],
  sectorPositions, peopleAccess = false, formActive = false
}) {
  const {user}=useAuth();
  const canLink = peopleAccess && formActive && actorRole === 'ADMIN' && formData.role !== 'DEVELOPER';
  const official = useQuery({queryKey:['solides','access-options',user?.id,user?.unitId],enabled:canLink,retry:false,gcTime:0,
    queryFn:async({signal})=>{
      const {data:status}=await api.get('/solides/status',{signal,skipGlobalErrorBanner:true});
      if(!status?.gestao?.linksEnabled)return {enabled:false,items:[]};
      const items=[];
      for(let page=1;page<=100;page++){
        const {data}=await api.get('/solides/gestao/collaborators',{params:{page,pageSize:100},signal,skipGlobalErrorBanner:true});
        if(!data?.linksAvailable||!Array.isArray(data.items))throw new Error('Diretório indisponível');
        items.push(...data.items);
        if(!data.hasMore)return {enabled:true,items};
      }
      throw new Error('Diretório incompleto');
    }});
  const sameName=(a,b)=>String(a||'').normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('pt-BR')===String(b||'').normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('pt-BR');
  const sourceRows=official.data?.items||[];
  const currentLink=formData.id?sourceRows.find(row=>row.link?.userId===formData.id):null;
  const sourceOptions=sourceRows.filter(row=>row.active===true&&!row.link&&(!formData.id||sameName(row.name,formData.name)));
  const selectedSource=sourceRows.find(row=>row.externalId===formData.gestaoExternalId);
  const selectSource=externalId=>{
    const selected=sourceOptions.find(row=>row.externalId===externalId);
    setFormData(prev=>({ ...prev,gestaoExternalId:selected?.externalId||'',gestaoLinkConfirmed:Boolean(selected),
      ...(selected&&!prev.id?{name:selected.name,nickname:selected.name.split(' ')[0],role:'NONE',portalAccessEnabled:false,username:'',password:''}:!selected&&!prev.id&&prev.gestaoExternalId?{name:'',nickname:'',username:'',password:'',role:'NONE',portalAccessEnabled:false}:{})}));
  };
  const fileInputRef = useRef(null);
  const formScrollRef = useRef(null);
  const drag = useRef({ isDown: false, startY: 0, scrollTop: 0 });

  const nfcReader = useNfcReader({
    enabled: true,
    onRead: (hash) => {
      setFormData((prev) => ({ ...prev, nfcHash: hash }));
    }
  });

  const safeCpf = formData.cpf || '';
  const isCpfValid = safeCpf.length < 14 || validateCPF(safeCpf);

  const availablePositions = sectorPositions[formData.sector] || [];
  const isPositionDisabled = availablePositions.length === 0;
  const isDevSector = formData.sector === 'DEV';
  const isSystemTerminal = isDevSector && formData.position === 'Sistema';
  const forcedNoAccess = isNoSystemAccessPosition(formData.sector, formData.position);
  const hasSystemAccess = !forcedNoAccess && formData.role !== 'NONE';
  const limitedProfile = !isSystemTerminal && !hasSystemAccess;
  const canProvisionPortal = ['ADMIN', 'DEVELOPER'].includes(actorRole);
  const consumptionProfile =
    formData.role === 'CONSUMPTION'
      ? resolveConsumptionProfile('CONSUMPTION', formData.position)
      : null;
  const administrativeProfile =
    formData.role === 'MARKETING'
      ? resolveAdministrativeProfile('MARKETING', formData.position)
      : null;

  const isReleaseValue = (val) => releaseOptions.some((opt) => (opt.value || opt) === val);

  const handleSectorChange = (newSector) => {
    const newPositions = sectorPositions[newSector] || [];
    const nextPosition = newPositions.length > 0 ? newPositions[0] : '';
    const nextRole = getDefaultRoleForPosition(newSector, nextPosition, actorRole);
    const shouldBeIntegral = newSector === 'Gerência' || newSector === 'Administrativo' || newSector === 'DEV';
    setFormData((prev) => ({
      ...prev,
      sector: newSector,
      position: nextPosition,
      role: nextRole,
      shift: shouldBeIntegral
        ? 'Integral'
        : prev.shift === 'Integral' || isReleaseValue(prev.shift)
          ? DEFAULT_SHIFT
          : prev.shift
    }));
  };

  const handlePositionChange = (newPosition) => {
    const nextRole = getDefaultRoleForPosition(formData.sector, newPosition, actorRole);
    setFormData((prev) => {
      let nextShift = prev.shift;
      if (formData.sector === 'DEV' && newPosition === 'Sistema') {
        nextShift = isReleaseValue(prev.shift) ? prev.shift : DEFAULT_SYSTEM_RELEASE;
      } else if (formData.sector === 'DEV') {
        nextShift = isReleaseValue(prev.shift) ? 'Integral' : prev.shift || 'Integral';
      } else if (isReleaseValue(prev.shift)) {
        nextShift = DEFAULT_SHIFT;
      }
      return {
        ...prev,
        position: newPosition,
        role: nextRole,
        shift: nextShift
      };
    });
  };

  const handleRoleChange = (newRole) => {
    setFormData((prev) => {
      if (newRole === 'DEVELOPER' && prev.sector !== 'DEV') {
        return {
          ...prev,
          role: newRole,
          sector: 'DEV',
          position: 'Desenvolvedor',
          shift: 'Integral'
        };
      }
      if (newRole === 'CONSUMPTION' && prev.sector !== 'Bar') {
        return {
          ...prev,
          role: newRole,
          sector: 'Bar',
          position: 'Atendente',
          shift: isReleaseValue(prev.shift) ? DEFAULT_SHIFT : prev.shift
        };
      }
      if (newRole === 'MARKETING' && prev.sector !== 'Administrativo') {
        const adminPositions = sectorPositions['Administrativo'] || [];
        return {
          ...prev,
          role: newRole,
          sector: 'Administrativo',
          position: adminPositions[0] || 'Marketing',
          shift: 'Integral'
        };
      }
      return { ...prev, role: newRole };
    });
  };

  const handlePhotoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      setFormData((prev) => ({ ...prev, avatarBase64: event.target.result }));
    };
    reader.readAsDataURL(file);
  };

  const applyMask = (value, maskType) => {
    if (maskType === 'cpf') {
      return value.replace(/\D/g, '')
        .replace(/(\d{3})(\d)/, '$1.$2')
        .replace(/(\d{3})(\d)/, '$1.$2')
        .replace(/(\d{3})(\d{1,2})/, '$1-$2')
        .replace(/(-\d{2})\d+?$/, '$1');
    }
    if (maskType === 'date') {
      return value.replace(/\D/g, '')
        .replace(/(\d{2})(\d)/, '$1/$2')
        .replace(/(\d{2})(\d)/, '$1/$2')
        .replace(/(\/\d{4})\d+?$/, '$1');
    }
    if (maskType === 'phone') {
      return value.replace(/\D/g, '')
        .replace(/(\d{2})(\d)/, '($1) $2')
        .replace(/(\d{4,5})(\d{4})$/, '$1-$2');
    }
    return value;
  };

  const handleToggleNfcBind = () => {
    if (nfcReader.isScanning) {
      nfcReader.stopScanning();
    } else {
      nfcReader.startScanning();
    }
  };

  const handlePointerDown = (e) => {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    if (e.target.closest('input, button, select, textarea, .dropdown-content')) return;
    drag.current.isDown = true;
    drag.current.startY = e.pageY - formScrollRef.current.offsetTop;
    drag.current.scrollTop = formScrollRef.current.scrollTop;
    formScrollRef.current.style.cursor = 'grabbing';
  };

  const handlePointerMove = (e) => {
    if (!drag.current.isDown) return;
    e.preventDefault();
    const y = e.pageY - formScrollRef.current.offsetTop;
    const walk = (y - drag.current.startY) * 1.5;
    const maxScroll = formScrollRef.current.scrollHeight - formScrollRef.current.clientHeight;
    let newScroll = drag.current.scrollTop - walk;
    newScroll = Math.max(0, Math.min(newScroll, maxScroll));
    formScrollRef.current.scrollTop = newScroll;
  };

  return (
    <div className="flex flex-col h-full min-h-0 relative">
      <form
        ref={formScrollRef}
        data-scroll-grab="legacy" onPointerDown={handlePointerDown}
        onPointerLeave={() => { drag.current.isDown = false; formScrollRef.current.style.cursor = 'grab'; }}
        onPointerUp={() => { drag.current.isDown = false; formScrollRef.current.style.cursor = 'grab'; }}
        onPointerMove={handlePointerMove}
        className="flex flex-col gap-6 overflow-y-auto no-scrollbar pr-2 pb-10 cursor-grab active:cursor-grabbing"
      >

        {peopleAccess&&formActive&&!canLink&&formData.gestaoReference&&<div className="surface-solid rounded-3xl p-4 flex flex-col gap-1 mt-2"><strong className="text-sm">Sólides Gestão · Vinculado</strong><span className="text-xs text-ink-muted">{[formData.gestaoReference.name,formData.gestaoReference.position,formData.gestaoReference.sector].filter(Boolean).join(' · ')}</span></div>}
        {canLink&&<div className="surface-solid rounded-3xl p-4 flex flex-col gap-3 shadow-sm mt-2">
          {official.isPending?<span className="text-xs text-ink-muted">Consultando colaboradores da Sólides…</span>:official.isError?<span className="text-xs text-danger">Diretório indisponível. Não é possível confirmar um novo vínculo.</span>:official.data?.enabled&&(
            currentLink?<div className="text-sm"><strong>Sólides Gestão · {currentLink.link.status==='linked'?'Vinculado':'Revalidar vínculo'}</strong><p className="text-xs text-ink-muted mt-1">{currentLink.name}{currentLink.position?' · '+currentLink.position:''}{currentLink.department?' · '+currentLink.department:''}</p></div>:
            <><CustomSelect label="Origem do acesso" value={formData.gestaoExternalId||'AVULSA'} options={[{value:'AVULSA',label:'Conta avulsa (sem Sólides)'},...sourceOptions.map(row=>({value:row.externalId,label:row.name}))]} onChange={selectSource}/>
            {selectedSource&&<p className="text-xs text-ink-muted">Sólides: {[selectedSource.position,selectedSource.department].filter(Boolean).join(' · ')||'Cargo/setor não informados'}. Configure a permissão operacional separadamente. Salvar confirma o vínculo.</p>}</>
          )}
        </div>}
        <div className="surface-solid rounded-3xl p-6 flex flex-col gap-5 shadow-sm mt-2">
          <h3 className="text-sm font-bold text-ink flex items-center gap-2 border-b border-solid-border pb-3 pointer-events-none">
            <IdCard size={16} className="text-accent" /> Dados Pessoais
          </h3>

          <div className="flex flex-col xl:flex-row items-start gap-6">
            <div className="flex flex-col gap-2 shrink-0">
              <label className="text-xs font-semibold text-ink-muted pointer-events-none">Foto (Opcional)</label>
              <div
                onClick={() => fileInputRef.current?.click()}
                className="w-24 h-24 rounded-2xl border-2 border-dashed border-solid-border-strong bg-solid-panel hover:bg-solid-border flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors overflow-hidden relative group"
              >
                {formData.avatarBase64 ? (
                  <>
                    <img src={formData.avatarBase64} alt="Preview" className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                      <Camera size={20} className="text-white" />
                    </div>
                  </>
                ) : (
                  <Camera size={24} className="opacity-40 text-ink" />
                )}
              </div>
              <input type="file" accept="image/*" ref={fileInputRef} onChange={handlePhotoUpload} className="hidden" />
            </div>

            <div className="flex-1 w-full flex flex-col gap-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-ink-muted pointer-events-none">Apelido</label>
                  <input type="text" required value={formData.nickname || ''} onChange={(e) => setFormData({ ...formData, nickname: e.target.value })} placeholder={isSystemTerminal ? 'Ex: Totem 01' : 'Ex: João'} className="pos-input font-semibold" />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-ink-muted pointer-events-none">Nome Completo</label>
                  <input type="text" required readOnly={Boolean(formData.gestaoExternalId&&!formData.id)} value={formData.name || ''} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder={isSystemTerminal ? 'Ex: Totem Autoatendimento Salão' : 'Ex: João da Silva'} className="pos-input font-semibold" />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5 relative">
                  <label className="text-xs font-semibold text-ink-muted pointer-events-none">CPF</label>
                  <input
                    type="text"
                    value={safeCpf}
                    onChange={(e) => setFormData({ ...formData, cpf: applyMask(e.target.value, 'cpf') })}
                    placeholder="000.000.000-00"
                    maxLength={14}
                    className={`pos-input tabular-nums font-semibold ${isCpfValid ? '' : 'border-danger/80 focus:border-danger bg-danger-soft text-danger'}`}
                  />
                  {!isCpfValid && safeCpf.length === 14 && <span className="absolute -bottom-5 left-1 text-[10px] font-bold text-danger">CPF Inválido</span>}
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-ink-muted pointer-events-none">Data de Nascimento / Admissão</label>
                  <input type="text" value={formData.birthDate || ''} onChange={(e) => setFormData({ ...formData, birthDate: applyMask(e.target.value, 'date') })} placeholder="DD/MM/AAAA" maxLength={10} className="pos-input tabular-nums font-semibold" />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="surface-solid rounded-3xl p-6 flex flex-col gap-5 shadow-sm">
          <h3 className="text-sm font-bold text-ink flex items-center gap-2 border-b border-solid-border pb-3 pointer-events-none">
            <Contact size={16} className="text-accent" /> Informações de Contato
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-ink-muted pointer-events-none">WhatsApp</label>
              <input type="text" value={formData.whatsapp || ''} onChange={(e) => setFormData({ ...formData, whatsapp: applyMask(e.target.value, 'phone') })} placeholder="(00) 00000-0000" maxLength={15} className="pos-input tabular-nums font-semibold" />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-ink-muted pointer-events-none">E-mail</label>
              <input type="email" value={formData.email || ''} onChange={(e) => setFormData({ ...formData, email: e.target.value })} placeholder="email@exemplo.com" className="pos-input font-semibold" />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-ink-muted pointer-events-none">Nome (Contato de Emergência)</label>
              <input type="text" value={formData.emergencyName || ''} onChange={(e) => setFormData({ ...formData, emergencyName: e.target.value })} placeholder="Ex: Maria" className="pos-input font-semibold" />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-ink-muted pointer-events-none">Telefone de Emergência</label>
              <input type="text" value={formData.emergencyPhone || ''} onChange={(e) => setFormData({ ...formData, emergencyPhone: applyMask(e.target.value, 'phone') })} placeholder="(00) 00000-0000" maxLength={15} className="pos-input tabular-nums font-semibold" />
            </div>
          </div>
        </div>

        <div className="surface-solid rounded-3xl p-6 flex flex-col gap-5 shadow-sm relative z-20">
          <h3 className="text-sm font-bold text-ink flex items-center gap-2 border-b border-solid-border pb-3 pointer-events-none">
            <UserCog size={16} className="text-accent" /> Atuação Operacional
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <CustomSelect
              label="Setor / Área"
              value={formData.sector}
              options={sectorOptions}
              onChange={handleSectorChange}
            />
            <CustomSelect
              label="Cargo / Função"
              value={formData.position}
              options={availablePositions}
              onChange={handlePositionChange}
              disabled={isPositionDisabled}
            />
            <CustomSelect
              label={isSystemTerminal ? 'Liberação' : 'Turno Padrão'}
              icon={isSystemTerminal ? <Monitor size={13} className="text-accent" /> : null}
              value={isSystemTerminal ? (isReleaseValue(formData.shift) ? formData.shift : DEFAULT_SYSTEM_RELEASE) : formData.shift}
              options={isSystemTerminal ? releaseOptions : shiftOptions}
              onChange={(v) => setFormData({ ...formData, shift: v })}
            />
          </div>
        </div>

        <div className="surface-solid rounded-3xl p-6 flex flex-col gap-5 shadow-sm relative z-10">
          <h3 className="text-sm font-bold text-ink flex items-center gap-2 border-b border-solid-border pb-3 pointer-events-none">
            <Shield size={16} className="text-accent" /> Segurança & Sistema
          </h3>

          {forcedNoAccess ? (
            <div className="p-4 rounded-2xl bg-solid-panel border border-solid-border-strong flex items-center gap-3 text-xs font-semibold text-ink-muted">
              <Lock size={16} className="text-warning shrink-0" />
              <span>
                No setor de <strong>{formData.sector}</strong>, apenas o cargo <strong>Supervisor</strong> possui acesso ao sistema. Este colaborador será cadastrado no Nível 1, sem acesso operacional.
              </span>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <CustomSelect
                  label="Nível de Acesso (Sistema)"
                  value={isSystemTerminal ? 'SYSTEM_LOCKED' : formData.role}
                  options={
                    isSystemTerminal
                      ? [{ value: 'SYSTEM_LOCKED', label: 'Sistema · Terminal Restrito' }]
                      : roleOptions
                  }
                  onChange={handleRoleChange}
                  disabled={isDevSector}
                />
                {hasSystemAccess && (
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-ink-muted pointer-events-none">Usuário do Sistema</label>
                    <input
                      type="text"
                      required
                      value={formData.username || ''}
                      onChange={(e) => setFormData({ ...formData, username: e.target.value.toLowerCase().replace(/\s/g, '') })}
                      placeholder={isSystemTerminal ? 'Ex: totem.salao' : 'Ex: joaosilva'}
                      className="pos-input font-semibold"
                    />
                  </div>
                )}
              </div>

              {isSystemTerminal && (
                <div className="p-3.5 rounded-2xl bg-accent-soft/40 border border-accent/25 flex items-center gap-3 text-xs font-semibold text-ink">
                  <Monitor size={16} className="text-accent shrink-0" />
                  <span>
                    Conta travada exclusivamente em <strong>{formData.shift || DEFAULT_SYSTEM_RELEASE}</strong>, sem acesso administrativo ou painel DEV. Para encerrar a sessão no terminal use <strong>Ctrl + Shift + L</strong>.
                  </span>
                </div>
              )}

              {consumptionProfile && (
                <div className="p-3.5 rounded-2xl bg-accent-soft/40 border border-accent/25 flex items-center gap-3 text-xs font-semibold text-ink">
                  <Info size={16} className="text-accent shrink-0" />
                  <span>
                    Roteamento automático pelo cargo <strong>{formData.position || 'Atendente'}</strong>:{' '}
                    <strong>{consumptionProfile.label}</strong>.
                  </span>
                </div>
              )}

              {administrativeProfile && (
                <div className="p-3.5 rounded-2xl bg-accent-soft/40 border border-accent/25 flex items-center gap-3 text-xs font-semibold text-ink">
                  <Info size={16} className="text-accent shrink-0" />
                  <span>
                    Perfil Administrativo (Nível 5) liberado exclusivamente para o modo{' '}
                    <strong>{administrativeProfile.label}</strong> pelo cargo{' '}
                    <strong>{formData.position || 'Marketing'}</strong>.
                  </span>
                </div>
              )}

              {hasSystemAccess && (
                <div className="flex flex-col gap-1.5 md:w-1/2">
                  <label className="text-xs font-semibold text-ink-muted pointer-events-none">
                    {formData.id ? 'Nova Senha (Opcional)' : 'Senha de Acesso'}
                  </label>
                  <input
                    type="password"
                    required={!formData.id}
                    minLength={6}
                    value={formData.password || ''}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    placeholder="Mínimo 6 caracteres"
                    className="pos-input font-semibold"
                  />
                </div>
              )}
            </>
          )}

          {limitedProfile && (
            <div className="flex flex-col gap-4">
              <label className="p-3.5 rounded-2xl bg-solid-panel ap-input flex items-center gap-3 cursor-pointer">
                <input type="checkbox" className="accent-current shrink-0 w-5 h-5"
                  checked={Boolean(formData.portalAccessEnabled)} disabled={!canProvisionPortal}
                  onChange={(e) => setFormData(prev => ({ ...prev, portalAccessEnabled: e.target.checked, password: '' }))} />
                <span className="min-w-0 text-xs font-semibold">
                  Habilitar Meu RH e chat
                  <span className="block text-ink-muted font-normal mt-1">Acesso individual; sem recursos operacionais, administrativos ou login por crachá.</span>
                  {!canProvisionPortal && <span className="block text-ink-muted font-normal mt-1">Apenas Gerência e DEV podem alterar essa permissão.</span>}
                </span>
              </label>
              {formData.portalAccessEnabled && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-semibold text-ink-muted">Usuário de Meu RH</span>
                    <input type="text" value={formData.username || ''} disabled={!canProvisionPortal}
                      onChange={(e) => setFormData(prev => ({ ...prev, username: e.target.value.toLowerCase().replace(/\s/g, '') }))}
                      maxLength={100} autoComplete="off" placeholder="Ex.: joaosilva" className="pos-input font-semibold" />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-semibold text-ink-muted">{formData.id ? 'Senha (obrigatória na primeira habilitação)' : 'Senha de acesso'}</span>
                    <input type="password" value={formData.password || ''} disabled={!canProvisionPortal}
                      onChange={(e) => setFormData(prev => ({ ...prev, password: e.target.value }))}
                      minLength={8} maxLength={72} autoComplete="new-password" placeholder="Mínimo de 8 caracteres" className="pos-input font-semibold" />
                  </label>
                </div>
              )}
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-ink-muted flex items-center gap-1.5 pointer-events-none">
              Hash / UUID do Crachá (NFC) <Fingerprint size={12} className="text-success" />
            </label>
            <div className="flex items-center gap-2.5">
              <div className="relative flex-1 min-w-0">
                <input
                  type="text"
                  readOnly
                  tabIndex={-1}
                  value={formData.nfcHash || ''}
                  placeholder={nfcReader.isScanning ? 'Aproxime o crachá NFC no leitor...' : 'Clique em "Ler NFC" para vincular o crachá...'}
                  className="w-full pos-input tabular-nums font-mono font-bold uppercase text-success border-success/30 bg-success-soft cursor-default select-all pr-10!"
                />
                {formData.nfcHash && (
                  <button
                    type="button"
                    onClick={() => setFormData((prev) => ({ ...prev, nfcHash: '' }))}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg bg-solid-panel hover:bg-danger-soft text-ink-muted hover:text-danger flex items-center justify-center transition-colors cursor-pointer"
                    title="Desvincular crachá"
                    aria-label="Desvincular crachá"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={handleToggleNfcBind}
                className={`shrink-0 h-11 px-4 rounded-xl border font-bold text-[13px] transition-colors flex items-center gap-2 cursor-pointer shadow-sm ${
                  nfcReader.isScanning
                    ? 'bg-accent text-white border-accent animate-pulse'
                    : 'bg-success-soft hover:bg-success/25 border-success/40 text-success'
                }`}
              >
                <Wifi size={16} strokeWidth={2.5} />
                {nfcReader.isScanning ? 'Aproxime NFC...' : 'Ler NFC'}
              </button>
            </div>
            {nfcReader.readerError && (
              <span className="text-[11px] font-bold text-danger">{nfcReader.readerError}</span>
            )}
          </div>
        </div>

        {error && (
          <div className="bg-danger-soft border border-danger/30 text-danger p-4 rounded-2xl text-sm font-semibold flex items-center gap-2 mt-2">
            {error}
          </div>
        )}
      </form>
    </div>
  );
}
