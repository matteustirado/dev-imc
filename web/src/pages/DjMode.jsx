import { useState } from 'react';
import { Disc3, ListMusic, Radio, Sparkles, Clock } from 'lucide-react';
import { StageReveal } from '../components/common/StageReveal';
import { DjTracksTab } from '../components/dj/tracks/DjTracksTab';
import { DjPlaylistsTab } from '../components/dj/playlists/DjPlaylistsTab';

const DJ_TABS = [
  { id: 'tracks', label: 'Acervo', icon: Disc3, ready: true },
  { id: 'playlists', label: 'Playlists', icon: ListMusic, ready: true },
  { id: 'live', label: 'Mesa ao Vivo', icon: Radio, ready: false, stage: 'Etapa 6' },
  { id: 'suggestions', label: 'Sugestões', icon: Sparkles, ready: false, stage: 'Etapa 7' }
];

export function DjMode() {
  const [activeTab, setActiveTab] = useState('tracks');
  const currentTabMeta = DJ_TABS.find((t) => t.id === activeTab) || DJ_TABS[0];

  return (
    <StageReveal className="pointer-events-auto w-[min(1360px,calc(100vw-16px))] md:w-[min(1360px,calc(100vw-32px))] h-full flex flex-col gap-4 px-3 py-3 md:px-5 md:py-4 overflow-hidden">
      <div className="surface-glass rounded-3xl p-2.5 flex items-center justify-between gap-3 shrink-0 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-2">
          {DJ_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`h-10 px-4 rounded-2xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap border ${
                  isActive
                    ? 'bg-accent text-white border-accent shadow-md'
                    : 'bg-white/5 border-white/10 opacity-75 hover:opacity-100 hover:bg-white/10'
                }`}
              >
                <Icon size={15} />
                <span>{tab.label}</span>
                {!tab.ready && (
                  <span className="text-[9.5px] uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-black/25 opacity-80">
                    {tab.stage}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {activeTab === 'tracks' ? (
        <DjTracksTab />
      ) : activeTab === 'playlists' ? (
        <DjPlaylistsTab />
      ) : (
        <div className="flex-1 surface-glass rounded-3xl p-8 flex flex-col items-center justify-center text-center gap-3">
          <div className="w-14 h-14 rounded-2xl bg-accent/15 border border-accent/30 text-accent flex items-center justify-center">
            <Clock size={26} />
          </div>
          <h2 className="text-lg font-bold">{currentTabMeta.label}</h2>
          <p className="text-xs opacity-70 max-w-md">
            Módulo planejado para a <strong>{currentTabMeta.stage}</strong> da implantação do Modo DJ.
          </p>
        </div>
      )}
    </StageReveal>
  );
}
