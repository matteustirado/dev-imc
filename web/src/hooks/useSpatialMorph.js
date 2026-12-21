import { useLayoutEffect, useRef, useCallback } from 'react';

export function useSpatialMorph(originRect, onCloseCallback, options = {}) {
  const { isOverlay = false, verticalInset = 156, fluid = false } = options;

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
  }, [isOverlay, originRect]);

  useLayoutEffect(() => {
    if (!modalRef.current || hasMounted.current) return;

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
  }, [originRect, verticalInset, fluid]);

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