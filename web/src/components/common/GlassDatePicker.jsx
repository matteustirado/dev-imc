import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';

const todayInBrazil = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const dateKey = (date) => date.toISOString().slice(0, 10);
const fromKey = (value) => new Date(value + 'T12:00:00Z');
const dateLabel = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' });
const fullDate = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', dateStyle: 'full' });
const monthLabel = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', month: 'long', year: 'numeric' });
const week = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

function dayOfMonth(date, offset = 0, day = 1) {
  const next = new Date(date);
  next.setUTCDate(1);
  next.setUTCMonth(next.getUTCMonth() + offset);
  next.setUTCDate(day);
  return next;
}

function findCalendarScroller(anchor) {
  for (let ancestor = anchor.parentElement; ancestor; ancestor = ancestor.parentElement) {
    if (/^(auto|scroll)$/.test(getComputedStyle(ancestor).overflowY)) return ancestor;
  }
  return document.scrollingElement;
}

function moveMonth(date, offset) {
  const lastDay = dayOfMonth(date, offset + 1, 0).getUTCDate();
  return dayOfMonth(date, offset, Math.min(date.getUTCDate(), lastDay));
}

export function GlassDatePicker({ label, value, onChange, required = false, disabled = false }) {
  const id = useId();
  const trigger = useRef(null);
  const field = useRef(null);
  const panel = useRef(null);
  const [open, setOpen] = useState(false);
  const floating = typeof HTMLElement !== 'undefined' && typeof HTMLElement.prototype.showPopover === 'function';
  const today = todayInBrazil();
  const selected = value && !Number.isNaN(fromKey(value).getTime()) ? value : '';
  const [cursor, setCursor] = useState(() => fromKey(selected || today));
  const month = dayOfMonth(cursor);
  const lead = (month.getUTCDay() + 6) % 7;
  const count = dayOfMonth(cursor, 1, 0).getUTCDate();
  const cells = Array.from({ length: 42 }, (_, index) => {
    const day = index - lead + 1;
    return day >= 1 && day <= count ? dayOfMonth(cursor, 0, day) : null;
  });

  useEffect(() => {
    if (!open) return;
    function dismiss(event) {
      if (!field.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener('pointerdown', dismiss, true);
    document.addEventListener('focusin', dismiss);
    return () => {
      document.removeEventListener('pointerdown', dismiss, true);
      document.removeEventListener('focusin', dismiss);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open || !floating) return;
    const anchor = trigger.current;
    const popup = panel.current;
    const viewport = window.visualViewport;
    const scroller = findCalendarScroller(anchor);
    const initialPadding = scroller?.style.paddingBlockEnd ?? '';
    const basePadding = scroller ? parseFloat(getComputedStyle(scroller).paddingBottom) || 0 : 0;
    let reservedSpace = 0;

    function place() {
      const rect = anchor.getBoundingClientRect();
      const start = viewport?.offsetLeft ?? 0;
      const bottom = (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight);
      const viewWidth = viewport?.width ?? window.innerWidth;
      const width = Math.max(0, Math.min(352, viewWidth - 16));
      const left = Math.max(start + 8, Math.min(rect.left, start + viewWidth - width - 8));
      const top = rect.bottom + 6;
      popup.style.left = left + 'px';
      popup.style.top = top + 'px';
      popup.style.width = width + 'px';
      popup.style.maxHeight = Math.min(464, Math.max(0, bottom - top - 8)) + 'px';
    }

    function fitBelow() {
      place();
      if (!scroller) return;
      const height = viewport?.height ?? window.innerHeight;
      const bottom = (viewport?.offsetTop ?? 0) + height;
      const desired = Math.min(popup.scrollHeight + 2, 464, Math.floor(height * .76));
      const delta = Math.max(0, Math.ceil(anchor.getBoundingClientRect().bottom + 14 + desired - bottom));
      if (!delta) return;
      const availableScroll = scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop;
      const extra = Math.max(0, Math.ceil(delta - availableScroll) + 2);
      if (extra) {
        reservedSpace += extra;
        scroller.style.paddingBlockEnd = basePadding + reservedSpace + 'px';
      }
      scroller.scrollTop += delta;
      place();
    }

    place();
    popup.showPopover();
    fitBelow();
    const frame = requestAnimationFrame(place);
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    viewport?.addEventListener('resize', place);
    viewport?.addEventListener('scroll', place);
    return () => {
      cancelAnimationFrame(frame);
      if (reservedSpace && scroller) scroller.style.paddingBlockEnd = initialPadding;
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
      viewport?.removeEventListener('resize', place);
      viewport?.removeEventListener('scroll', place);
    };
  }, [open, floating]);

  function focusDay(next, reveal = true) {
    setCursor(next);
    requestAnimationFrame(() => {
      const day = panel.current?.querySelector('[data-date="' + dateKey(next) + '"]');
      day?.focus({ preventScroll: true });
      if (!day || !reveal) return;
      const popup = panel.current;
      const dayRect = day.getBoundingClientRect();
      const popupRect = popup.getBoundingClientRect();
      if (dayRect.top < popupRect.top) popup.scrollTop -= popupRect.top - dayRect.top;
      if (dayRect.bottom > popupRect.bottom) popup.scrollTop += dayRect.bottom - popupRect.bottom;
    });
  }

  function close(restoreFocus = true) {
    setOpen(false);
    if (restoreFocus) trigger.current?.focus({ preventScroll: true });
  }

  function openCalendar() {
    if (open) return close();
    setOpen(true);
    focusDay(fromKey(selected || today), false);
  }

  function choose(key) {
    onChange(key);
    close();
  }


  function handleDayKey(event) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      choose(event.currentTarget.dataset.date);
      return;
    }
    const weekday = (cursor.getUTCDay() + 6) % 7;
    const offsets = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -weekday, End: 6 - weekday };
    let next;
    if (event.key === 'PageUp' || event.key === 'PageDown') {
      next = moveMonth(cursor, (event.key === 'PageUp' ? -1 : 1) * (event.shiftKey ? 12 : 1));
    } else if (Object.hasOwn(offsets, event.key)) {
      next = new Date(cursor);
      next.setUTCDate(next.getUTCDate() + offsets[event.key]);
    } else return;
    event.preventDefault();
    focusDay(next);
  }

  return (
    <div ref={field} className="glass-date-field" onKeyDown={(event) => {
      if (!open || event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      close();
    }}>
      <span id={id + '-label'} className="glass-date-label">{label}</span>
      <button ref={trigger} type="button" className="glass-date-trigger"
        aria-expanded={open} aria-controls={open ? id + '-panel' : undefined}
        aria-labelledby={id + '-label ' + id + '-value'} disabled={disabled} onClick={openCalendar}>
        <span id={id + '-value'} className={!selected ? 'glass-date-placeholder' : undefined}>
          {selected ? dateLabel.format(fromKey(selected)) : 'Selecionar data'}
        </span>
        <CalendarDays size={18} aria-hidden="true" />
      </button>

      {open && <div id={id + '-panel'} ref={panel} className="glass-date-panel" popover={floating ? 'manual' : undefined} data-no-drag="true" role="region" aria-labelledby={id + '-label'}>
        <header className="glass-date-header">
          <strong>{label}</strong>
          <button type="button" className="glass-date-icon" aria-label="Fechar calendário" onClick={() => close()}>
            <X size={17} aria-hidden="true" />
          </button>
        </header>
        <div className="glass-date-nav">
          <button type="button" className="glass-date-icon" aria-label="Mês anterior" onClick={() => setCursor(moveMonth(cursor, -1))}>
            <ChevronLeft size={19} aria-hidden="true" />
          </button>
          <strong aria-live="polite">{monthLabel.format(month)}</strong>
          <button type="button" className="glass-date-icon" aria-label="Próximo mês" onClick={() => setCursor(moveMonth(cursor, 1))}>
            <ChevronRight size={19} aria-hidden="true" />
          </button>
        </div>
        <div className="glass-date-grid" aria-hidden="true">
          {week.map((day) => <span key={day}>{day}</span>)}
        </div>
        <div className="glass-date-grid glass-date-days" role="group" aria-label="Dias do mês">
          {cells.map((date, index) => {
            if (!date) return <span key={index} aria-hidden="true" />;
            const key = dateKey(date);
            return <button key={index} type="button" data-date={key} className="glass-date-day"
              aria-label={fullDate.format(date)} aria-pressed={key === selected}
              aria-current={key === today ? 'date' : undefined}
              tabIndex={key === dateKey(cursor) ? 0 : -1}
              onKeyDown={handleDayKey} onClick={() => choose(key)}>{date.getUTCDate()}</button>;
          })}
        </div>
        <footer className="glass-date-footer">
          {!required && <button type="button" className="voucher-secondary" onClick={() => choose('')}>Limpar</button>}
          <button type="button" className="voucher-secondary" onClick={() => choose(today)}>Hoje</button>
        </footer>
      </div>}
    </div>
  );
}
