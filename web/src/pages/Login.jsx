import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useNfcReader } from '../hooks/useNfcReader';
import { Loader2, Fingerprint, X } from 'lucide-react';
import { CopyrightFooter } from '../components/common/CopyrightFooter';

const SSO_SCAN_TIMEOUT_SEC = 25;

export function Login({ isExiting = false }) {
  const { login, loginWithBadge } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [authMethod, setAuthMethod] = useState('password');
  const [error, setError] = useState('');
  const [isEntered, setIsEntered] = useState(false);
  const [scanSecondsLeft, setScanSecondsLeft] = useState(0);

  const isSubmittingRef = useRef(false);

  const handleBadgeRead = useCallback(async (capturedHash) => {
    if (!capturedHash || isSubmittingRef.current || isExiting) return;

    isSubmittingRef.current = true;
    setAuthMethod('badge');
    setIsLoading(true);
    setError('');

    const result = await loginWithBadge(capturedHash);

    if (result.success) {
      navigate('/dashboard');
    } else {
      setError(result.message);
      setIsLoading(false);
      setAuthMethod('password');
      isSubmittingRef.current = false;
    }
  }, [loginWithBadge, navigate, isExiting]);

  const nfcReader = useNfcReader({
    enabled: !isLoading && !isExiting,
    onRead: handleBadgeRead
  });
  const nfcReaderRef = useRef(nfcReader);
  nfcReaderRef.current = nfcReader;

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

  useEffect(() => {
    if (!nfcReader.isScanning) {
      setScanSecondsLeft(0);
      return;
    }

    setScanSecondsLeft(SSO_SCAN_TIMEOUT_SEC);
    const interval = setInterval(() => {
      setScanSecondsLeft((prev) => {
        if (prev <= 1) {
          nfcReaderRef.current.stopScanning();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        nfcReaderRef.current.stopScanning();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      clearInterval(interval);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [nfcReader.isScanning]);

  useEffect(() => {
    if (isExiting && nfcReader.isScanning) {
      nfcReader.stopScanning();
    }
  }, [isExiting, nfcReader]);

  const handleToggleSso = (e) => {
    e.currentTarget.blur();
    if (isLoading || isExiting) return;
    setError('');
    nfcReader.setReaderError('');

    if (nfcReader.isScanning) {
      nfcReader.stopScanning();
    } else {
      nfcReader.startScanning();
    }
  };

  const handleInputFocus = () => {
    if (nfcReader.isScanning) {
      nfcReader.stopScanning();
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmittingRef.current || isExiting) return;

    if (nfcReader.isScanning) {
      nfcReader.stopScanning();
    }

    isSubmittingRef.current = true;
    setAuthMethod('password');
    setIsLoading(true);
    setError('');

    const result = await login(username, password);

    if (result.success) {
      navigate('/dashboard');
    } else {
      setError(result.message);
      setIsLoading(false);
      isSubmittingRef.current = false;
    }
  };

  const cardMotionClass = isExiting
    ? 'opacity-0 scale-[1.04] blur-[8px] duration-300 pointer-events-none'
    : isEntered
      ? 'opacity-100 duration-500'
      : 'opacity-0 scale-[0.96] blur-[6px] duration-500';

  const displayedError = error || nfcReader.readerError;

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
              onFocus={handleInputFocus}
              onChange={(e) => setUsername(e.target.value)}
              disabled={isLoading || isExiting}
              placeholder="Digite seu usuário"
              className="pos-input bg-black/20 border-white/20 text-white placeholder-white/50 focus:bg-white/10 focus:border-accent outline-none disabled:opacity-50"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] font-semibold text-white/60">Senha</label>
            <div className="flex items-stretch gap-2">
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onFocus={handleInputFocus}
                onChange={(e) => setPassword(e.target.value)}
                disabled={isLoading || isExiting}
                placeholder="Digite sua senha"
                className="pos-input flex-1 min-w-0 bg-black/20 border-white/20 text-white placeholder-white/50 focus:bg-white/10 focus:border-accent outline-none disabled:opacity-50"
              />
              <button
                type="button"
                onClick={handleToggleSso}
                disabled={isLoading || isExiting}
                aria-pressed={nfcReader.isScanning}
                title={nfcReader.isScanning ? 'Cancelar leitura do crachá NFC' : 'Acesso rápido com crachá NFC (SSO)'}
                className={`px-3.5 rounded-xl border text-xs font-bold tracking-wide flex items-center justify-center gap-1.5 shrink-0 transition-colors cursor-pointer disabled:opacity-50 ${
                  nfcReader.isScanning
                    ? 'bg-accent text-white border-accent'
                    : 'bg-white/10 hover:bg-white/15 text-white border-white/20'
                }`}
              >
                <Fingerprint size={16} className={nfcReader.isScanning ? 'animate-pulse' : ''} />
                <span>SSO</span>
              </button>
            </div>
          </div>

          {nfcReader.isScanning && (
            <div className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-accent/15 border border-accent/40 text-white animate-in fade-in slide-in-from-top-1 duration-200">
              <div className="flex items-center gap-2.5 min-w-0">
                <Fingerprint size={17} className="text-accent animate-pulse shrink-0" />
                <div className="flex flex-col min-w-0">
                  <span className="text-xs font-bold leading-tight truncate">
                    Leitor NFC ativo · Aproxime o crachá
                  </span>
                  <span className="text-[11px] text-white/65 tabular-nums">
                    Desliga automaticamente em {scanSecondsLeft}s
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={handleToggleSso}
                aria-label="Cancelar leitura NFC"
                className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {displayedError && (
            <p className="text-[12px] text-red-400 font-semibold text-center min-h-4">
              {displayedError}
            </p>
          )}

          <button
            type="submit"
            disabled={isLoading || isExiting}
            className="btn-primary w-full mt-2 disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
          >
            {isLoading && <Loader2 size={18} className="animate-spin" />}
            {isLoading
              ? authMethod === 'badge'
                ? 'Validando crachá...'
                : 'Autenticando...'
              : 'Entrar no Sistema'}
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
