import { createContext, useCallback, useContext, useLayoutEffect, useRef } from 'react';

export const WorkspaceSectionMotion = createContext(null);

const workspaceEasing = 'cubic-bezier(.22, .75, .2, 1)';

function animateWorkspaceSection(backdrop, panel, content, origin, closing) {
  const host = backdrop.parentElement;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (content) content.style.opacity = '1';
  if (reduce) return null;

  const bounds = panel.getBoundingClientRect();
  const anchored = origin?.width > 0 && origin?.height > 0 && bounds.width > 0 && bounds.height > 0;
  const current = getComputedStyle(panel);
  const resting = { transform: 'none', borderRadius: current.borderRadius, backgroundColor: current.backgroundColor, opacity: 1 };
  const condensed = anchored ? {
    transform: `translate(${origin.left + origin.width / 2 - bounds.left - bounds.width / 2}px, ${origin.top + origin.height / 2 - bounds.top - bounds.height / 2}px) scale(${origin.width / bounds.width}, ${origin.height / bounds.height})`,
    borderRadius: `${Math.min(96, 22 * bounds.width / origin.width)}px / ${Math.min(96, 22 * bounds.height / origin.height)}px`,
    backgroundColor: current.backgroundColor === 'rgba(0, 0, 0, 0)' ? 'var(--close-frame, var(--workspace-module-surface))' : current.backgroundColor,
    opacity: .94
  } : { ...resting, transform: 'scale(.986)', opacity: closing ? 0 : .78 };
  const duration = anchored ? (closing ? 410 : 490) : 175;

  if (anchored) host.dataset.morphPhase = closing ? 'closing' : 'opening';
  const geometry = panel.animate(closing ? [resting, condensed] : [condensed, resting], { duration, easing: workspaceEasing, fill: 'both' });
  const children = content && anchored ? content.animate(closing ? [{ opacity: 1 }, { opacity: 0, offset: .52 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 0, offset: .27 }, { opacity: 1 }], { duration, easing: workspaceEasing }) : null;
  const frame = getComputedStyle(backdrop);
  const background = { backgroundColor: frame.backgroundColor, backdropFilter: frame.backdropFilter };
  const clear = { backgroundColor: 'transparent', backdropFilter: 'blur(0px) saturate(100%)' };
  const veil = anchored ? backdrop.animate(closing ? [background, clear] : [clear, background], { duration, easing: workspaceEasing, fill: 'both' }) : null;

  return {
    finished: geometry.finished,
    cancel() {
      geometry.cancel();
      children?.cancel();
      veil?.cancel();
      if (anchored) delete host.dataset.morphPhase;
    }
  };
}

