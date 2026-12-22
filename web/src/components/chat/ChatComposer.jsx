import { useId } from 'react';
import { Loader2, Send } from 'lucide-react';

const MESSAGE_LIMIT = 220;
const WARNING_THRESHOLD = 20;

export function ChatComposer({ draft, onDraftChange, onSubmit, isSending = false, group = false }) {
  const counterId = useId();
  const remaining = MESSAGE_LIMIT - draft.length;
  const showWarning = remaining <= WARNING_THRESHOLD;
  const canSend = Boolean(draft.trim()) && remaining >= 0 && !isSending;

  return (
    <form className="workspace-chat-compose" onSubmit={(event) => {
      event.preventDefault();
      if (canSend) onSubmit();
    }}>
      <input type="text" maxLength={MESSAGE_LIMIT} value={draft}
        onChange={(event) => onDraftChange(event.target.value)}
        placeholder="Escreva uma mensagem" aria-label={group ? 'Mensagem para o grupo' : 'Mensagem'}
        aria-describedby={showWarning ? counterId : undefined} />
      {showWarning && <small id={counterId} className="workspace-chat-character-count" data-limit={remaining <= 0 || undefined}>
        {remaining <= 0 ? 'Limite atingido' : remaining === 1 ? 'Falta 1 caractere' : `Faltam ${remaining} caracteres`}
      </small>}
      <button type="submit" className="workspace-chat-send" disabled={!canSend}
        aria-label={group ? 'Enviar mensagem para o grupo' : 'Enviar mensagem'}>
        {isSending ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Send size={16} aria-hidden="true" />}
        <span>Enviar</span>
      </button>
    </form>
  );
}
