import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Check, MapPin } from 'lucide-react';
import { getTutorialContent } from './catalog';
import { getCardTutorial } from './cardCatalog';
import { cardRoot } from './useCardTutorialTarget';
import './tutorials.css';

const alternatives = {
  'op-overview': '.operational-actions-panel, .operational-lockers',
  'op-fechamento': '[data-tutorial-zone="op-fechamento"], .open-shift-card, .operational-actions-panel',
  'admin-operations': '.workspace-desktop-operations, .workspace-operations, [data-tutorial-zone="op-fechamento"]',
  'admin-modules': '.workspace-desktop-carousel, .workspace-tools',
  'module-armarios': '.workspace-desktop-carousel, .workspace-tools',
  'module-relatorios': '.workspace-desktop-carousel, .workspace-tools',
  'module-sistemas': '.workspace-desktop-carousel, .workspace-tools',
  'module-clients': '.workspace-desktop-carousel, .workspace-tools',
  'marketing-overview': '.marketing-card-grid',
  'compras-overview': '.workspace-procurement .workspace-operations',
  'people-lower': '.workspace-desktop-carousel, .workspace-tools',
  'bar-item': '.terminal-scroll',
  'bar-controls': '.terminal-root header',
  'bar-footer': '.terminal-root footer',
    'rh-ponto': '.employee-portal-host [data-tutorial-zone="nav-ponto"], .employee-portal-window, [data-tutorial-zone="staff-rh"]',
  'rh-escala': '.employee-portal-host [data-tutorial-zone="nav-escala"], .employee-portal-window, [data-tutorial-zone="staff-rh"]',
  'rh-solicitacoes': '.employee-portal-host [data-tutorial-zone="nav-solicitacoes"], .employee-portal-window, [data-tutorial-zone="staff-rh"]',
  'shell-profile': '[aria-label="Configurações Pessoais"], [data-tutorial-zone="shell-profile"]',
  'shell-mode': '.workspace-header-right',
  'shell-notifications': '[title="Notificações"]',
  'shell-communication': '.workspace-footer, .terminal-root footer, .employee-portal-window',
  'dj-live': '.dj-live-grid',
  'dj-overview': '.dj-card-grid',
  'dev-maintenance': '[data-tutorial-zone="dev-qa"]',
  'dev-monitoring': '[data-tutorial-zone="dev-monitor"]'
};

export function visibleAnchor(zone, root = document, selector = null) {
  const candidates = [...root.querySelectorAll('[data-tutorial-zone="' + zone + '"]')];
  if (selector) {
    if(root instanceof Element && root.matches(selector)) candidates.push(root);
    candidates.push(...root.querySelectorAll(selector));
    if (!candidates.length && selector.startsWith('.workspace-quicknav')) candidates.push(...document.querySelectorAll('.workspace-quicknav'));
  }
  const fallback = selector ? null : alternatives[zone];
  if (fallback) candidates.push(...root.querySelectorAll(fallback));
  for (const element of candidates) {
    if (element.closest('[aria-hidden="true"]')) continue;
    const style = getComputedStyle(element);
    if (style.visibility !== 'visible' || style.display === 'none' || Number(style.opacity) < .1) continue;
    const bounds = element.getBoundingClientRect();
    let left = Math.max(0, bounds.left), top = Math.max(0, bounds.top);
    let right = Math.min(window.innerWidth, bounds.right), bottom = Math.min(window.innerHeight, bounds.bottom);
    for (let parent = element.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
      const parentStyle = getComputedStyle(parent);
      if (parentStyle.visibility !== 'visible' || Number(parentStyle.opacity) < .1) { right = left; break; }
      const box = parent.getBoundingClientRect();
      if (/(auto|scroll|hidden|clip)/.test(parentStyle.overflowX)) { left = Math.max(left, box.left); right = Math.min(right, box.right); }
      if (/(auto|scroll|hidden|clip)/.test(parentStyle.overflowY)) { top = Math.max(top, box.top); bottom = Math.min(bottom, box.bottom); }
    }
    if (right - left > 22 && bottom - top > 22 && (right-left)*(bottom-top) > bounds.width*bounds.height*.22) {
      return { left: Math.round(Math.max(3,left-5)), top: Math.round(Math.max(3,top-5)), right: Math.round(Math.min(window.innerWidth-3,right+5)), bottom: Math.round(Math.min(window.innerHeight-3,bottom+5)) };
    }
  }
  return null;
}

