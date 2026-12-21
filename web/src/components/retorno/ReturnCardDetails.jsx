import { ArrowRight, Clock, Lock } from 'lucide-react';
import { formatReturnDeadline } from './useReturn';

export function ReturnCardDetails({ item, action }) {
  return (
    <>
      <div className="flex justify-between items-start mb-3 gap-2">
        <div className="flex flex-col min-w-0">
          <span className="text-sm font-bold group-hover:text-accent transition-colors truncate" title={item.guestName}>{item.guestName}</span>
          <span className="text-xs font-semibold text-sky-500 mt-0.5 truncate">Cód: {item.comandaCode}</span>
        </div>
        {action ?? (
          <span className="w-8 h-8 rounded-full bg-current/5 flex items-center justify-center opacity-50 group-hover:opacity-100 group-hover:text-accent group-hover:bg-accent-soft transition-all shrink-0">
            <ArrowRight size={14} aria-hidden="true" />
          </span>
        )}
      </div>
      <div className="flex items-center justify-between gap-2 text-xs mt-auto pt-3 border-t border-current/10">
        <span className="opacity-60 flex min-w-0 items-center gap-1.5">
          <Lock size={12} className="shrink-0" aria-hidden="true" />
          <span className="truncate">Anterior: {item.oldLockerTierName}</span>
        </span>
        <span className="text-warning font-bold flex shrink-0 items-center gap-1.5">
          <Clock size={12} aria-hidden="true" /> {formatReturnDeadline(item.returnUntil)}
        </span>
      </div>
    </>
  );
}
