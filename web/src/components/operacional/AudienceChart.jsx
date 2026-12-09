import { useState, useMemo } from 'react';
import { TrendingUp } from 'lucide-react';

const EMPTY_HOURS = Array.from({ length: 24 }, (_, h) => ({
  hour: `${String(h).padStart(2, '0')}h`,
  today: 0
}));

export function AudienceChart({ chartData = [], peak = null, currentCount = 0 }) {
  const [hoveredData, setHoveredData] = useState(null);

  const safeData = chartData.length === 24 ? chartData : EMPTY_HOURS;

  const maxY = useMemo(() => {
    const highest = Math.max(peak?.count || 0, ...safeData.map((d) => d.today || 0));
    if (highest <= 0) return 10;
    return Math.max(10, Math.ceil((highest * 1.25) / 10) * 10);
  }, [safeData, peak]);

  return (
    <div className="surface-glass-card rounded-4xl flex flex-col overflow-hidden relative group">
      <div className="flex-1 p-6 flex flex-col relative z-10">
        <div className="flex items-start justify-between w-full shrink-0">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">Público por Hora</h2>
            <p className="text-[13px] opacity-75 mt-1">Volume de clientes presentes no clube</p>
          </div>
          <span className="w-8 h-8 rounded-full icon-sky flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
            <TrendingUp size={14} strokeWidth={2.5} />
          </span>
        </div>

        <div className="flex-1 mt-5 mb-4 relative w-full h-full flex flex-col justify-end">
          <div className="absolute inset-0 w-full h-full pb-5 flex items-end justify-between px-0.5">
            {safeData.map((data, idx) => {
              const heightPercent = data.today > 0 ? Math.max(4, (data.today / maxY) * 100) : 0;
              return (
                <div
                  key={idx}
                  className="relative flex-1 flex flex-col justify-end items-center h-full group/bar cursor-default"
                  onMouseEnter={() => setHoveredData(data)}
                  onMouseLeave={() => setHoveredData(null)}
                >
                  <div className="absolute inset-0 bg-white/0 group-hover/bar:bg-white/5 transition-colors rounded-sm" />
                  <div
                    className="w-[65%] max-w-3 bg-sky-400/40 group-hover/bar:bg-sky-400 transition-all duration-300 rounded-t-sm z-10 group-hover/bar:shadow-[0_0_12px_rgba(56,189,248,0.6)]"
                    style={{ height: `${heightPercent}%` }}
                  />
                </div>
              );
            })}
          </div>

          <div className="absolute bottom-0 left-0 w-full flex justify-between text-[9px] font-bold opacity-40 px-2 pointer-events-none">
            <span>00h</span><span>04h</span><span>08h</span><span>12h</span><span>16h</span><span>20h</span><span>23h</span>
          </div>
        </div>

        <div className="flex items-center justify-between shrink-0 text-[12.5px] font-bold gap-2">
          <span className="opacity-70 transition-opacity truncate">
            {hoveredData
              ? `Público às ${hoveredData.hour} (${hoveredData.today} ${hoveredData.today === 1 ? 'cliente' : 'clientes'})`
              : peak && peak.count > 0
                ? `Pico atingido: ${peak.hour} (${peak.count} ${peak.count === 1 ? 'cliente' : 'clientes'})`
                : 'Sem movimentação registrada hoje'}
          </span>
          <span className="text-accent flex items-center gap-1.5 shrink-0 tabular-nums">
            <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
            {currentCount} {currentCount === 1 ? 'cliente' : 'clientes'} agora
          </span>
        </div>
      </div>
    </div>
  );
}