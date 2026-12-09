import { Wifi, WifiOff } from 'lucide-react';
import { useConnectionStore } from '../../store/connectionStore';

export function ConnectionGuardian() {
  const isConnected = useConnectionStore((state) => state.isConnected);

  return (
    <div className={`fixed bottom-4 right-4 px-3 py-1.5 rounded-full flex items-center gap-2 text-xs font-medium backdrop-blur-md transition-all z-50 ${
      isConnected ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-red-500/20 text-red-400 border border-red-500/30'
    }`}>
      {isConnected ? <Wifi size={14} /> : <WifiOff size={14} className="animate-pulse" />}
      {isConnected ? 'Online' : 'Reconectando...'}
    </div>
  );
}