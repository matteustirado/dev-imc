import { useState, useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Search,
  Loader2,
  Eye,
  CheckCircle2,
  PackagePlus,
  PlusCircle,
  X,
  Barcode,
  Box,
  RefreshCw
} from 'lucide-react';
import { api } from '../../services/api';
import { useDragToScroll } from '../../hooks/useDragToScroll';
import { useAuth } from '../../contexts/AuthContext';
import { resolveEffectiveRole } from '../../utils/rbac';
import {
  mapApiInventoryItem,
  CATALOG_STATUS_LABELS,
  PENDING_REASON_LABELS
} from './useStock';

export function StockItemCandidateSearch({
  formData,
  separateConfirmed,
  onUseExisting,
  onAddPackToExisting,
  onConfirmSeparate
}) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const effectiveRole = resolveEffectiveRole(user);
  const canReactivate = effectiveRole === 'ADMIN' || effectiveRole === 'DEVELOPER';

  const [manualQuery, setManualQuery] = useState('');
  const [results, setResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [inspectedItem, setInspectedItem] = useState(null);
  const resultsDrag = useDragToScroll('y');

  const reactivateMutation = useMutation({
    mutationFn: async (itemId) => {
      await api.patch(`/stock/inventory/${itemId}/reactivate`);
      return itemId;
    },
    onSuccess: (reactivatedId) => {
      setResults((prev) =>
        prev.map((item) =>
          item.id === reactivatedId ? { ...item, isActive: true, catalogStatus: 'ACTIVE' } : item
        )
      );
      setInspectedItem((prev) =>
        prev && prev.id === reactivatedId
          ? { ...prev, isActive: true, catalogStatus: 'ACTIVE' }
          : prev
      );
      queryClient.invalidateQueries({ queryKey: ['stockItems'] });
      queryClient.invalidateQueries({ queryKey: ['procurement-overview'] });
    }
  });

  const derivedQuery = manualQuery.trim()
    ? manualQuery.trim()
    : [formData.name, formData.brand, formData.variant].filter(Boolean).join(' ').trim();
  const barcodeQuery = String(formData.barcode || '').trim();

  useEffect(() => {
    if (derivedQuery.length < 2 && barcodeQuery.length < 3) {
      setResults([]);
      setIsSearching(false);
      return;
    }

    let cancelled = false;
    setIsSearching(true);

    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams();
        if (derivedQuery.length >= 2) params.set('q', derivedQuery);
        if (barcodeQuery.length >= 3) params.set('barcode', barcodeQuery);
        const res = await api.get(`/stock/inventory/search?${params.toString()}`);
        if (!cancelled) {
          setResults((res.data || []).map(mapApiInventoryItem));
        }
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setIsSearching(false);
      }
    }, 280);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [derivedQuery, barcodeQuery]);

  return (
    <div className="surface-solid rounded-3xl p-5 flex flex-col gap-3.5 shadow-sm border border-solid-border shrink-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-ink flex items-center gap-2 pointer-events-none">
            <Search size={15} className="text-accent" /> Verificar Insumos Já Cadastrados (inclui inativos)
          </h3>
          <p className="text-[11.5px] text-ink-muted mt-0.5">
            Pesquise por nome, marca, variante ou código de barras. Você decide se reaproveita, adiciona embalagem ou cria um item separado.
          </p>
        </div>

        {separateConfirmed && (
          <span className="px-2.5 py-1 rounded-lg bg-accent-soft text-accent border border-accent/30 text-[11px] font-bold">
            Criando item separado · UUID automático no servidor
          </span>
        )}
      </div>

      <div className="relative">
        <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted" />
        <input
          type="text"
          value={manualQuery}
          onChange={(e) => setManualQuery(e.target.value)}
          placeholder="Pesquisar manualmente por nome, marca, variante ou EAN (ou comece a preencher abaixo)..."
          className="pos-input h-10 pl-9 pr-9 text-xs font-semibold w-full"
        />
        {manualQuery && (
          <button
            type="button"
            onClick={() => setManualQuery('')}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full hover:bg-solid-panel flex items-center justify-center text-ink-muted cursor-pointer"
          >
            <X size={13} />
          </button>
        )}
      </div>

      {isSearching ? (
        <div className="py-3 flex items-center gap-2 text-xs text-ink-muted">
          <Loader2 size={14} className="animate-spin text-accent" />
          <span>Consultando base ativa e inativa...</span>
        </div>
      ) : results.length > 0 ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between text-[11px] font-bold text-ink-muted">
            <span>{results.length} candidato(s) encontrado(s)</span>
            <button
              type="button"
              onClick={onConfirmSeparate}
              className="text-accent hover:underline cursor-pointer"
            >
              Continuar criando item separado
            </button>
          </div>

          <div
            {...resultsDrag.dragProps}
            className="max-h-52 overflow-y-auto no-scrollbar rounded-2xl border border-solid-border bg-solid-panel/50 p-2 cursor-grab active:cursor-grabbing"
          >
            <div className="flex flex-col gap-1.5">
              {results.map((cand) => (
                <div
                  key={cand.id}
                  className={`shrink-0 px-3.5 py-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
                    cand.isActive
                      ? 'bg-solid-card border-solid-border'
                      : 'bg-danger-soft/10 border-danger/25 opacity-85'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <strong className="text-xs font-bold text-ink truncate">{cand.name}</strong>
                      {cand.brand && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-solid-panel border border-solid-border text-ink-muted">
                          {cand.brand}
                        </span>
                      )}
                      {cand.variant && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-accent-soft/50 text-accent">
                          {cand.variant}
                        </span>
                      )}
                      {!cand.isActive && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-danger-soft text-danger border border-danger/30">
                          Inativo
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 flex-wrap mt-1 text-[10.5px] text-ink-muted">
                      <span>Estoque: <strong>{cand.unit}</strong> (base: {cand.baseUnit})</span>
                      {cand.packs.length > 0 ? (
                        <span className="truncate">
                          · Embalagens: {cand.packs.map((p) => `${p.packName}${p.packContent ? ` (${p.packContent}${cand.baseUnit})` : ' (a confirmar)'}`).join(', ')}
                        </span>
                      ) : (
                        <span>· Sem embalagens cadastradas</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setInspectedItem(cand)}
                      className="h-8 px-2.5 rounded-lg bg-solid-panel hover:bg-solid-border border border-solid-border text-ink text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      title="Abrir ficha do candidato sem perder o que você já preencheu"
                    >
                      <Eye size={12} /> Ver ficha
                    </button>
                    <button
                      type="button"
                      onClick={() => onUseExisting(cand)}
                      className="h-8 px-2.5 rounded-lg bg-success-soft hover:bg-success text-success hover:text-white border border-success/30 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <CheckCircle2 size={12} /> Usar existente
                    </button>
                    <button
                      type="button"
                      onClick={() => onAddPackToExisting(cand)}
                      className="h-8 px-2.5 rounded-lg bg-accent-soft hover:bg-accent text-accent hover:text-white border border-accent/30 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <PackagePlus size={12} /> + Embalagem
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (derivedQuery.length >= 2 || barcodeQuery.length >= 3) ? (
        <span className="text-[11px] text-ink-muted">
          Nenhum item parecido encontrado na base. Ao salvar, o servidor criará um novo registro com UUID único.
        </span>
      ) : null}

      {inspectedItem && (
        <div
          className="fixed inset-0 z-90 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setInspectedItem(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="surface-solid border border-solid-border-strong rounded-3xl p-6 w-full max-w-xl flex flex-col gap-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-solid-border pb-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="text-base font-black text-ink">{inspectedItem.name}</h4>
                  {!inspectedItem.isActive && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-danger-soft text-danger border border-danger/30">
                      Inativo
                    </span>
                  )}
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-solid-panel border border-solid-border text-ink-muted">
                    {CATALOG_STATUS_LABELS[inspectedItem.catalogStatus] || inspectedItem.catalogStatus}
                  </span>
                </div>
                <span className="text-[10.5px] font-mono text-ink-muted block mt-0.5">
                  UUID: {inspectedItem.id}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {canReactivate && !inspectedItem.isActive && (
                  <button
                    type="button"
                    disabled={reactivateMutation.isPending}
                    onClick={() => reactivateMutation.mutate(inspectedItem.id)}
                    className="h-8 px-3 rounded-xl bg-success-soft hover:bg-success text-success hover:text-white border border-success/30 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
                  >
                    {reactivateMutation.isPending ? (
                      <Loader2 size={12} className="animate-spin" />
                    ) : (
                      <RefreshCw size={12} />
                    )}
                    Reativar
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setInspectedItem(null)}
                  className="w-8 h-8 rounded-full bg-solid-panel text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-2xl bg-solid-panel border border-solid-border">
                <span className="text-[10px] uppercase font-bold text-ink-muted block">Marca</span>
                <strong className="text-ink">{inspectedItem.brand || '—'}</strong>
              </div>
              <div className="p-3 rounded-2xl bg-solid-panel border border-solid-border">
                <span className="text-[10px] uppercase font-bold text-ink-muted block">Variante</span>
                <strong className="text-ink">{inspectedItem.variant || '—'}</strong>
              </div>
              <div className="p-3 rounded-2xl bg-solid-panel border border-solid-border">
                <span className="text-[10px] uppercase font-bold text-ink-muted block">Unidade Estoque / Base</span>
                <strong className="text-ink">{inspectedItem.unit} / {inspectedItem.baseUnit}</strong>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-bold uppercase text-ink-muted flex items-center gap-1.5">
                <Box size={12} /> Embalagens de compra cadastradas ({inspectedItem.packs.length})
              </span>
              {inspectedItem.packs.length === 0 ? (
                <span className="text-xs text-ink-muted">Nenhuma embalagem registrada.</span>
              ) : (
                <div className="flex flex-col gap-1.5">
                  {inspectedItem.packs.map((p) => (
                    <div key={p.id || p.tempKey} className="px-3 py-2 rounded-xl bg-solid-panel border border-solid-border flex items-center justify-between text-xs">
                      <span className="font-bold text-ink">
                        {p.packName} · {p.packContent ? `${p.packContent} ${inspectedItem.baseUnit}` : 'Conteúdo a confirmar'}
                      </span>
                      {p.barcode && (
                        <span className="font-mono text-[10.5px] text-ink-muted flex items-center gap-1">
                          <Barcode size={11} /> {p.barcode}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {inspectedItem.activePendingReasons?.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {inspectedItem.activePendingReasons.map((r) => (
                  <span key={r} className="text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-warning-soft text-warning border border-warning/30">
                    {PENDING_REASON_LABELS[r] || r}
                  </span>
                ))}
              </div>
            )}

            <div className="text-[11px] text-ink-muted bg-solid-panel/60 rounded-xl px-3.5 py-2.5 border border-solid-border">
              O formulário que você já preencheu continua preservado atrás desta visualização. Escolha como deseja prosseguir:
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  const chosen = inspectedItem;
                  setInspectedItem(null);
                  onUseExisting(chosen);
                }}
                className="h-10 px-3 rounded-xl bg-success-soft hover:bg-success text-success hover:text-white border border-success/30 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <CheckCircle2 size={14} /> Usar existente
              </button>
              <button
                type="button"
                onClick={() => {
                  const chosen = inspectedItem;
                  setInspectedItem(null);
                  onAddPackToExisting(chosen);
                }}
                className="h-10 px-3 rounded-xl bg-accent-soft hover:bg-accent text-accent hover:text-white border border-accent/30 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <PackagePlus size={14} /> Adicionar embalagem
              </button>
              <button
                type="button"
                onClick={() => {
                  setInspectedItem(null);
                  onConfirmSeparate();
                }}
                className="h-10 px-3 rounded-xl bg-solid-panel hover:bg-solid-border border border-solid-border text-ink text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <PlusCircle size={14} /> Criar separado
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
