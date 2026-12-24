import { Sliders, Share2, MapPin, ShieldCheck, Wine, CalendarDays, Newspaper, Ticket, Mail } from 'lucide-react';
import { QuickNavBar } from '../dashboard/QuickNavBar';

const SITE_MODULES = [
  { id: 'hero', label: 'Hero & Lotação', icon: Sliders },
  { id: 'social', label: 'Redes Sociais', icon: Share2 },
  { id: 'location', label: 'Localização', icon: MapPin },
  { id: 'legal', label: 'Privacidade & Cookies', icon: ShieldCheck }
];

function SpaceNumber({ number, size = 19, strokeWidth = 1.9, ...props }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" {...props}>
    {number === 1 ? <path d="M9 7l3-3v16m-4 0h8" /> : <path d="M7 8a5 5 0 1 1 9 3L7 20h10" />}
  </svg>;
}

const SpaceOne = (props) => <SpaceNumber number={1} {...props} />;
const SpaceTwo = (props) => <SpaceNumber number={2} {...props} />;

const SPACE_MODULES = [
  { id: 'space-1', label: 'Espaço 1', icon: SpaceOne },
  { id: 'space-2', label: 'Espaço 2', icon: SpaceTwo },
  { id: 'programming', label: 'Programação', icon: CalendarDays },
  { id: 'drinks', label: 'Nossos Drinks', icon: Wine }
];

export function getMarketingNavigation(modal, unreadContacts = 0) {
  if (!modal) return null;
  if (modal.id === 'site') {
    return { group: 'marketing-site', selected: modal.initialSubTab || 'hero', modules: SITE_MODULES };
  }
  if (modal.id === 'spaces') {
    return { group: 'marketing-spaces', selected: modal.initialSpaceId || 'space-1', modules: SPACE_MODULES };
  }
  return {
    group: 'marketing-communication',
    selected: modal.id,
    modules: [
      { id: 'posts', label: 'Novidades & Blog', icon: Newspaper },
      { id: 'coupons', label: 'Cupons do Site', icon: Ticket },
      { id: 'contacts', label: 'Contato Geral', icon: Mail, badge: unreadContacts }
    ]
  };
}

export function MarketingQuickNav({ navigation, onSwitch }) {
  return <QuickNavBar activeGroup={navigation?.group} activeModule={navigation?.selected} modules={navigation?.modules} onSwitch={onSwitch} showPresence={navigation?.group === 'marketing-site'} />;
}