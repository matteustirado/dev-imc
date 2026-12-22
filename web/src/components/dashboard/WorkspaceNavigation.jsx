import { createContext, useContext } from 'react';
import { MessageCircle } from 'lucide-react';

export const WorkspaceNavigation = createContext(null);

export function ModuleChatButton() {
  const workspace = useContext(WorkspaceNavigation);
  if (!workspace?.onChat) return null;

  return (
    <button type="button" className="workspace-module-chat" onClick={workspace.onChat}
      aria-label={workspace.chatLabel} title="Chat interno">
      <MessageCircle size={19} aria-hidden="true" />
      {workspace.unread > 0 && <span className="workspace-chat-dot" aria-hidden="true" />}
    </button>
  );
}
