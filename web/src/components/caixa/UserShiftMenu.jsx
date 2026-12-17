import { useState, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { User, LogOut, Clock, Activity, Hash } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { useProfile } from '../configuracoes/useProfile';
import { ROLE_LABELS, resolveEffectiveRole } from '../../utils/rbac';

export function UserShiftMenu() {
  const { user, logout } = useAuth();
  const { data: profileData } = useProfile(Boolean(user));
  const [isOpen, setIsOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const dropdownRef = useRef(null);
  const [elapsedTime, setElapsedTime] = useState('--:--:--');

  const effectiveRole = resolveEffectiveRole(user);
  const isNonShiftRole = effectiveRole === 'MARKETING' || effectiveRole === 'DJ';
  const avatarSrc = profileData?.profile?.avatarBase64 ?? user?.avatarBase64 ?? null;

  useEffect(() => {
    setAvatarFailed(false);
  }, [avatarSrc]);

  const { data } = useQuery({
    queryKey: ['current-shift'],
    queryFn: async () => {
      const response = await api.get('/shifts/current');
      return response.data.shift;
    },
    enabled: Boolean(user) && !isNonShiftRole,
    refetchInterval: 30000
  });

  const shift = data || null;
  const shiftIdShort = shift ? shift.id : '----';
  const checkinsCount = shift?._count?.checkInEventRecords || 0;

  useEffect(() => {
    if (!shift?.openedAt) {
      setElapsedTime('--:--:--');
      return;
    }

    const interval = setInterval(() => {
      const diff = Date.now() - new Date(shift.openedAt).getTime();
      const hours = Math.floor(diff / 3600000).toString().padStart(2, '0');
      const minutes = Math.floor((diff % 3600000) / 60000).toString().padStart(2, '0');
      const seconds = Math.floor((diff % 60000) / 1000).toString().padStart(2, '0');
      setElapsedTime(`${hours}:${minutes}:${seconds}`);
    }, 1000);

    return () => clearInterval(interval);
  }, [shift?.openedAt]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };

    const handleEscKey = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscKey);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscKey);
    };
  }, []);

  const handleLogout = async (e) => {
    e.stopPropagation();
    setIsOpen(false);
    await logout();
  };

  const roleLabel =
    effectiveRole === 'DJ'
      ? 'Marketing · DJ'
      : user?.role === 'CONSUMPTION' && user?.position
        ? `${ROLE_LABELS.CONSUMPTION} · ${user.position}`
        : ROLE_LABELS[user?.role] || user?.role;

  const showAvatar = Boolean(avatarSrc) && !avatarFailed;

  return (
    <div className="relative" ref={dropdownRef}>
      <div
        onClick={() => setIsOpen(!isOpen)}
        className="surface-glass h-10 md:h-11 rounded-full flex items-center pl-1.5 pr-2 md:pl-2 md:pr-2 gap-2 md:gap-3 max-w-full cursor-pointer hover:bg-white/10 transition-colors active:scale-95 select-none"
      >
        <div className="w-7 h-7 md:w-8 md:h-8 rounded-full bg-accent/20 border border-accent/30 flex items-center justify-center text-accent shrink-0 overflow-hidden">
          {showAvatar ? (
            <img
              src={avatarSrc}
              alt={user.name}
              onError={() => setAvatarFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <User size={14} strokeWidth={2.5} />
          )}
        </div>

        <span className="font-bold text-[12px] md:text-sm tracking-tight truncate max-w-25 md:max-w-none">
          {user.name.split(' ')[0]}
        </span>

        {!isNonShiftRole && (
          <>
            <div className="w-px h-4 bg-white/20 hidden md:block"></div>

            <div className="hidden md:flex items-center gap-2">
              <span className="bg-white/10 border border-white/20 px-2 py-0.5 rounded-full text-[10px] md:text-[11px] font-bold tabular uppercase tracking-widest text-emerald-400">
                #{shiftIdShort}
              </span>
              <span className="text-[12px] font-bold tabular tracking-widest opacity-80 w-14.5">
                {elapsedTime}
              </span>
            </div>
          </>
        )}

        <div className="w-px h-4 bg-white/20"></div>

        <button
          type="button"
          onClick={handleLogout}
          className="w-7 h-7 flex items-center justify-center rounded-full opacity-60 hover:text-red-400 hover:bg-red-400/10 hover:opacity-100 transition-colors cursor-pointer"
          title="Sair do Sistema"
        >
          <LogOut size={14} strokeWidth={2.5} />
        </button>
      </div>

      {isOpen && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 w-115 surface-glass rounded-3xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200 shadow-2xl origin-top z-50 border border-white/10">
          <div className="p-5 border-b border-white/10 bg-white/5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-accent/20 border border-accent/30 flex items-center justify-center text-accent shrink-0 overflow-hidden shadow-[0_0_15px_rgba(var(--color-accent),0.3)]">
                {showAvatar ? (
                  <img
                    src={avatarSrc}
                    alt={user.name}
                    onError={() => setAvatarFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User size={20} strokeWidth={2} />
                )}
              </div>
              <div>
                <h3 className="font-bold text-[15px] leading-tight tracking-tight text-white">{user.name}</h3>
                <p className="text-[12px] font-semibold opacity-60 mt-0.5">{roleLabel}</p>
                {!isNonShiftRole && (
                  <div className="flex items-center gap-1.5 mt-1.5">
                    <div className={`w-2 h-2 rounded-full ${shift ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,199,89,0.7)]' : 'bg-red-500'}`}></div>
                    <span className="text-[11px] font-bold uppercase tracking-wider opacity-80">
                      {shift ? 'Turno Aberto' : 'Turno Fechado'}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="h-9 px-4 rounded-full bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 hover:text-red-300 transition-colors font-bold text-[12px] flex items-center gap-2 cursor-pointer active:scale-95"
            >
              <LogOut size={14} />
              <span>Sair</span>
            </button>
          </div>

          {!isNonShiftRole && (
            <div className="grid grid-cols-3 divide-x divide-white/10 bg-black/20">
              <div className="p-4 flex flex-col items-center justify-center text-center gap-1.5">
                <div className="flex items-center gap-1.5 text-white/60 mb-0.5">
                  <Hash size={14} />
                  <span className="text-[11px] font-bold uppercase tracking-wider">Turno Ativo</span>
                </div>
                <div className="text-[16px] font-bold tracking-tight">#{shiftIdShort}</div>
                <div className="text-[11px] opacity-60 font-medium">
                  {shift?.openedAt ? `às ${new Date(shift.openedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : '--:--'}
                </div>
              </div>

              <div className="p-4 flex flex-col items-center justify-center text-center gap-1.5">
                <div className="flex items-center gap-1.5 text-white/60 mb-0.5">
                  <Clock size={14} />
                  <span className="text-[11px] font-bold uppercase tracking-wider">Período</span>
                </div>
                <span className="text-[18px] font-bold tabular tracking-widest text-emerald-400">
                  {elapsedTime}
                </span>
                <div className="text-[11px] opacity-0 font-medium">--</div>
              </div>

              <div className="p-4 flex flex-col items-center justify-center text-center gap-1.5">
                <div className="flex items-center gap-1.5 text-white/60 mb-0.5">
                  <Activity size={14} />
                  <span className="text-[11px] font-bold uppercase tracking-wider">Check-ins</span>
                </div>
                <span className="text-[18px] font-bold tracking-tight">
                  {checkinsCount}
                </span>
                <div className="text-[11px] opacity-60 font-medium">hoje</div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
