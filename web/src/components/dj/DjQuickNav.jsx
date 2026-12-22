import { Disc3, ListMusic, Sparkles } from 'lucide-react';
import { QuickNavBar } from '../dashboard/QuickNavBar';

const DJ_NAV_ITEMS = [
  { id: 'tracks', label: 'Acervo', icon: Disc3 },
  { id: 'playlists', label: 'Playlists', icon: ListMusic },
  { id: 'suggestions', label: 'Sugestões', icon: Sparkles }
];

export function DjQuickNav({ activeModule, onSwitch, newSuggestionsCount = 0 }) {
  const modules = DJ_NAV_ITEMS.map((item) => item.id === 'suggestions' ? { ...item, badge: newSuggestionsCount, badgeDescription: 'sugestões novas' } : item);
  return <QuickNavBar activeGroup={activeModule ? 'dj' : null} activeModule={activeModule} modules={modules} onSwitch={onSwitch} showPresence={false} />;
}
