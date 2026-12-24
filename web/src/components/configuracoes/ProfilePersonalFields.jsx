import { CalendarDays, Globe2, IdCard, Mail, User } from 'lucide-react';

export function ProfileContactFields({ personal, form, setForm, formId }) {
  if (!personal) return null;
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={formId+'-personalEmail'} className="text-xs font-semibold text-ink-muted">E-mail pessoal</label>
        <input type="email" autoComplete="email" id={formId+'-personalEmail'}
          value={form.personalEmail} maxLength={254} placeholder="voce@exemplo.com"
          onChange={(e) => setForm((prev) => ({ ...prev, personalEmail: e.target.value }))}
          className="pos-input h-11 font-semibold min-w-0" />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={formId+'-contactAddress'} className="text-xs font-semibold text-ink-muted">Endereço de contato</label>
        <input type="text" autoComplete="street-address" id={formId+'-contactAddress'}
          value={form.contactAddress} maxLength={240} placeholder="Rua, número e complemento"
          onChange={(e) => setForm((prev) => ({ ...prev, contactAddress: e.target.value }))}
          className="pos-input h-11 font-semibold min-w-0" />
      </div>
      <p className="text-[11px] text-ink-muted sm:col-span-2">Estes campos são salvos no Vórtice e não alteram seu cadastro oficial ou sua credencial de acesso.</p>
    </div>
  );
}

const CHAT_COLORS = [['jade', 'Jade'], ['blue', 'Azul'], ['lilac', 'Lilás'], ['graphite', 'Grafite']];

export function ProfileChatFields({ form, setForm, formId, disabled = false }) {
  const bio = form.chatBio || '';
  const color = form.chatBubbleColor || 'jade';
  return (
    <fieldset className="workspace-profile-chat-fields grid gap-4 min-w-0" disabled={disabled}>
      <legend className="sr-only">Perfil do chat</legend>
      <div className="pt-3 border-t border-solid-border">
        <h3 className="workspace-settings-caption"><User size={16} aria-hidden="true" /> Perfil do chat</h3>
        <span className="text-[11px] text-ink-muted">Descrição e redes sociais visíveis aos colegas.</span>
      </div>
      <div className="flex flex-col gap-1.5 min-w-0">
        <label htmlFor={formId+'-chatBio'} className="text-xs font-semibold text-ink-muted">Descrição no chat</label>
        <textarea id={formId+'-chatBio'} value={bio} maxLength={180} rows={3}
          placeholder="Opcional, visível para colegas no chat"
          onChange={e=>setForm(prev=>({...prev, chatBio:e.target.value}))}
          className="pos-input workspace-profile-chat-bio resize-none" />
        <small className="text-[11px] text-ink-muted self-end tabular-nums">{bio.length}/180</small>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
        {[['chatInstagram','Instagram','[A-Za-z0-9._]+'],['chatX','X','[A-Za-z0-9_]+']].map(([key,label,pattern]) => (
          <div className="flex flex-col gap-1.5 min-w-0" key={key}>
            <label htmlFor={formId+'-'+key} className="text-xs font-semibold text-ink-muted">{label}</label>
            <input type="text" autoComplete="off" autoCapitalize="none" spellCheck={false} id={formId+'-'+key}
              value={form[key] || ''} maxLength={30} pattern={pattern} placeholder="usuario"
              onChange={e=>setForm(prev=>({...prev,[key]:e.target.value.replace(/^@+/, '')}))}
              className="pos-input h-11 font-semibold min-w-0" />
          </div>
        ))}
      </div>
      <div className="workspace-profile-chat-colors grid gap-2 min-w-0" role="group" aria-label="Cor dos seus balões">
        <h3 className="text-xs font-semibold text-ink-muted">Cor dos seus balões</h3>
        <div className="workspace-chat-swatches">
          {CHAT_COLORS.map(([value,label]) => (
            <button key={value} type="button" data-chat-color={value} aria-pressed={value===color}
              onClick={()=>setForm(prev=>({...prev,chatBubbleColor:value}))}>
              <span aria-hidden="true" />{label}
            </button>
          ))}
        </div>
        <div data-chat-color={color} className="workspace-chat-color-preview" aria-label="Prévia da conversa">
          <p className="workspace-chat-bubble">Tudo pronto para o turno?</p>
          <p className="workspace-chat-bubble" data-own>Sim, tudo pronto!</p>
        </div>
      </div>
    </fieldset>
  );
}

export function ProfileRegistrationCard({ personal, email }) {
  if (!personal) return null;
  const birthDate = personal.birthDate?.split('-').reverse().join('/') || 'Não informado';
  return (
    <div className="workspace-settings-card h-fit min-w-0">
      <div>
        <h3 className="workspace-settings-caption"><IdCard size={16} aria-hidden="true" /> Cadastro da equipe</h3>
        <span className="text-[11px] text-ink-muted">Dados disponíveis no Vórtice. Solicite correções ao RH.</span>
      </div>
      <div className="flex flex-col gap-3 text-xs min-w-0">
        <div className="flex flex-col gap-1 min-w-0">
          <span className="text-ink-muted font-semibold flex items-center gap-1.5"><Mail size={13} /> E-mail cadastrado</span>
          <strong className="text-ink break-all">{email || 'Não informado'}</strong>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-ink-muted font-semibold flex items-center gap-1.5"><IdCard size={13} /> CPF</span>
          <strong className="text-ink tabular-nums">{personal.cpfMasked || 'Não informado'}</strong>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-ink-muted font-semibold flex items-center gap-1.5"><CalendarDays size={13} /> Nascimento</span>
          <strong className="text-ink tabular-nums">{birthDate}</strong>
        </div>
      </div>
    </div>
  );
}

export function SiteRegistrationCard({ registration }) {
  if (!registration) return null;
  return (
    <section className="workspace-settings-card h-fit min-w-0" aria-label="Cadastro do site">
      <div>
        <h3 className="workspace-settings-caption"><Globe2 size={16} aria-hidden="true" /> Cadastro do site</h3>
        <span className="text-[11px] text-ink-muted">{registration.linked ? 'Conta de cliente vinculada ao seu perfil.' : 'Nenhuma conta do site vinculada ao seu perfil.'}</span>
      </div>
      {registration.linked && <div className="flex flex-col gap-3 text-xs min-w-0">
        <div className="flex flex-col gap-1 min-w-0"><span className="text-ink-muted font-semibold">Usuário</span><strong className="text-ink break-all">@{registration.username}</strong></div>
        <div className="flex flex-col gap-1 min-w-0"><span className="text-ink-muted font-semibold">Nome cadastrado</span><strong className="text-ink break-words">{registration.fullName}</strong></div>
        <div className="flex flex-col gap-1 min-w-0"><span className="text-ink-muted font-semibold">E-mail cadastrado</span><strong className="text-ink break-all">{registration.email || 'Não informado'}</strong></div>
      </div>}
    </section>
  );
}
