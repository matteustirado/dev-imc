import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Loader2 } from 'lucide-react';
import { CopyrightFooter } from '../components/common/CopyrightFooter';

export function Login({ isExiting = false }) {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [isEntered, setIsEntered] = useState(false);

  useEffect(() => {
    let frame1 = 0;
    let frame2 = 0;
    frame1 = requestAnimationFrame(() => {
      frame2 = requestAnimationFrame(() => {
        setIsEntered(true);
      });
    });
    return () => {
      cancelAnimationFrame(frame1);
      cancelAnimationFrame(frame2);
    };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    const result = await login(username, password);

    if (result.success) {
      navigate('/dashboard');
    } else {
      setError(result.message);
      setIsLoading(false);
    }
  };

  const cardMotionClass = isExiting
    ? 'opacity-0 scale-[1.04] blur-[8px] duration-300 pointer-events-none'
    : isEntered
      ? 'opacity-100 duration-500'
      : 'opacity-0 scale-[0.96] blur-[6px] duration-500';

  return (
    <div
      className="relative z-10 w-full h-full overflow-y-auto overflow-x-hidden flex flex-col justify-between items-center px-4 sm:px-6 pt-5 pb-2"
      data-theme="night"
    >
      <div className="h-4 shrink-0" aria-hidden="true" />

      <div
        className={`surface-glass w-[min(440px,calc(100vw-36px))] rounded-4xl p-8 pt-9 pb-8 flex flex-col gap-6 relative z-20 my-auto transition-all ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${cardMotionClass}`}
      >
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-[26px] font-bold tracking-tight leading-tight text-white">
              Vórtice
            </h1>
            <p className="text-[13px] text-white/70 mt-1 font-medium">Ipanema Men's Club</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-5 rounded-2xl bg-white/5 border border-white/10 flex flex-col gap-4">

          <div className="flex items-center justify-between mb-1">
            <strong className="text-[13.5px] text-white">Acesso por Usuário e Senha</strong>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] font-semibold text-white/60">Usuário</label>
            <input
              type="text"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Digite seu usuário"
              className="pos-input bg-black/20 border-white/20 text-white placeholder-white/50 focus:bg-white/10 focus:border-accent outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] font-semibold text-white/60">Senha</label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Digite sua senha"
              className="pos-input bg-black/20 border-white/20 text-white placeholder-white/50 focus:bg-white/10 focus:border-accent outline-none"
            />
          </div>

          {error && (
            <p className="text-[12px] text-red-400 font-semibold text-center min-h-4">{error}</p>
          )}

          <button
            type="submit"
            disabled={isLoading || isExiting}
            className="btn-primary w-full mt-2 disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
          >
            {isLoading && <Loader2 size={18} className="animate-spin" />}
            {isLoading ? 'Autenticando...' : 'Entrar no Sistema'}
          </button>
        </form>
      </div>

      <CopyrightFooter
        tone="over-media"
        className={`relative z-20 shrink-0 pt-2 transition-opacity duration-300 motion-reduce:transition-none ${
          isExiting || !isEntered ? 'opacity-0' : 'opacity-100'
        }`}
      />
    </div>
  );
}