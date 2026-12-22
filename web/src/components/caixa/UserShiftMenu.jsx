import { useEffect, useId, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Clock, LogOut, User } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { useProfile } from '../configuracoes/useProfile';
import { ROLE_LABELS, resolveEffectiveRole } from '../../utils/rbac';

const openingTime = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'America/Sao_Paulo'
});

function formatElapsed(openedAt) {
  if (!Number.isFinite(openedAt)) return '--:--:--';
  const seconds = Math.max(0, Math.floor((Date.now() - openedAt) / 1000));
  return [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60]
    .map((part) => String(part).padStart(2, '0')).join(':');
}

export function UserShiftMenu({ terminal = false } = {}) {
  const { user, logout } = useAuth();
  const { data: profileData } = useProfile(Boolean(user));
  const [isOpen, setIsOpen] = useState(false);
  const [failedAvatar, setFailedAvatar] = useState(null);
  const dropdownRef = useRef(null);
  const triggerRef = useRef(null);
  const panelId = useId();

  const effectiveRole = resolveEffectiveRole(user);
  const canShowShift = !terminal && effectiveRole !== 'MARKETING' && effectiveRole !== 'DJ';
  const avatarSrc = profileData?.profile?.avatarBase64 ?? user?.avatarBase64 ?? null;
  const name = user?.name || 'Minha conta';
  const roleLabel = effectiveRole === 'DJ'
    ? 'Marketing · DJ'
    : profileData?.user?.position || user?.position || ROLE_LABELS[user?.role] || user?.role;

  const { data: shift } = useQuery({
    queryKey: ['current-shift'],
    queryFn: async () => (await api.get('/shifts/current')).data.shift,
    enabled: Boolean(user) && canShowShift,
    refetchInterval: 30000
  });

  const shiftCode = shift?.shortCode || shift?.id;
  const openedAt = shift?.openedAt ? Date.parse(shift.openedAt) : NaN;
  const hasOpeningTime = Number.isFinite(openedAt);
  const [elapsed, setElapsed] = useState('--:--:--');

  useEffect(() => {
    if (!isOpen) return undefined;
    const tick = () => setElapsed(formatElapsed(openedAt));
    tick();
    if (!hasOpeningTime) return undefined;
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [isOpen, openedAt, hasOpeningTime]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const closeOutside = (event) => {
      if (!dropdownRef.current?.contains(event.target)) setIsOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key !== 'Escape') return;
      setIsOpen(false);
      triggerRef.current?.focus();
    };

    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isOpen]);

  const toggleMenu = (event) => {
    triggerRef.current = event.currentTarget;
    setIsOpen((open) => !open);
  };

  const handleLogout = async () => {
    setIsOpen(false);
    await logout();
  };

  const renderAvatar = (size) => avatarSrc && avatarSrc !== failedAvatar
    ? <img src={avatarSrc} alt="" onError={() => setFailedAvatar(avatarSrc)} />
    : <User size={size} aria-hidden="true" />;

  return (
    <div className={`relative ${terminal ? 'min-w-0 max-w-full' : ''}`} ref={dropdownRef}>
      {terminal ? (
        <button type="button" className="terminal-control h-11 rounded-full px-1.5 sm:px-2.5 flex items-center gap-1 sm:gap-2 min-w-0 max-w-full cursor-pointer"
          aria-label="Perfil do funcionário" aria-expanded={isOpen} aria-controls={isOpen ? panelId : undefined} onClick={toggleMenu}>
          <span className="workspace-shift-picture w-7! h-7! sm:w-8! sm:h-8!">{renderAvatar(15)}</span>
          <span className="workspace-shift-first-name min-w-0">{name.split(' ')[0]}</span>
        </button>
      ) : (
        <>
          <button type="button" className="workspace-avatar surface-glass" aria-label="Resumo do turno e perfil"
            aria-expanded={isOpen} aria-controls={isOpen ? panelId : undefined} onClick={toggleMenu}>
            {renderAvatar(20)}
          </button>

          <div className="workspace-avatar-desktop surface-glass workspace-shift-trigger">
            <button type="button" className="workspace-shift-open" aria-label="Resumo do turno e perfil"
              aria-expanded={isOpen} aria-controls={isOpen ? panelId : undefined} onClick={toggleMenu}>
              <span className="workspace-shift-picture">{renderAvatar(15)}</span>
              <span className="workspace-shift-first-name">{name.split(' ')[0]}</span>
              {canShowShift && shiftCode && <span className="workspace-shift-badge tabular">#{shiftCode}</span>}
            </button>
            <button type="button" title="Sair do sistema" aria-label="Sair do sistema"
              className="workspace-shift-exit workspace-shift-exit-compact" onClick={handleLogout}>
              <LogOut size={16} aria-hidden="true" />
            </button>
          </div>

        </>
      )}

      {isOpen && (
        <section id={panelId} className="workspace-shift-popover" aria-label={terminal ? 'Perfil do funcionário' : 'Resumo do turno e perfil'}>
          <div className="workspace-shift-person">
            <span className="workspace-shift-picture">{renderAvatar(22)}</span>
            <div className="workspace-shift-identity">
              <h2 title={name}>{name}</h2>
              {roleLabel && <p>{roleLabel}</p>}
            </div>
            {!terminal && (
              <button type="button" className="workspace-shift-exit" onClick={handleLogout}>
                <LogOut size={15} aria-hidden="true" /> Sair
              </button>
            )}
          </div>
          {canShowShift && (
            <div className="workspace-shift-info">
              <dl className="workspace-shift-details">
                <div>
                  <dt>Turno</dt>
                  <dd className="tabular">{shiftCode ? '#' + shiftCode : '—'}</dd>
                </div>
                <div>
                  <dt>Período</dt>
                  <dd className="tabular">
                    {hasOpeningTime ? <time dateTime={new Date(openedAt).toISOString()}>{openingTime.format(openedAt)}</time> : '—'}
                  </dd>
                </div>
              </dl>
              {hasOpeningTime && (
                <div className="workspace-shift-duration tabular" role="timer" aria-label="Duração do turno">
                  <Clock size={12} aria-hidden="true" /> {elapsed}
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
