import { useEffect, useId, useRef, useState } from 'react';
import { LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import { BriefcaseBusiness, ArrowLeft, ImagePlus, MessageCircle, Plus, Search, Settings, ShieldPlus, UserMinus, UserPlus, Users, X } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { staffDirectoryDisplay } from '../../utils/staffDirectoryDisplay';
import { compressImageFile } from '../configuracoes/useProfile';
import { useScrollGrab } from '../../hooks/useScrollGrab';
import { ChatComposer } from './ChatComposer';
import { CHAT_ROLE_LABELS, getInitials } from './useChat';

const tabs = [
  ['conversations', 'Conversas', MessageCircle],
  ['groups', 'Grupos', Users],
  ['settings', 'Configurações', Settings]
];

export function ChatQuickNav({ tab, onSelect, onOpenMyRh }) {
  const [isMobile, setIsMobile] = useState(() => window.matchMedia('(max-width: 47.999rem)').matches);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 47.999rem)');
    const update = () => setIsMobile(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  const visibleTabs = isMobile && onOpenMyRh ? [...tabs, ['my-rh', 'Meu RH', BriefcaseBusiness]] : tabs;
  const id = useId();
  const reduced = useReducedMotion();
  return (
    <nav className="workspace-quicknav workspace-chat-nav surface-glass-card" aria-label="Navegação do chat">
      <LayoutGroup id={id}>
        {visibleTabs.map(([value, label, Icon]) => (
          <button type="button" key={value} aria-label={label} title={label} aria-current={tab === value ? 'page' : undefined}
            data-section={tab === value || undefined} onClick={(event) => value === 'my-rh' ? onOpenMyRh(event) : onSelect(value)}>
            {tab === value && <motion.span className="workspace-nav-lens" aria-hidden="true"
              layoutId={reduced ? undefined : 'lens'} transition={{ layout: { type: 'spring', stiffness: 430, damping: 34 } }}><span /></motion.span>}
            <Icon size={19} aria-hidden="true" />
          </button>
        ))}
      </LayoutGroup>
    </nav>
  );
}

export function ChatProfile({ person, onBack }) {
  const scroll = useScrollGrab();
  if (!person) return null;
  const bio = person.chatBio?.trim();
  const socials = [
    ['Instagram', 'https://www.instagram.com/', person.chatInstagram],
    ['X', 'https://x.com/', person.chatX]
  ].filter(([, , handle]) => handle);
  return (
    <aside {...scroll} className="workspace-chat-profile-rail workspace-chat-person workspace-chat-secondary" aria-label={`Perfil de ${person.name}`}>
      <button type="button" className="operation-close workspace-chat-person-close cursor-pointer" onClick={onBack} aria-label="Fechar perfil">
        <X size={17} aria-hidden="true" />
      </button>
      <div className="workspace-chat-person-photo">
        {person.avatarBase64 ? <img draggable={false} src={person.avatarBase64} alt="" /> : getInitials(person.name)}
      </div>
      <h2>{person.name}</h2>
      {bio && <p className="workspace-chat-person-bio">{bio}</p>}
      <dl className="workspace-chat-profile-data">
        {(person.position || CHAT_ROLE_LABELS[person.role]) && <div><dt>Cargo</dt><dd>{person.position || CHAT_ROLE_LABELS[person.role]}</dd></div>}
        {person.sector && <div><dt>Setor</dt><dd>{person.sector}</dd></div>}
        {socials.map(([label, base, handle]) => <div key={label}><dt>{label}</dt>
          <dd><a className="underline underline-offset-2" href={base + encodeURIComponent(handle)} target="_blank" rel="noopener noreferrer">@{handle}</a></dd></div>)}
      </dl>
    </aside>
  );
}

const CHAT_COLORS = [
  ['jade', 'Jade'],
  ['blue', 'Azul'],
  ['lilac', 'Lilás'],
  ['graphite', 'Grafite']
];

function ChatPreferences({ user, account }) {
  const colorsTitle = useId();
  const formId = useId();
  const scroll = useScrollGrab();
  const info = account.data?.profile;
  const initialBio = info?.chatBio || '';
  const initialInstagram = info?.chatInstagram || '';
  const initialX = info?.chatX || '';
  const initialColor = info?.chatBubbleColor || 'jade';
  const [bio, setBio] = useState(null);
  const [instagram, setInstagram] = useState(null);
  const [xHandle, setXHandle] = useState(null);
  const [color, setColor] = useState(null);
  const [status, setStatus] = useState(null);
  const name = staffDirectoryDisplay(account.data?.user)?.name || user?.name || '';
  const currentBio = bio ?? initialBio;
  const currentInstagram = instagram ?? initialInstagram;
  const currentX = xHandle ?? initialX;
  const currentColor = color ?? initialColor;
  const dirty = initialBio !== currentBio || initialInstagram !== currentInstagram || initialX !== currentX || initialColor !== currentColor;

  const save = async (event) => {
    event.preventDefault();
    if (!dirty || account.isSavingProfile) return;
    setStatus(null);
    try {
      await account.updateProfile({ chatBio: currentBio, chatInstagram: currentInstagram, chatX: currentX, chatBubbleColor: currentColor });
      setBio(null);
      setInstagram(null);
      setXHandle(null);
      setColor(null);
      setStatus({ text: 'Preferências salvas.' });
    } catch (error) {
      setStatus({ error: true, text: error.response?.data?.error || 'Não foi possível salvar.' });
    }
  };

  return (
    <div className="workspace-chat-preferences-layout">
      <div {...scroll} className="workspace-chat-secondary workspace-chat-preferences-scroll no-scrollbar">
      <form id={formId} className="workspace-chat-preferences" onSubmit={save}>
        <div className="workspace-chat-preferences-identity">
          <Avatar name={name} photo={info?.avatarBase64} portrait />
          <div className="min-w-0"><h2 className="font-bold break-words">{name}</h2><p className="text-xs">Nome e foto da conta</p></div>
        </div>
        <section className="workspace-chat-card">
          <label htmlFor="chat-preference-bio" className="font-semibold">Descrição</label>
          <textarea id="chat-preference-bio" rows={3} maxLength={180} placeholder="Opcional, visível para colegas no chat"
            value={currentBio} disabled={!account.data || account.isSavingProfile}
            onChange={(event) => { setStatus(null); setBio(event.target.value); }} />
          <small className="justify-self-end tabular-nums">{currentBio.length}/180</small>
        </section>
        <section className="workspace-chat-card">
          <h3 className="font-semibold">Redes sociais</h3>
          <div className="workspace-chat-socials">
            {[
              ['Instagram', currentInstagram, setInstagram, '[A-Za-z0-9._]+'],
              ['X', currentX, setXHandle, '[A-Za-z0-9_]+']
            ].map(([label, value, setValue, pattern]) => (
              <label key={label} className="grid gap-1">
                <span className="text-sm">{label}</span>
                <span className="workspace-chat-search workspace-chat-handle">
                  <span aria-hidden="true">@</span>
                  <input type="text" autoCapitalize="none" spellCheck={false} maxLength={30} pattern={pattern}
                    placeholder="Opcional" value={value} disabled={!account.data || account.isSavingProfile}
                    onChange={(event) => { setStatus(null); setValue(event.target.value.replace(/^@+/, '')); }} />
                </span>
              </label>
            ))}
          </div>
        </section>
        <fieldset className="workspace-chat-card workspace-chat-color-card" disabled={!account.data || account.isSavingProfile} aria-labelledby={colorsTitle}>
          <h3 id={colorsTitle} className="font-semibold">Cor dos seus balões</h3>
          <div className="workspace-chat-swatches">
            {CHAT_COLORS.map(([value, label]) => (
              <button key={value} type="button" data-chat-color={value} aria-pressed={value === currentColor}
                onClick={() => { setStatus(null); setColor(value); }}>
                <span aria-hidden="true" />{label}
              </button>
            ))}
          </div>
          <div data-chat-color={currentColor} className="workspace-chat-color-preview" aria-label="Prévia da conversa">
            <p className="workspace-chat-bubble">Tudo pronto para o turno?</p>
            <p className="workspace-chat-bubble" data-own>Sim, tudo pronto!</p>
          </div>
        </fieldset>
        {status && <p role={status.error ? 'alert' : 'status'} className="text-sm">{status.text}</p>}
      </form>
      </div>
      <div className="workspace-chat-preferences-dock">
        <button type="submit" form={formId} className="workspace-chat-send" disabled={!dirty || !account.data || account.isSavingProfile}>
          <span>{account.isSavingProfile ? 'Salvando…' : 'Salvar'}</span>
        </button>
      </div>
    </div>
  );
}

export function ChatExtraPanel({ view, contacts, user, previewGroups, account, inviteId }) {
  if (view === 'settings') return <ChatPreferences user={user} account={account} />;

  return <GroupWorkspace key={inviteId || 'groups'} contacts={previewGroups ? contacts : contacts.filter(({ unitId }) => unitId === user.unitId)}
    user={user} account={account} initial={previewGroups} inviteId={inviteId} />;
}

const emptyGroup = { name: '', description: '', photo: '', invitees: [] };

const normalizeSearch = (value) => String(value || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

function Avatar({ name, photo, portrait = false }) {
  return <span className={portrait ? "workspace-chat-person-photo" : "workspace-chat-avatar"}>
    {photo ? <img draggable={false} src={photo} className="w-full h-full object-cover" alt="" /> : getInitials(name)}
  </span>;
}

function MemberPicker({ contacts, selected, onChange }) {
  const [query, setQuery] = useState('');
  const words = normalizeSearch(query).split(/\s+/).filter(Boolean);
  const visible = contacts.filter(({ name, nickname, sector, position }) => {
    const text = normalizeSearch([name, nickname, sector, position].filter(Boolean).join(' '));
    return words.every((word) => text.includes(word));
  });
  const scroll = useScrollGrab();
  return (
    <fieldset className="workspace-group-picker">
      <legend className="font-semibold text-sm">Convidar colaboradores</legend>
      <div className="workspace-chat-search">
        <Search size={16} aria-hidden="true" />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar nome ou setor" aria-label="Buscar colaboradores para convidar" />
        {query && <button type="button" className="workspace-chat-search-clear" aria-label="Limpar busca" onClick={() => setQuery('')}><X size={14} /></button>}
      </div>
      <div {...scroll} className="workspace-group-picker-list no-scrollbar">
        {visible.length ? visible.map(({ id, name, sector }) => <label key={id} className="workspace-chat-row">
          <input type="checkbox" checked={selected.includes(id)} disabled={selected.length >= 20 && !selected.includes(id)} onChange={(event) => {
            onChange(event.target.checked ? [...selected, id] : selected.filter((item) => item !== id));
          }} />
          <div className="min-w-0"><strong className="block truncate text-sm">{name}</strong><small>{sector}</small></div>
        </label>) : <p className="p-2 text-xs">Nenhum colaborador encontrado.</p>}
      </div>
    </fieldset>
  );
}

function GroupWorkspace({ contacts, user, account, initial, inviteId }) {
  const queryClient = useQueryClient();
  const [mockGroups, setGroups] = useState(initial?.groups || []);
  const [mockInvites, setIncoming] = useState(initial?.invites || []);
  const [selection, setSelection] = useState(null);
  const [openedInvite, setOpenedInvite] = useState(inviteId || null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [addingMembers, setAddingMembers] = useState(false);
  const [draft, setDraft] = useState('');
  const endOfMessages = useRef(null);
  const lastMessageRef = useRef(null);
  const [form, setForm] = useState(null);
  const [queued, setQueued] = useState([]);
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const photoChoice = useRef(0);
  const requestsScroll = useScrollGrab({ axis: 'x' });
  const groupScroll = useScrollGrab();
  const messagesScroll = useScrollGrab();
  const detailScroll = useScrollGrab();
  const roster = useQuery({
    queryKey: ['chat-groups', user.id, user.unitId],
    queryFn: async () => (await api.get('/chat/groups')).data,
    enabled: !initial
  });
  const groups = initial ? mockGroups : roster.data?.groups ?? [];
  const incoming = initial ? mockInvites : roster.data?.invites ?? [];
  const group = groups.find(({ id }) => id === selection);
  const [older, setOlder] = useState(null);
  const [fetchingOlder, setFetchingOlder] = useState(false);
  const messages = useQuery({
    queryKey: ['chat-group-messages', user.id, group?.id],
    queryFn: async () => (await api.get('/chat/groups/' + group.id + '/messages')).data,
    enabled: Boolean(!initial && group)
  });
  const history = older?.groupId === group?.id ? older : null;
  const previous = history ? history.previous : messages.data?.previous;
  const messageRows = initial ? group?.messages || [] : [...new Map(
    [...(history?.messages || []), ...(messages.data?.messages || [])].map((message) => [message.id, message])
  ).values()];
  const fetchPrevious = async () => {
    if (!group || !previous || fetchingOlder) return;
    const groupId = group.id;
    setFetchingOlder(true);
    try {
      const { data } = await api.get('/chat/groups/' + groupId + '/messages', { params: { before: previous } });
      setOlder((current) => ({
        groupId, previous: data.previous,
        messages: [...data.messages, ...(current?.groupId === groupId ? current.messages : [])]
      }));
    } catch {
      setNotice('Não foi possível carregar as mensagens anteriores.');
    } finally {
      setFetchingOlder(false);
    }
  };
  const latest = messageRows.at(-1)?.id;
  useEffect(() => {
    if (latest && (latest !== lastMessageRef.current)) endOfMessages.current?.scrollIntoView({ block: 'nearest' });
    lastMessageRef.current = latest;
  }, [group?.id, latest]);
  const request = incoming.find(({ id }) => id === openedInvite);
  const me = user.id;
  const member = Boolean(group?.members.some((entry) => entry.id === me));
  const owner = group?.ownerId === me;
  const admin = owner || group?.members.some((m) => m.id === me && m.role === 'admin');
  const people = new Map([...(group?.members || []).filter(({ name }) => name).map(({ id, name }) => [id, name]),
    ...contacts.map(({ id, name }) => [id, name]), [me, staffDirectoryDisplay(account?.data?.user)?.name || user.name]]);
  const nameOf = (id) => people.get(id) || 'Participante';
  const update = (change) => setGroups((list) => list.map((item) => item.id === selection ? change(item) : item));
  const resetView = () => {
    setSelection(null); setOpenedInvite(null); setDetailsOpen(false); setAddingMembers(false);
    setQueued([]); setDraft(''); setOlder(null); setNotice('');
  };
  const closeDetails = () => {
    setDetailsOpen(false);
    setAddingMembers(false);
    setQueued([]);
  };
  const invalidate = (groupId) => Promise.all([
    queryClient.invalidateQueries({ queryKey: ['chat-groups'] }),
    groupId && queryClient.invalidateQueries({ queryKey: ['chat-group-messages', me, groupId] })
  ]);
  const run = async (action) => {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setNotice('');
    try {
      await action();
    } catch (error) {
      setNotice(error.response?.data?.error || 'Não foi possível concluir. Tente novamente.');
    } finally {
      busy.current = false;
      setPending(false);
    }
  };
  const sendGroupMessage = () => {
    const body = draft.trim();
    if (!member || !body) return;
    if (initial) {
      const message = { id: crypto.randomUUID(), author: user.name, authorId: me, body };
      update((entry) => ({ ...entry, messages: [...(entry.messages || []), message] }));
      setDraft('');
      return;
    }
    return run(async () => {
      const { data } = await api.post('/chat/groups/' + group.id + '/messages', { body });
      queryClient.setQueryData(['chat-group-messages', me, group.id], (old) => {
        if (!old || old.messages.some(({ id }) => id === data.message.id)) return old;
        return { ...old, messages: [...old.messages, data.message] };
      });
      setDraft((current) => current.trim() === body ? '' : current);
      await invalidate(group.id);
    });
  };
  const inviteMembers = (event) => {
    event.preventDefault();
    if (!member || !queued.length) return;
    if (initial) {
      update((entry) => ({ ...entry, invites: [...new Set([...entry.invites, ...queued])] }));
      setQueued([]);
      setAddingMembers(false);
      setNotice('Convite simulado. Nenhum colaborador foi notificado.');
      return;
    }
    return run(async () => {
      const { data } = await api.post('/chat/groups/' + group.id + '/invites', { userIds: queued });
      setQueued([]);
      setAddingMembers(false);
      setNotice(data.invited ? 'Convites enviados.' : 'Os colaboradores selecionados já têm convite ou já participam.');
      await invalidate(group.id);
    });
  };
  const openGroup = (id) => { resetView(); setSelection(id); };

  const decideInvite = (invite, accept) => {
    if (!initial) return run(async () => {
      const { data } = await api.patch('/chat/group-invites/' + invite.id, { decision: accept ? 'accept' : 'decline' });
      await Promise.all([invalidate(data.groupId), queryClient.invalidateQueries({ queryKey: ['notifications'] })]);
      resetView();
      if (accept) setSelection(data.groupId);
      setNotice(accept ? 'Convite aceito.' : 'Convite recusado.');
    });
    setIncoming((list) => list.filter(({ id }) => id !== invite.id));
    resetView();
    const acceptedGroup = { ...invite, invites: [], members: [...invite.members, { id: me, role: 'member' }] };
    if (accept) {
      setGroups((list) => [...list, acceptedGroup]);
      setSelection(invite.id);
    }
    initial.onDecision?.(invite.id, accept ? acceptedGroup : null);
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
    setNotice(accept ? 'Convite aceito na prévia.' : 'Convite recusado na prévia.');
  };

  const saveGroup = (event) => {
    event.preventDefault();
    if (!form.name.trim() || photoBusy) return;
    if (!initial) return run(async () => {
      const { data } = await api.post('/chat/groups', form);
      await invalidate(data.id);
      setForm(null);
      openGroup(data.id);
      setNotice('Grupo criado.');
    });
    const id = crypto.randomUUID();
    setGroups((list) => [...list, { id, name: form.name.trim(), description: form.description.trim(), photo: form.photo,
      ownerId: me, members: [{ id: me, role: 'owner' }], invites: form.invitees }]);
    setForm(null);
    openGroup(id);
    setNotice('Grupo criado na prévia. Nenhum convite real foi enviado.');
  };

  const changeMember = (person, action) => {
    if (!initial) return run(async () => {
      await api.patch('/chat/groups/' + group.id + '/members/' + person.id, { action });
      await invalidate(group.id);
    });
    update((entry) => {
      if (action === 'remove') return { ...entry, members: entry.members.filter((m) => m.id !== person.id) };
      if (action === 'promote') return { ...entry, members: entry.members.map((m) => m.id === person.id ? { ...m, role: 'admin' } : m) };
      return { ...entry, ownerId: person.id, members: entry.members.map((m) =>
        m.id === person.id ? { ...m, role: 'owner' } : m.id === me ? { ...m, role: 'admin' } : m) };
    });
  };

  const leaveGroup = () => {
    if (owner && group.members.length > 1) {
      setNotice('Transfira a gestão para um admin antes de sair.');
      return;
    }
    if (!initial) return run(async () => {
      await api.post('/chat/groups/' + group.id + '/leave');
      resetView();
      queryClient.removeQueries({ queryKey: ['chat-group-messages', me, group.id], exact: true });
      await invalidate(group.id);
      setNotice('Você saiu do grupo.');
    });
    setGroups((list) => list.filter(({ id }) => id !== selection));
    resetView();
    setNotice('Você saiu do grupo na prévia.');
  };

  const pickPhoto = async (event) => {
    const image = event.target.files?.[0];
    event.target.value = '';
    if (!image) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(image.type) || image.size > 2_000_000) {
      setNotice('Escolha uma imagem PNG, JPEG ou WebP de até 2 MB.');
      return;
    }
    const choice = ++photoChoice.current;
    setPhotoBusy(true);
    try {
      const photo = await compressImageFile(image, { maxWidth: 512, maxHeight: 512, quality: 0.78 });
      if (choice === photoChoice.current) setForm((current) => current && ({ ...current, photo }));
    } catch {
      if (choice === photoChoice.current) setNotice('Não foi possível ler a foto.');
    } finally {
      if (choice === photoChoice.current) setPhotoBusy(false);
    }
  };

  return (
    <div className="workspace-chat-layout workspace-groups" data-group-open={Boolean(group || request || form)}>
      <aside className="workspace-chat-sidebar workspace-groups-sidebar" aria-label="Lista de grupos">
        <div className="workspace-chat-sidebar-top">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-semibold">Solicitações</h2>
            <button className="workspace-chat-send" type="button" disabled={pending} onClick={() => { resetView(); setForm(emptyGroup); }}>
              <Plus size={15} aria-hidden="true" /><span>Novo grupo</span>
            </button>
          </div>
          {incoming.length ? <div {...requestsScroll} className="workspace-group-requests no-scrollbar">
            {incoming.map((item) => <button type="button" data-grab-option className="workspace-chat-row" key={item.id}
              aria-pressed={item.id === openedInvite} onClick={() => { resetView(); setForm(null); setOpenedInvite(item.id); }}>
              <Avatar name={item.name} photo={item.photo} /><span className="truncate">{item.name}</span>
            </button>)}
          </div> : <small>Nenhuma solicitação pendente.</small>}
        </div>
        <div {...groupScroll} className="workspace-chat-conversations no-scrollbar">
          <h2 className="px-2 py-1 text-xs font-semibold">Meus grupos</h2>
          {groups.map((item) => <button type="button" data-grab-option className="workspace-chat-row" key={item.id} aria-pressed={item.id === selection}
            onClick={() => { setForm(null); openGroup(item.id); }}>
            <Avatar name={item.name} photo={item.photo} />
            <span className="min-w-0"><strong className="block truncate text-sm">{item.name}</strong><small>{item.members.length} participantes</small></span>
          </button>)}
          {!groups.length && <small className="p-2">{roster.isPending && !initial ? 'Carregando grupos.' : roster.isError ? 'Não foi possível carregar os grupos.' : 'Você ainda não participa de grupos.'}</small>}
        </div>
      </aside>
      <section className="workspace-chat-thread workspace-groups-thread" aria-label="Grupo">
        {notice && <p role="status" className="workspace-group-notice">{notice}</p>}
        {form ? (
          <div {...detailScroll} className="workspace-chat-secondary">
            <form className="workspace-chat-card workspace-group-create" onSubmit={saveGroup}>
              <h2 className="font-bold">Novo grupo</h2>
              <div className="workspace-group-create-main">
                <div className="workspace-group-photo-field">
                  <label className="workspace-group-photo" title={form.photo ? 'Trocar foto' : 'Adicionar foto'}>
                    {form.photo ? <img draggable={false} src={form.photo} alt="" className="h-full w-full object-cover" /> : <ImagePlus size={28} aria-hidden="true" />}
                    <input className="sr-only" type="file" accept="image/png,image/jpeg,image/webp" aria-label={form.photo ? 'Trocar foto do grupo' : 'Adicionar foto do grupo'} onChange={pickPhoto} />
                  </label>
                  <small>{form.photo ? 'Trocar foto' : 'Foto do grupo'}</small>
                  {form.photo && <button type="button" className="workspace-chat-send" onClick={() => setForm({ ...form, photo: '' })}>Remover foto</button>}
                </div>
                <div className="grid gap-2 min-w-0">
                  <label>Nome<input required maxLength={80} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
                  <label>Descrição<textarea rows={3} maxLength={280} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
                </div>
              </div>
              <MemberPicker contacts={contacts} selected={form.invitees} onChange={(invitees) => setForm({ ...form, invitees })} />
              <div className="flex justify-end gap-2">
                <button type="button" className="workspace-chat-send" disabled={pending} onClick={() => { setForm(null); photoChoice.current++; setPhotoBusy(false); }}><span>Cancelar</span></button>
                <button type="submit" className="workspace-chat-send" disabled={pending || photoBusy}><span>Criar grupo</span></button>
              </div>
            </form>
          </div>
        ) : request ? (
          <div {...detailScroll} className="workspace-chat-secondary">
            <section className="workspace-chat-card">
              <button type="button" className="workspace-chat-send justify-self-start" onClick={resetView}><ArrowLeft size={16} /><span>Voltar aos grupos</span></button>
              <Avatar name={request.name} photo={request.photo} />
              <h2 className="font-bold">Convite: {request.name}</h2>
              <p>{request.description}</p>
              <div className="flex gap-2">
                <button type="button" className="workspace-chat-send" disabled={pending} onClick={() => decideInvite(request, false)}><span>Recusar</span></button>
                <button type="button" className="workspace-chat-send" disabled={pending} onClick={() => decideInvite(request, true)}><span>Aceitar</span></button>
              </div>
            </section>
          </div>
        ) : group ? (
          <>
            <div className="workspace-chat-thread-body workspace-group-body" data-profile={detailsOpen}>
              <div className="workspace-chat-thread-main">
                <div className="workspace-group-thread-header">
                  <button type="button" className="operation-close workspace-group-back cursor-pointer" onClick={resetView}
                    aria-label="Voltar aos grupos"><ArrowLeft size={17} aria-hidden="true" /></button>
                  <button type="button" className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                    aria-expanded={detailsOpen} aria-label={`Ver detalhes de ${group.name}`} onClick={detailsOpen ? closeDetails : () => setDetailsOpen(true)}>
                    <Avatar name={group.name} photo={group.photo} />
                    <span className="workspace-chat-peer-copy"><strong className="workspace-chat-peer-name truncate">{group.name}</strong>
                      <small>{group.members.length} participantes</small></span>
                  </button>
                </div>
                <div {...messagesScroll} className="workspace-chat-messages no-scrollbar">
                  {previous && <button type="button" className="workspace-chat-send self-center" disabled={fetchingOlder}
                    onClick={fetchPrevious}><span>Mensagens anteriores</span></button>}
                  {messageRows.length ? messageRows.map(({ id, author, authorId, body }) => (
                    <div key={id} className={`workspace-chat-message flex flex-col ${authorId === me ? 'self-end items-end' : 'self-start items-start'}`}>
                      <small>{people.get(authorId) || author}</small><p className="workspace-chat-bubble whitespace-pre-wrap" data-own={authorId === me || undefined}>{body}</p>
                    </div>
                  )) : <p className="m-auto text-sm">{!initial && messages.isError ? 'Não foi possível carregar as mensagens.' : !initial && messages.isPending ? 'Carregando mensagens.' : 'Nenhuma mensagem ainda.'}</p>}
                  <div ref={endOfMessages} />
                </div>
                {member && <ChatComposer draft={draft} onDraftChange={setDraft} onSubmit={sendGroupMessage} isSending={pending} group />}
              </div>
              {detailsOpen && <aside {...detailScroll} className="workspace-chat-profile-rail workspace-chat-person workspace-chat-secondary workspace-group-detail"
                aria-label={addingMembers ? 'Adicionar participantes' : 'Detalhes do grupo'}>
                <button type="button" className="operation-close workspace-chat-person-close cursor-pointer"
                  onClick={addingMembers ? () => { setAddingMembers(false); setQueued([]); } : closeDetails}
                  aria-label={addingMembers ? 'Voltar aos participantes' : 'Fechar detalhes do grupo'}>
                  {addingMembers ? <ArrowLeft size={17} aria-hidden="true" /> : <X size={17} aria-hidden="true" />}
                </button>
                {addingMembers ? (
                  <form className="workspace-group-invite-view" onSubmit={inviteMembers}>
                    <h2>Adicionar participantes</h2>
                    <MemberPicker contacts={contacts.filter(({ id }) => !group.members.some((entry) => entry.id === id) && !group.invites.includes(id))}
                      selected={queued} onChange={setQueued} />
                    <button type="submit" className="workspace-chat-send justify-self-end" disabled={!queued.length || pending}><span>Convidar</span></button>
                  </form>
                ) : (
                  <>
                    <div className="workspace-chat-person-photo">
                      {group.photo ? <img draggable={false} src={group.photo} alt="" /> : getInitials(group.name)}
                    </div>
                    <h2>{group.name}</h2>
                    {group.description && <p className="workspace-chat-person-bio">{group.description}</p>}
                    <div className="workspace-group-people">
                      <div className="workspace-group-people-heading">
                        <h3>Participantes</h3>
                        {member && <button type="button" className="workspace-chat-send workspace-group-icon-action"
                          onClick={() => setAddingMembers(true)} title="Convidar colaboradores" aria-label="Convidar colaboradores"><UserPlus size={17} aria-hidden="true" /></button>}
                      </div>
                      {group.members.map((person) => (
                        <div className="workspace-group-person-row" key={person.id}>
                          <span className="min-w-0"><strong className="block truncate" title={nameOf(person.id)}>{nameOf(person.id)}</strong>
                            <small>{person.role === 'owner' ? 'Criador' : person.role === 'admin' ? 'Admin' : 'Membro'}</small></span>
                          <span className="workspace-group-person-actions">
                            {owner && person.role === 'member' && <button type="button" className="workspace-chat-send workspace-group-icon-action"
                              title="Tornar admin" aria-label={`Tornar admin: ${nameOf(person.id)}`}
                              disabled={pending} onClick={() => changeMember(person, 'promote')}>
                              <ShieldPlus size={16} aria-hidden="true" /></button>}
                            {owner && person.role === 'admin' && <button type="button" className="workspace-chat-send workspace-group-icon-action"
                              title="Transferir gestão" aria-label={`Transferir gestão para ${nameOf(person.id)}`}
                              disabled={pending} onClick={() => changeMember(person, 'transfer')}>
                              <ShieldPlus size={16} aria-hidden="true" /></button>}
                            {admin && person.id !== me && (person.role === 'member' || (owner && person.role === 'admin')) && <button type="button"
                              className="workspace-chat-send workspace-group-icon-action" title="Remover" aria-label={`Remover ${nameOf(person.id)}`}
                              disabled={pending} onClick={() => changeMember(person, 'remove')}>
                              <UserMinus size={16} aria-hidden="true" /></button>}
                          </span>
                        </div>
                      ))}
                      {group.invites.length > 0 && <p className="text-xs">Convites pendentes: {group.invites.map(nameOf).join(', ')}.</p>}
                      {member && <button type="button" className="workspace-chat-send justify-self-start" disabled={pending} onClick={leaveGroup}><span>Sair do grupo</span></button>}
                    </div>
                  </>
                )}
              </aside>}
            </div>
          </>
        ) : (
          <div className="flex-1 grid place-content-center text-center p-5">
            <p>{openedInvite && !roster.isPending ? "Este convite já não está disponível." : "Selecione um grupo"}</p>{initial && <small>Prévia com dados fictícios</small>}
          </div>
        )}
      </section>
    </div>
  );
}