export function useSpatialMorph(originRect, onCloseCallback, options = {}) {
  const { isOverlay = false, verticalInset = 156, fluid = false } = options;

  const workspace = useContext(WorkspaceSectionMotion);
  const workspaceAnimation = useRef(null);
  const backdropRef = useRef(null);
  const modalRef = useRef(null);
  const contentRef = useRef(null);
  const isClosing = useRef(false);
  const hasMounted = useRef(false);
  const targetRectCache = useRef(null);
  const onCloseRef = useRef(onCloseCallback);
  onCloseRef.current = onCloseCallback;

  const triggerClose = useCallback(() => {
    if (isClosing.current || !modalRef.current) {
      if (!modalRef.current) onCloseRef.current();
      return;
    }
    isClosing.current = true;

    if (!isOverlay) {
      window.dispatchEvent(new Event('modalClosingStart'));
    }

    const el = modalRef.current;
    const contentEl = contentRef.current;
    const backdrop = backdropRef.current;
    if (workspace && backdrop?.parentElement?.matches('.workspace-module')) {
      workspaceAnimation.current?.cancel();
      const anchor = workspace.anchor?.isConnected ? workspace.anchor.getBoundingClientRect() : workspace.returnRect;
      const motion = animateWorkspaceSection(backdrop, el, contentEl, anchor, true);
      workspaceAnimation.current = motion;
      if (!motion) onCloseRef.current();
      else motion.finished.then(() => {
        onCloseRef.current();
      }, () => {});
      return;
    }

    const easing = 'cubic-bezier(0.32, 0.72, 0, 1)';

    if (originRect) {
      const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 600;

      if (backdropRef.current) {
        backdropRef.current.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, easing: 'ease-out', fill: 'forwards' });
      }

      if (contentEl) {
        contentEl.animate([
          { transform: 'translateY(0px)', opacity: 1 },
          { transform: 'translateY(36px)', opacity: 0 }
        ], { duration: 350, easing, fill: 'forwards' });
      }

      const currentRect = el.getBoundingClientRect();
      el.style.position = 'fixed';
      el.style.margin = '0';
      el.style.transform = 'none';

      const shrinkAnim = el.animate([
        {
          top: `${currentRect.top}px`,
          left: `${currentRect.left}px`,
          width: `${currentRect.width}px`,
          height: `${currentRect.height}px`,
          borderRadius: window.getComputedStyle(el).borderRadius
        },
        {
          top: `${originRect.top}px`,
          left: `${originRect.left}px`,
          width: `${originRect.width}px`,
          height: `${originRect.height}px`,
          borderRadius: '32px'
        }
      ], { duration, easing, fill: 'forwards' });

      shrinkAnim.onfinish = () => onCloseRef.current();
    } else {
      const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 200;

      if (backdropRef.current) {
        backdropRef.current.animate([{ opacity: 1 }, { opacity: 0 }], { duration, easing: 'ease-out', fill: 'forwards' });
      }

      const fadeOutAnim = el.animate([
        { opacity: 1, transform: 'scale(1)' },
        { opacity: 0, transform: 'scale(0.98)' }
      ], { duration, easing, fill: 'forwards' });

      fadeOutAnim.onfinish = () => onCloseRef.current();
    }
  }, [isOverlay, originRect, workspace]);

  useLayoutEffect(() => {
    if (!modalRef.current) return;
    const backdrop = backdropRef.current;
    if (workspace && backdrop?.parentElement?.matches('.workspace-module')) {
      const motion = animateWorkspaceSection(backdrop, modalRef.current, contentRef.current, workspace.openRect, false);
      workspaceAnimation.current = motion;
      motion?.finished.then(() => {
        if (workspaceAnimation.current === motion) {
          motion.cancel();
          workspaceAnimation.current = null;
        }
      }, () => {});
      return () => {
        workspaceAnimation.current?.cancel();
        workspaceAnimation.current = null;
      };
    }
    if (hasMounted.current) return;

    const el = modalRef.current;
    const contentEl = contentRef.current;
    hasMounted.current = true;

    if (verticalInset > 0) {
      el.style.maxHeight = `calc(100vh - ${verticalInset}px)`;
    }

    const easing = 'cubic-bezier(0.32, 0.72, 0, 1)';

    if (originRect) {
      const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 600;

      if (backdropRef.current) {
        backdropRef.current.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, easing: 'ease-out', fill: 'forwards' });
      }

      if (!targetRectCache.current) {
        targetRectCache.current = el.getBoundingClientRect();
      }
      const targetRect = targetRectCache.current;
      const targetRadius = window.getComputedStyle(el).borderRadius;

      el.style.position = 'fixed';
      el.style.margin = '0';

      const expandAnim = el.animate([
        {
          top: `${originRect.top}px`,
          left: `${originRect.left}px`,
          width: `${originRect.width}px`,
          height: `${originRect.height}px`,
          borderRadius: '32px'
        },
        {
          top: `${targetRect.top}px`,
          left: `${targetRect.left}px`,
          width: `${targetRect.width}px`,
          height: `${targetRect.height}px`,
          borderRadius: targetRadius
        }
      ], { duration, easing, fill: 'forwards' });

      expandAnim.onfinish = () => {
        if (fluid) {
          el.style.position = '';
          el.style.margin = '';
          expandAnim.cancel();
          if (contentEl) contentEl.style.opacity = '1';
          return;
        }
        el.style.position = 'fixed';
        el.style.margin = '0';
        el.style.top = `${targetRect.top}px`;
        el.style.left = `${targetRect.left}px`;
        el.style.width = `${targetRect.width}px`;
        el.style.height = `${targetRect.height}px`;
        el.style.borderRadius = targetRadius;
      };

      if (contentEl) {
        contentEl.animate([
          { opacity: 0, clipPath: 'inset(100% 0% 0% 0%)', transform: 'translateY(42px)' },
          { opacity: 1, clipPath: 'inset(0% 0% 0% 0%)', transform: 'translateY(0px)' }
        ], { duration, easing, fill: 'forwards' }).onfinish = () => {
          contentEl.style.opacity = '1';
          contentEl.style.clipPath = 'none';
        };
      }
    } else {
      if (backdropRef.current) {
        backdropRef.current.style.opacity = '1';
      }
      el.style.opacity = '1';
      el.style.transform = 'none';

      if (contentEl) {
        contentEl.animate([
          { opacity: 0, transform: 'translateY(10px)' },
          { opacity: 1, transform: 'translateY(0px)' }
        ], { duration: 250, easing: 'ease-out', fill: 'forwards' }).onfinish = () => {
          contentEl.style.opacity = '1';
          contentEl.style.transform = 'none';
        };
      }
    }
  }, [originRect, verticalInset, fluid, workspace]);

  useLayoutEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key !== 'Escape' && e.key !== 'Esc') return;
      if (isOverlay) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        triggerClose();
      } else if (!e.defaultPrevented) {
        triggerClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown, isOverlay);
    return () => window.removeEventListener('keydown', handleKeyDown, isOverlay);
  }, [isOverlay, triggerClose]);

  return { backdropRef, modalRef, contentRef, triggerClose };
}