import { useRef, useEffect } from 'react';
import { ArrowUpRight, ChevronRight, Lock } from 'lucide-react';

export function SpatialCarousel({ modules, onOpenModal }) {
  const trackRef = useRef(null);
  const containerRef = useRef(null);

  const dragState = useRef({
    active: false,
    startX: 0,
    startScroll: 0,
    lastX: 0,
    lastTime: 0,
    velocity: 0,
    hasDragged: false
  });

  const infiniteModules = [...modules, ...modules, ...modules, ...modules, ...modules];
  const baseCount = modules.length;

  useEffect(() => {
    const track = trackRef.current;
    const container = containerRef.current;
    if (!track || !container) return;

    let rafId = null;
    let isResetting = false;
    let snapTimer = null;

    const getStepWidth = () => {
      const cards = track.querySelectorAll('.sector-card-glass');
      if (cards.length >= 2) return cards[1].offsetLeft - cards[0].offsetLeft;
      return 290;
    };

    const snapCarousel = (overrideTarget = null) => {
      if (dragState.current.active) return;

      const step = getStepWidth();
      const loopWidth = baseCount * step;
      if (step <= 0) return;

      let target = overrideTarget !== null ? overrideTarget : Math.round(track.scrollLeft / step) * step;

      if (target >= loopWidth * 3) {
        track.scrollLeft -= loopWidth;
        target -= loopWidth;
      } else if (target <= loopWidth) {
        track.scrollLeft += loopWidth;
        target += loopWidth;
      }

      track.scrollTo({ left: target, behavior: 'smooth' });
    };

    const initScroll = () => {
      track.scrollLeft = baseCount * getStepWidth() * 2;
      updateVisuals();
    };

    const updateVisuals = () => {
      if (isResetting) return;

      const loopWidth = baseCount * getStepWidth();
      if (loopWidth <= 0) return;

      if (track.scrollLeft >= loopWidth * 3) {
        isResetting = true;
        track.scrollLeft -= loopWidth;
        isResetting = false;
      } else if (track.scrollLeft <= loopWidth) {
        isResetting = true;
        track.scrollLeft += loopWidth;
        isResetting = false;
      }

      const containerRect = container.getBoundingClientRect();
      const safeLeft = containerRect.left;
      const safeRight = containerRect.right - 28;
      const edgeBlur = containerRect.width < 960 ? 6 : 9;

      const cards = track.querySelectorAll('.sector-card-glass');
      cards.forEach((card) => {
        const rect = card.getBoundingClientRect();
        const cardLeft = rect.left;
        const width = rect.width;
        const cardRight = cardLeft + width;

        const overlap = Math.max(0, Math.min(cardRight, safeRight) - Math.max(cardLeft, safeLeft));
        const visibleRatio = Math.max(0, Math.min(1, overlap / width));

        if (visibleRatio >= 0.95) {
          card.style.opacity = '1';
          card.style.filter = 'none';
          card.style.transform = 'translateY(0) scale(1)';
          card.style.pointerEvents = 'auto';
        } else {
          const isLeftEdge = cardLeft < safeLeft;
          const t = Math.max(0, Math.min(1, 1 - visibleRatio / 0.96));
          const eased = t * t * (3 - 2 * t);

          let opacity, blur, scale;

          if (isLeftEdge) {
            opacity = Math.max(0, 1 - eased);
            blur = eased * 10;
            scale = 1 - eased * 0.08;
          } else {
            if (cardLeft >= safeRight + width * 0.45) {
              opacity = 0;
              blur = 10;
              scale = 0.94;
            } else {
              opacity = Math.max(0, 1 - eased * 0.42);
              blur = eased * edgeBlur;
              scale = 1 - eased * 0.035;
            }
          }

          card.style.opacity = opacity.toFixed(3);
          card.style.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : 'none';
          card.style.transform = scale < 0.999 ? `translateY(0) scale(${scale.toFixed(3)})` : 'translateY(0) scale(1)';
          card.style.pointerEvents = opacity <= 0.05 ? 'none' : 'auto';
        }
      });
    };

    const onScroll = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(updateVisuals);

      clearTimeout(snapTimer);
      if (!dragState.current.active) {
        snapTimer = setTimeout(() => snapCarousel(), 150);
      }
    };

    const initTimer = setTimeout(initScroll, 50);

    track.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);

    const onPointerDown = (e) => {
      if (e.pointerType === 'touch' || e.button !== 0) return;

      clearTimeout(snapTimer);
      dragState.current.active = true;
      dragState.current.hasDragged = false;
      dragState.current.startX = e.clientX;
      dragState.current.startScroll = track.scrollLeft;

      dragState.current.lastX = e.clientX;
      dragState.current.lastTime = performance.now();
      dragState.current.velocity = 0;

      track.classList.add('cursor-grabbing');
    };

    const onPointerMove = (e) => {
      if (!dragState.current.active) return;
      e.preventDefault();

      const currentX = e.clientX;
      const dx = currentX - dragState.current.startX;

      if (Math.abs(dx) > 5) {
        dragState.current.hasDragged = true;
      }

      track.scrollLeft = dragState.current.startScroll - dx;

      const now = performance.now();
      const dt = now - dragState.current.lastTime;
      if (dt > 0) {
        dragState.current.velocity = (currentX - dragState.current.lastX) / dt;
        dragState.current.lastX = currentX;
        dragState.current.lastTime = now;
      }
    };

    const onPointerUp = () => {
      if (!dragState.current.active) return;
      dragState.current.active = false;
      track.classList.remove('cursor-grabbing');

      const step = getStepWidth();
      let targetScroll = track.scrollLeft;

      if (Math.abs(dragState.current.velocity) > 0.5) {
        targetScroll -= dragState.current.velocity * step * 0.6;
      }

      const finalTarget = Math.round(targetScroll / step) * step;
      snapCarousel(finalTarget);
    };

    track.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    return () => {
      track.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      track.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      if (rafId) cancelAnimationFrame(rafId);
      clearTimeout(snapTimer);
      clearTimeout(initTimer);
    };
  }, [baseCount]);

  const handleNext = () => {
    const track = trackRef.current;
    const [first, second] = track?.querySelectorAll('.sector-card-glass') || [];
    if (!second) return;
    const step = second.offsetLeft - first.offsetLeft;
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
    track.scrollTo({ left: (Math.round(track.scrollLeft / step) + 1) * step, behavior });
  };

  const handleCardClick = (e, mod) => {
    if (dragState.current.hasDragged) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }

    if (mod.active) {
      onOpenModal(mod.id, e);
    }
  };

  return (
    <div ref={containerRef} className="workspace-spatial-carousel w-full relative mt-1 md:mt-2 shrink-0" role="region" aria-label="Módulos do sistema">
      <button type="button" aria-label="Próximo módulo" onClick={handleNext}
        className="workspace-spatial-next absolute right-3 md:right-4 top-1/2 -translate-y-1/2 z-20 w-9 h-9 md:w-10 md:h-10 rounded-full surface-glass flex items-center justify-center cursor-pointer">
        <ChevronRight size={18} aria-hidden="true" />
      </button>

      <div
        ref={trackRef}
        className="workspace-spatial-track w-full flex gap-4 md:gap-5 overflow-x-auto pb-4 md:pb-6 pt-2 no-scrollbar select-none"
        style={{ scrollBehavior: 'auto', WebkitOverflowScrolling: 'touch' }}
      >
        {infiniteModules.map((mod, index) => {
          const copyIndex = baseCount > 0 ? Math.floor(index / baseCount) : 0;
          const isClone = copyIndex !== 2;
          const TitleTag = isClone ? 'span' : 'h2';

          return (
            <button
              key={`${mod.id}-${index}`}
              data-tutorial-zone={"module-"+mod.id}
              type="button"
              aria-hidden={isClone ? 'true' : undefined}
              tabIndex={isClone ? -1 : undefined}
              onClickCapture={(e) => handleCardClick(e, mod)}
              className={`sector-card-glass surface-glass w-60 sm:w-67.5 shrink-0 h-36 sm:h-40 rounded-3xl p-5 flex flex-col justify-between text-left transition-transform duration-300 ${
                mod.active
                  ? 'cursor-pointer hover:-translate-y-1'
                  : 'cursor-not-allowed opacity-60'
              }`}
              style={{ willChange: 'transform, opacity, filter' }}
            >
              <div className="flex items-start justify-between gap-2 pointer-events-none">
                <div className="min-w-0">
                  <TitleTag className="block text-base sm:text-lg font-bold tracking-tight leading-snug">{mod.title}</TitleTag>
                  <p className="text-[12px] font-medium opacity-60 mt-0.5 leading-snug">{mod.desc}</p>
                </div>
                {mod.active ? (
                  <span className="w-7 h-7 rounded-full bg-current/10 flex items-center justify-center shrink-0">
                    <ArrowUpRight size={14} />
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full bg-red-500/15 border border-red-500/30 text-red-500 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1 shrink-0">
                    <Lock size={9} /> Manut.
                  </span>
                )}
              </div>

              <div className="flex items-end justify-between mt-auto pointer-events-none">
                <div className="flex flex-col">
                  <span className="text-[10px] font-semibold opacity-50 uppercase tracking-wider">Acesso</span>
                  <span className="text-[12px] font-semibold">{mod.active ? 'Liberado' : 'Bloqueado temporariamente'}</span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}