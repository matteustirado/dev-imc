import { useRef, useCallback } from 'react';

const INTERACTIVE_SELECTOR = 'input, textarea, select, button, a, label, [data-no-drag="true"]';

export function useDragToScroll(axis = 'y') {
  const scrollRef = useRef(null);
  const stateRef = useRef({
    active: false,
    hasDragged: false,
    startX: 0,
    startY: 0,
    scrollLeft: 0,
    scrollTop: 0
  });

  const handlePointerDown = useCallback(
    (e) => {
      if (e.pointerType === 'touch' || e.button !== 0) return;
      if (e.target.closest(INTERACTIVE_SELECTOR)) return;

      const el = scrollRef.current;
      if (!el) return;

      stateRef.current = {
        active: true,
        hasDragged: false,
        startX: e.clientX,
        startY: e.clientY,
        scrollLeft: el.scrollLeft,
        scrollTop: el.scrollTop
      };

      el.style.cursor = 'grabbing';

      const handlePointerMove = (moveEvent) => {
        const current = stateRef.current;
        if (!current.active || !scrollRef.current) return;

        const dx = moveEvent.clientX - current.startX;
        const dy = moveEvent.clientY - current.startY;

        if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
          current.hasDragged = true;
        }

        if (current.hasDragged) {
          moveEvent.preventDefault();
          if (axis === 'x' || axis === 'both') {
            scrollRef.current.scrollLeft = current.scrollLeft - dx * 1.25;
          }
          if (axis === 'y' || axis === 'both') {
            scrollRef.current.scrollTop = current.scrollTop - dy * 1.25;
          }
        }
      };

      const handlePointerUp = () => {
        stateRef.current.active = false;
        if (scrollRef.current) {
          scrollRef.current.style.cursor = 'grab';
        }
        window.removeEventListener('pointermove', handlePointerMove);
        window.removeEventListener('pointerup', handlePointerUp);
        window.removeEventListener('pointercancel', handlePointerUp);

        if (stateRef.current.hasDragged) {
          setTimeout(() => {
            stateRef.current.hasDragged = false;
          }, 0);
        }
      };

      window.addEventListener('pointermove', handlePointerMove, { passive: false });
      window.addEventListener('pointerup', handlePointerUp);
      window.addEventListener('pointercancel', handlePointerUp);
    },
    [axis]
  );

  const handleClickCapture = useCallback((e) => {
    if (stateRef.current.hasDragged) {
      e.preventDefault();
      e.stopPropagation();
      stateRef.current.hasDragged = false;
    }
  }, []);

  return {
    ref: scrollRef,
    dragProps: {
      ref: scrollRef,
      onPointerDown: handlePointerDown,
      onClickCapture: handleClickCapture
    }
  };
}