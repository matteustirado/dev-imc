import { X } from 'lucide-react';
import { useScrollGrab } from '../../hooks/useScrollGrab';
import { CHAT_ROLE_LABELS, getInitials } from './useChat';

export function ChatProfile({ person, onBack }) {
  const scroll = useScrollGrab();
  if (!person) return null;
  return (
    <aside {...scroll} className="workspace-chat-profile-rail workspace-chat-person workspace-chat-secondary" aria-label={`Perfil de ${person.name}`}>
      <button type="button" className="operation-close workspace-chat-person-close cursor-pointer" onClick={onBack} aria-label="Fechar perfil">
        <X size={17} aria-hidden="true" />
      </button>
      <div className="workspace-chat-person-photo">
        {person.avatarBase64 ? <img draggable={false} src={person.avatarBase64} alt="" /> : getInitials(person.name)}
      </div>
      <h2>{person.name}</h2>
      <dl className="workspace-chat-profile-data">
        {(person.position || CHAT_ROLE_LABELS[person.role]) && <div><dt>Cargo</dt><dd>{person.position || CHAT_ROLE_LABELS[person.role]}</dd></div>}
        {person.sector && <div><dt>Setor</dt><dd>{person.sector}</dd></div>}
      </dl>
    </aside>
  );
}
