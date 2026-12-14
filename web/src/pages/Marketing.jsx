import { useState } from 'react';
import {
  Megaphone,
  Globe,
  Layers,
  Newspaper,
  Ticket,
  Mail,
  Loader2
} from 'lucide-react';
import { StageReveal } from '../components/common/StageReveal';
import {
  useMarketingSiteConfig,
  useMarketingPosts,
  useMarketingCoupons,
  useMarketingContacts
} from '../components/marketing/useMarketing';
import { MarketingSiteTab } from '../components/marketing/MarketingSiteTab';
import { MarketingSpacesTab } from '../components/marketing/MarketingSpacesTab';
import { MarketingPostsTab } from '../components/marketing/MarketingPostsTab';
import { MarketingCouponsTab } from '../components/marketing/MarketingCouponsTab';
import { MarketingContactsTab } from '../components/marketing/MarketingContactsTab';

const MARKETING_TABS = [
  { id: 'site', label: 'Site & Identidade', icon: Globe },
  { id: 'spaces', label: 'Espaços & Drinks', icon: Layers },
  { id: 'posts', label: 'Novidades & Blog', icon: Newspaper },
  { id: 'coupons', label: 'Cupons do Site', icon: Ticket },
  { id: 'contacts', label: 'Contato Geral', icon: Mail }
];

export function Marketing() {
  const [activeTab, setActiveTab] = useState('site');

  const siteConfigData = useMarketingSiteConfig();
  const postsData = useMarketingPosts();
  const couponsData = useMarketingCoupons();
  const contactsData = useMarketingContacts();

  const unreadContactsCount = contactsData.counts?.RECEIVED || 0;
  const publishedCouponsCount = couponsData.coupons.filter((c) => c.publishOnSite && c.isActive).length;

  return (
    <StageReveal className="pointer-events-auto w-[min(1360px,calc(100vw-24px))] md:w-[min(1360px,calc(100vw-64px))] h-full flex flex-col min-h-0">
      <div className="surface-glass-card rounded-3xl md:rounded-4xl flex-1 min-h-0 flex flex-col overflow-hidden shadow-2xl border border-solid-border-strong">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 px-6 py-4 border-b border-current/10 bg-current/5 shrink-0">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-accent/20 border border-accent/30 text-accent flex items-center justify-center shrink-0">
              <Megaphone size={20} />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg md:text-xl font-bold tracking-tight leading-tight truncate">
                Central de Marketing · ipanema-rio
              </h1>
              <p className="text-xs opacity-65 mt-0.5 truncate">
                CMS multilíngue (PT → EN / ES automático), blog, campanhas públicas e contatos
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            {MARKETING_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              const badgeCount =
                tab.id === 'contacts'
                  ? unreadContactsCount
                  : tab.id === 'coupons'
                    ? publishedCouponsCount
                    : tab.id === 'posts'
                      ? postsData.counts?.PUBLISHED || 0
                      : 0;

              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`h-10 px-3.5 rounded-xl text-xs font-bold flex items-center gap-2 shrink-0 border transition-all cursor-pointer ${
                    isActive
                      ? 'bg-accent text-white border-accent shadow-md'
                      : 'bg-solid-card/80 border-solid-border-strong text-ink-muted hover:text-ink'
                  }`}
                >
                  <Icon size={14} />
                  <span>{tab.label}</span>
                  {badgeCount > 0 && (
                    <span
                      className={`min-w-5 h-5 px-1.5 rounded-full text-[10px] font-black flex items-center justify-center tabular-nums ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : tab.id === 'contacts'
                            ? 'bg-accent text-white'
                            : 'bg-solid-panel text-ink-muted'
                      }`}
                    >
                      {badgeCount > 99 ? '99+' : badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 min-h-0 p-5 md:p-6 flex flex-col overflow-hidden">
          {activeTab === 'site' && (
            siteConfigData.isLoading ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-3">
                <Loader2 size={26} className="animate-spin text-accent" />
                <span className="text-xs font-semibold opacity-60">Carregando CMS do site...</span>
              </div>
            ) : (
              <MarketingSiteTab
                config={siteConfigData.config}
                livePreview={siteConfigData.livePreview}
                saveConfigMutation={siteConfigData.saveConfigMutation}
              />
            )
          )}

          {activeTab === 'spaces' && (
            siteConfigData.isLoading ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-3">
                <Loader2 size={26} className="animate-spin text-accent" />
                <span className="text-xs font-semibold opacity-60">Carregando espaços e drinks...</span>
              </div>
            ) : (
              <MarketingSpacesTab
                config={siteConfigData.config}
                saveConfigMutation={siteConfigData.saveConfigMutation}
              />
            )
          )}

          {activeTab === 'posts' && (
            <MarketingPostsTab postsData={postsData} coupons={couponsData.coupons} />
          )}

          {activeTab === 'coupons' && (
            <MarketingCouponsTab couponsData={couponsData} />
          )}

          {activeTab === 'contacts' && (
            <MarketingContactsTab contactsData={contactsData} />
          )}
        </div>
      </div>
    </StageReveal>
  );
}