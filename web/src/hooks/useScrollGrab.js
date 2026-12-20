import { useEffect, useRef } from 'react';

const control = 'input, textarea, select, button, a, label, summary, [contenteditable], [data-no-drag="true"]';
const canScroll = (element, horizontal) => {
  if (!element) return false;
  const overflow = getComputedStyle(element)[horizontal ? 'overflowX' : 'overflowY'];
  const room = horizontal ? element.scrollWidth - element.clientWidth : element.scrollHeight - element.clientHeight;
  return /^(auto|scroll)$/.test(overflow) && room > 1;
};

export function useScrollGrab({ axis = 'y', inner, suppressWithoutOverflow = false } = {}) {
  const cleanup = useRef(null);
  const suppressClick = useRef(0);
  useEffect(() => () => cleanup.current?.(), []);

  return {
    'data-scroll-grab': axis,
    onPointerDown(event) {
      if (event.pointerType !== 'mouse' || event.button !== 0 || !event.isPrimary || event.defaultPrevented) return;
      suppressClick.current = 0;
      const root = event.currentTarget;
      const target = event.target;
      if (target.closest('[data-scroll-grab]') !== root) return;
      if (target.closest(control) && !target.closest('[data-grab-option]')) return;
      if (target.closest('.cursor-grab') && !target.closest('[data-grab-option]')) return;

      const horizontal = axis === 'x';
      const candidate = inner ? root.querySelector(inner) : null;
      const scroll = canScroll(candidate, horizontal) ? candidate : canScroll(root, horizontal) ? root : null;
      if (!scroll && !suppressWithoutOverflow) return;

      cleanup.current?.();
      const controller = new AbortController();
      const { signal } = controller;
      const pointerId = event.pointerId;
      const coordinate = horizontal ? 'clientX' : 'clientY';
      const offset = horizontal ? 'scrollLeft' : 'scrollTop';
      const start = event[coordinate];
      const { clientX: startX, clientY: startY } = event;
      const origin = scroll?.[offset] ?? 0;
      let dragging = false;

      function stop() {
        controller.abort();
        scroll?.removeAttribute('data-scroll-grabbing');
        if (dragging) suppressClick.current = performance.now() + 350;
        cleanup.current = null;
      }

      cleanup.current = stop;
      window.addEventListener('pointermove', (move) => {
        if (move.pointerId !== pointerId) return;
        if (!(move.buttons & 1)) return stop();
        const delta = move[coordinate] - start;
        if (!dragging && (suppressWithoutOverflow ? Math.hypot(move.clientX - startX, move.clientY - startY) : Math.abs(delta)) < 6) return;
        if (!dragging) {
          dragging = true;
          window.getSelection()?.removeAllRanges();
          scroll?.setAttribute('data-scroll-grabbing', '');
        }
        move.preventDefault();
        if (scroll) scroll[offset] = origin - delta;
      }, { passive: false, signal });
      const finish = (end) => { if (end.pointerId === pointerId) stop(); };
      window.addEventListener('pointerup', finish, { signal });
      window.addEventListener('pointercancel', finish, { signal });
      window.addEventListener('blur', stop, { signal });
    },
    onClickCapture(event) {
      if (!event.detail || performance.now() > suppressClick.current) return;
      suppressClick.current = 0;
      event.preventDefault();
      event.stopPropagation();
    }
  };
}