export function TutorialDialog({ mode, role, manual, preview, onFinish }) {
  const card = getCardTutorial(mode);
  const content = card || getTutorialContent(mode, role);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState(null);
  const root = useRef(null);
  const panel = useRef(null);
  const nextButton = useRef(null);
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;
  const titleId = useId(), descId = useId();
  const step = content?.steps[index];
  const last = content && index === content.steps.length - 1;

  useLayoutEffect(() => {
    const element = root.current;
    if (!element) return;
    const previous = document.activeElement;
    const siblings = [...element.parentElement.children].filter(node => node !== element && !node.inert);
    siblings.forEach(node => { node.inert = true; });
    nextButton.current?.focus({ preventScroll: true });
    return () => {
      siblings.forEach(node => { node.inert = false; });
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    if (!step) return;
    const measure = () => {
      const scope = card ? cardRoot(card.target) : document;
      const target = preview || !scope ? null : visibleAnchor(step.zone, scope, card ? step.selector : null);
      setRect(old => JSON.stringify(old) === JSON.stringify(target) ? old : target);
    };
    measure();
    const timer = window.setInterval(measure, 200);
    window.addEventListener('resize', measure);
    document.addEventListener('scroll', measure, true);
    return () => { clearInterval(timer); window.removeEventListener('resize', measure); document.removeEventListener('scroll', measure, true); };
  }, [step]);

  useEffect(() => {
    const keydown = event => {
      if (event.key === 'Escape') {
        event.preventDefault(); event.stopImmediatePropagation(); finishRef.current('SKIPPED'); return;
      }
      if (event.key === 'ArrowRight' && index < content.steps.length - 1) {
        event.preventDefault(); event.stopImmediatePropagation(); setIndex(i => i + 1);
      } else if (event.key === 'ArrowLeft' && index > 0) {
        event.preventDefault(); event.stopImmediatePropagation(); setIndex(i => i - 1);
      } else if (event.key === 'Tab') {
        event.stopImmediatePropagation();
        const buttons = [...panel.current.querySelectorAll('button:not(:disabled)')];
        const current = document.activeElement;
        if (!buttons.includes(current) || (event.shiftKey ? current === buttons[0] : current === buttons.at(-1))) {
          event.preventDefault(); (event.shiftKey ? buttons.at(-1) : buttons[0])?.focus();
        }
      }
    };
    window.addEventListener('keydown', keydown, true);
    return () => window.removeEventListener('keydown', keydown, true);
  }, [index, content?.steps.length]);

  if (!step) return null;
  const placement = rect ? (window.innerWidth >= 768 && rect.right < window.innerWidth - 410 ? 'right'
    : window.innerWidth >= 768 && rect.left > 410 ? 'left'
    : (window.innerHeight - rect.bottom < rect.top ? 'top' : 'bottom')) : 'center';
  const spotlight = rect ? { left: rect.left, top: rect.top, width: rect.right - rect.left, height: rect.bottom - rect.top } : null;
  return <div ref={root} className="tutorial-overlay operation-viewport" data-placement={placement}>
    {spotlight ? <div className="tutorial-spotlight" style={spotlight} aria-hidden="true" /> : <div className="tutorial-dim" aria-hidden="true" />}
    <section ref={panel} className="tutorial-panel" role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descId}>
      <header className="tutorial-head"><span className="tutorial-icon"><BookOpen size={20} aria-hidden="true" /></span><div><strong>{content.label}</strong><small>{manual ? 'Revisão do tutorial' : 'Primeiro acesso'}</small></div><span className="tutorial-step">{index + 1}/{content.steps.length}</span></header>
      <div className="tutorial-progress" role="progressbar" aria-label="Progresso do tutorial" aria-valuemin={0} aria-valuemax={content.steps.length} aria-valuenow={index + 1}><span style={{width: ((index + 1) / content.steps.length * 100) + '%'}} /></div>
      <div className="tutorial-copy" aria-live="polite"><h2 id={titleId}>{step.title}</h2><p id={descId}>{step.text}</p><div className="tutorial-location"><MapPin size={15} aria-hidden="true" /><span>{step.location}</span></div>{!rect && <small className="tutorial-location">{preview?'Prévia de leitura: nenhum progresso será alterado.':'Esta área aparece conforme os dados e a etapa da operação. Não é necessário abrir um registro real para concluir o tutorial.'}</small>}</div>
      <footer className="tutorial-actions">
        <button type="button" className="tutorial-skip" onClick={() => onFinish('SKIPPED')}>Pular</button>
        <div>
          <button type="button" className="voucher-secondary" disabled={index === 0} onClick={() => setIndex(i => i - 1)}><ArrowLeft size={15} /> Voltar</button>
          <button ref={nextButton} type="button" className="btn-primary" onClick={() => last ? onFinish('COMPLETED') : setIndex(i => i + 1)}>{last ? <>Concluir <Check size={17} /></> : <>Próximo <ArrowRight size={17} /></>}</button>
        </div>
      </footer>
    </section>
  </div>;
}
