import { useState, useMemo } from 'react';

const EMPTY_HOURS = Array.from({ length: 24 }, (_, h) => ({
  hour: `${String(h).padStart(2, '0')}h`,
  today: null,
  kind: 'unknown'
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
    <div className="operational-panel operational-chart surface-glass-card">
      <div className="operational-chart-content">
        <div className="operational-panel-header">
          <div>
            <h2 >Público por Hora</h2>
            <p >Média de presença</p>
          </div>
          <div className="operational-chart-key" aria-label="Legenda">
            <span><i aria-hidden="true" />Real</span>
            <span><i aria-hidden="true" data-kind="forecast" />Previsão</span>
          </div>
        </div>

        <div className="operational-chart-area">
          <div className="operational-chart-columns">
            {safeData.map((data, idx) => {
              const heightPercent = data.today > 0 ? Math.max(4, (data.today / maxY) * 100) : 0;
              return (
                <div
                  key={idx}
                  className="relative flex-1 flex flex-col justify-end items-center h-full group/bar cursor-default"
                  onMouseEnter={() => setHoveredData(data)}
                  onMouseLeave={() => setHoveredData(null)}
                  onClick={() => setHoveredData(data)}
                >
                  <div className="operational-chart-hover" />
                  <div
                    className="operational-chart-bar"
                    data-kind={data.kind}
                    style={{ height: `${heightPercent}%` }}
                  />
                </div>
              );
            })}
          </div>

          <div className="operational-chart-labels">
            {[0, 4, 8, 12, 16, 20, 23].map((index) => <span key={index}>{safeData[index].hour}</span>)}
          </div>
        </div>

        <div className="operational-chart-footer">
          <span className="operational-chart-peak">
            {hoveredData
              ? hoveredData.kind === 'unknown'
                ? `${hoveredData.hour}: sem histórico`
                : hoveredData.kind === 'forecast'
                  ? `Previsão ${hoveredData.hour}: ${hoveredData.today.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} · ${hoveredData.source === 'lastWeek' ? 'semana passada' : 'ontem'}`
                  : `Média ${hoveredData.hour}: ${hoveredData.today.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}`
              : peak && peak.count > 0
                ? `Pico atingido: ${peak.hour} (${peak.count} ${peak.count === 1 ? 'cliente' : 'clientes'})`
                : 'Sem presença registrada hoje'}
          </span>
          <span className="operational-chart-now">
            <span className="operational-chart-dot" />
            {currentCount} {currentCount === 1 ? 'cliente' : 'clientes'} agora
          </span>
        </div>
      </div>
    </div>
  );
}