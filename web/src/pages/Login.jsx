import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Loader2 } from 'lucide-react';
import { CopyrightFooter } from '../components/common/CopyrightFooter';

const LOGIN_DAY_WALLPAPER = '/assets/wallpapers/login-day.webp';
const LOGIN_NIGHT_WALLPAPER = '/assets/wallpapers/login-night.webp';

function isDaytimePeriod(date = new Date()) {
  const hour = date.getHours();
  return hour >= 6 && hour < 18;
}

export function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [isDay, setIsDay] = useState(() => isDaytimePeriod());

  useEffect(() => {
    const syncPeriod = () => setIsDay(isDaytimePeriod());
    const interval = setInterval(syncPeriod, 60000);
    return () => clearInterval(interval);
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

  return (
    <div className="w-full min-h-screen flex flex-col justify-between items-center relative overflow-x-hidden bg-[#0e1929] px-4 sm:px-6 pt-5 pb-2" data-theme="night">

      <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none">
        <div
          className={`absolute inset-0 bg-cover bg-center bg-no-repeat transition-all duration-1000 ease-out ${
            isDay ? 'opacity-100 scale-100' : 'opacity-0 scale-105'
          }`}
          style={{ backgroundImage: `url("${LOGIN_DAY_WALLPAPER}")` }}
        />
        <div
          className={`absolute inset-0 bg-cover bg-center bg-no-repeat transition-all duration-1000 ease-out ${
            isDay ? 'opacity-0 scale-105' : 'opacity-100 scale-100'
          }`}
          style={{ backgroundImage: `url("${LOGIN_NIGHT_WALLPAPER}")` }}
        />
      </div>

      <div className="h-4 shrink-0" aria-hidden="true" />

      <div className="surface-glass w-[min(440px,calc(100vw-36px))] rounded-4xl p-8 pt-9 pb-8 flex flex-col gap-6 relative z-20 animate-in zoom-in-95 duration-500 fade-in my-auto">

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
            disabled={isLoading}
            className="btn-primary w-full mt-2 disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
          >
            {isLoading && <Loader2 size={18} className="animate-spin" />}
            {isLoading ? 'Autenticando...' : 'Entrar no Sistema'}
          </button>
        </form>

      </div>

      <CopyrightFooter tone="over-media" className="relative z-20 shrink-0 pt-2" />
    </div>
  );
}