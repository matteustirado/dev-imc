import { useEffect, useState } from 'react';
import { CARD_TUTORIALS, cardKeyForTarget } from './cardCatalog';

const explicit = target => Array.from(document.querySelectorAll('[data-tutorial-card]')).find(el => el.dataset.tutorialCard === target && (el.getClientRects().length || el.querySelector('[role=dialog]')?.getClientRects().length));
export function cardRoot(target) {
  if (!target) return null;
  const marked = explicit(target);
  if (marked) return marked.closest(".close-viewport, .terminal-root, .employee-portal-host") || marked;
  const module = Array.from(document.querySelectorAll('[data-module]')).find(el => el.dataset.module === target && el.hasAttribute('data-open'));
  if (module) return module;
  if (target === 'pdv') return document.querySelector('[data-tutorial-zone="op-pdv"]');
  if (target === 'dj-live') return document.querySelector('.dj-deck-column');
  if (target === 'dj-intervention') return document.querySelector('.dj-intervention-card');
  if (target === 'dj-queue') return document.querySelector('.dj-queue-column');
  if (target === 'notifications') return document.getElementById('workspace-notifications');
  return null;
}

export function useCardTutorialTarget({ready,view,globalModal,notifications}) {
  const [card,setCard] = useState(null);
  useEffect(() => {
    if (!ready) { setCard(null); return; }

    const read = () => {

      let target = null;
      if (notifications) target = 'notifications';
      else if (globalModal && globalModal !== 'my-rh') {
        if (['history','chat','settings'].includes(globalModal)) target = globalModal;
      } else if (globalModal === 'my-rh') {
        target = document.querySelector('.employee-portal-host[data-tutorial-card]')?.dataset.tutorialCard;
      } else {
        const opened = Array.from(document.querySelectorAll('[data-module][data-open]')).filter(el=>el.dataset.module !== 'meu-rh').at(-1);
        target = opened?.dataset.module;
        if (target === 'fechamento') target = opened.querySelector('[data-tutorial-card]')?.dataset.tutorialCard || target;
        if (!target) {
          const shift = explicit('open');
          if (shift && ['admin','operacional'].includes(view)) target = 'open';
          else if (['bar_prep','bar_soft'].includes(view)) target = explicit(view === 'bar_prep' ? 'bar-prep-order' : 'bar-soft-order')?.dataset.tutorialCard;
        }
      }
      const key = cardKeyForTarget(target);
      setCard(key || null);
    };

    read();
    const observer = new MutationObserver(read);
    observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['data-module','data-open','data-tutorial-card']});
    return () => { observer.disconnect(); };
  }, [ready,view,globalModal,notifications]);
  return card && CARD_TUTORIALS[card] ? card : null;
}
