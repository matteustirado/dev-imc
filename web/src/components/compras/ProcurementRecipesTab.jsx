import { useState, useMemo, useImperativeHandle } from 'react';
import {
  FlaskConical,
  Plus,
  Edit2,
  Play,
  Loader2,
  X,
  Trash2,
  Calculator,
  History,
  Printer,
  AlertTriangle,
  Sparkles,
  FileEdit
} from 'lucide-react';
import { useDragToScroll } from '../../hooks/useDragToScroll';
import { formatCurrency } from '../checkin/useCheckIn';
import { STORAGE_CONDITIONS } from '../estoque/useStock';
import { useRecipesAndValidity } from './useRecipesAndValidity';
import { ValidityLabelModal } from './ValidityLabelModal';
import { formatLabelDateOnly } from '../common/validityLabelPrinter';

const KIND_LABELS = {
  DRINK: 'Drink / Coquetel',
  SUB_RECIPE: 'Preparo / Pré-batch',
  FOOD: 'Alimentação'
};

const STAGE_OPTIONS = [
  { value: 'PRE_BATCH', label: 'Pré-batch' },
  { value: 'SERVICE', label: 'Serviço' },
  { value: 'GARNISH', label: 'Guarnição' },
  { value: 'OPERATIONAL', label: 'Operacional (Gelo/Copo)' }
];

const INITIAL_RECIPE_FORM = {
  id: null,
  name: '',
  variantName: '',
  kind: 'DRINK',
  category: 'Drinks',
  isDraft: false,
  productId: '',
  outputInventoryItemId: '',
  yieldQty: '1',
  yieldUnit: 'dose',
  glassware: '',
  technique: '',
  dilutionPct: '20',
  wasteMarginPct: '15',
  targetCmvPct: '25',
  shelfLifeDays: '',
  storageCondition: STORAGE_CONDITIONS[0],
  procedure: '',
  components: []
};

export function ProcurementRecipesTab({
  stockItems = [],
  isManager = false,
  onRequisitionCreated,
  actionsRef
}) {
  const recipesDrag = useDragToScroll('y');
  const batchesDrag = useDragToScroll('y');
  const planLeftDrag = useDragToScroll('y');
  const planRightDrag = useDragToScroll('y');
  const modalDrag = useDragToScroll('y');

  const [subTab, setSubTab] = useState('RECIPES');
  const [editingRecipe, setEditingRecipe] = useState(null);
  const [produceModalRecipe, setProduceModalRecipe] = useState(null);
  const [produceForm, setProduceForm] = useState({ multiplier: '1', shelfLifeDays: '', storageCondition: STORAGE_CONDITIONS[0], notes: '' });
  const [labelModalLot, setLabelModalLot] = useState(null);

  const [planTargets, setPlanTargets] = useState({});
  const [planWastePct, setPlanWastePct] = useState('15');
  const [planEventLabel, setPlanEventLabel] = useState('Operação 48h');
  const [planPreview, setPlanPreview] = useState(null);

  const { state, actions, mutations } = useRecipesAndValidity();
  const { menuProducts, recipes, batches, loadingRecipes, loadingBatches, actionError } = state;

  const activeStockItems = useMemo(
    () => (stockItems || []).filter((i) => i.isActive !== false),
    [stockItems]
  );

  const subRecipesList = useMemo(
    () => recipes.filter((r) => r.kind === 'SUB_RECIPE'),
    [recipes]
  );

  const openNewRecipe = (kind = 'DRINK') => {
    actions.setActionError('');
    setEditingRecipe({
      ...INITIAL_RECIPE_FORM,
      kind,
      isDraft: false,
      yieldQty: kind === 'SUB_RECIPE' ? '1000' : '1',
      yieldUnit: kind === 'SUB_RECIPE' ? 'ml' : 'dose',
      dilutionPct: kind === 'SUB_RECIPE' ? '0' : '20',
      shelfLifeDays: kind === 'SUB_RECIPE' ? '7' : '',
      components: [
        {
          id: `c-${Date.now()}`,
          inventoryItemId: '',
          subRecipeId: '',
          label: '',
          stage: kind === 'SUB_RECIPE' ? 'PRE_BATCH' : 'SERVICE',
          quantity: '',
          baseUnit: 'ml',
          countsInVolume: true,
          abvPct: ''
        }
      ]
    });
  };

  useImperativeHandle(
    actionsRef,
    () => ({
      openNewRecipe
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const openEditRecipe = (r) => {
    actions.setActionError('');
    const cv = r.currentVersion || {};
    setEditingRecipe({
      id: r.id,
      name: r.name,
      variantName: r.variantName || '',
      kind: r.kind,
      category: r.category || '',
      isDraft: Boolean(r.isDraft),
      productId: r.productId || '',
      outputInventoryItemId: r.outputInventoryItemId || '',
      yieldQty: String(cv.yieldQty ?? 1),
      yieldUnit: cv.yieldUnit || 'dose',
      glassware: cv.glassware || '',
      technique: cv.technique || '',
      dilutionPct: String(cv.dilutionPct ?? 0),
      wasteMarginPct: String(cv.wasteMarginPct ?? 15),
      targetCmvPct: String(cv.targetCmvPct ?? 25),
      shelfLifeDays: cv.shelfLifeDays ? String(cv.shelfLifeDays) : '',
      storageCondition: cv.storageCondition || STORAGE_CONDITIONS[0],
      procedure: cv.procedure || '',
      components: (r.evaluation?.components || []).map((c) => ({
        id: c.id,
        inventoryItemId: c.inventoryItemId || '',
        subRecipeId: c.subRecipeId || '',
        label: c.label || '',
        stage: c.stage || 'SERVICE',
        quantity: String(c.quantity),
        baseUnit: c.baseUnit || 'ml',
        countsInVolume: Boolean(c.countsInVolume),
        abvPct: c.abvPct ? String(c.abvPct) : ''
      }))
    });
  };

  const handleComponentChange = (id, field, value) => {
    setEditingRecipe((prev) => ({
      ...prev,
      components: prev.components.map((c) => {
        if (c.id !== id) return c;
        const next = { ...c, [field]: value };
        if (field === 'inventoryItemId' && value) {
          const inv = activeStockItems.find((i) => i.id === value);
          if (inv) {
            next.baseUnit = inv.baseUnit || 'un';
            next.countsInVolume = (inv.baseUnit || 'un') === 'ml';
            next.label = inv.name;
            next.abvPct = inv.alcoholAbv ? String(inv.alcoholAbv) : next.abvPct;
          }
        }
        if (field === 'baseUnit' && value !== 'ml') {
          next.countsInVolume = false;
        }
        return next;
      })
    }));
  };

  const addComponentRow = () => {
    setEditingRecipe((prev) => ({
      ...prev,
      components: [
        ...prev.components,
        {
          id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          inventoryItemId: '',
          subRecipeId: '',
          label: '',
          stage: prev.kind === 'SUB_RECIPE' ? 'PRE_BATCH' : 'SERVICE',
          quantity: '',
          baseUnit: 'ml',
          countsInVolume: true,
          abvPct: ''
        }
      ]
    }));
  };

  const removeComponentRow = (id) => {
    setEditingRecipe((prev) => ({
      ...prev,
      components: prev.components.filter((c) => c.id !== id)
    }));
  };

  const handleSubmitRecipe = (e) => {
    e.preventDefault();
    if (!editingRecipe?.name?.trim()) return;
    mutations.saveRecipeMutation.mutate(editingRecipe, {
      onSuccess: () => setEditingRecipe(null)
    });
  };

  const openProduceModal = (recipe) => {
    if (recipe.isDraft || recipe.outputInventoryItemIsDraft) return;
    actions.setActionError('');
    setProduceModalRecipe(recipe);
    setProduceForm({
      multiplier: '1',
      shelfLifeDays: String(recipe.currentVersion?.shelfLifeDays || 5),
      storageCondition: recipe.currentVersion?.storageCondition || STORAGE_CONDITIONS[0],
      notes: ''
    });
  };

  const handleSubmitProduce = (e) => {
    e.preventDefault();
    if (!produceModalRecipe) return;
    mutations.produceBatchMutation.mutate(
      {
        recipeId: produceModalRecipe.id,
        multiplier: produceForm.multiplier,
        shelfLifeDays: produceForm.shelfLifeDays,
        storageCondition: produceForm.storageCondition,
        notes: produceForm.notes
      },
      {
        onSuccess: (res) => {
          setProduceModalRecipe(null);
          if (res?.lot) {
            setLabelModalLot(res.lot);
          }
        }
      }
    );
  };

  const handleRunPlan = (createRequisition = false) => {
    const targets = Object.entries(planTargets)
      .filter(([, qty]) => parseFloat(qty) > 0)
      .map(([recipeId, qty]) => ({ recipeId, quantity: parseFloat(qty) }));
    if (targets.length === 0) return;

    mutations.planProductionMutation.mutate(
      {
        targets,
        defaultWastePct: parseFloat(planWastePct) || 0,
        createRequisition,
        sector: 'Bar',
        eventLabel: planEventLabel
      },
      {
        onSuccess: (res) => {
          setPlanPreview(res.consolidated || []);
          if (createRequisition && res?.quoteRound) {
            onRequisitionCreated?.();
          }
        }
      }
    );
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 gap-4">
      <div className="flex items-center gap-2 shrink-0 flex-wrap">
        <button
          type="button"
          onClick={() => setSubTab('RECIPES')}
          className={`h-9 px-4 rounded-xl text-xs font-bold border cursor-pointer flex items-center gap-1.5 ${
            subTab === 'RECIPES' ? 'bg-accent text-white border-accent shadow-sm' : 'bg-solid-card border-solid-border-strong text-ink-muted hover:text-ink'
          }`}
        >
          <FlaskConical size={13} /> Fichas ({recipes.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('BATCHES')}
          className={`h-9 px-4 rounded-xl text-xs font-bold border cursor-pointer flex items-center gap-1.5 ${
            subTab === 'BATCHES' ? 'bg-accent text-white border-accent shadow-sm' : 'bg-solid-card border-solid-border-strong text-ink-muted hover:text-ink'
          }`}
        >
          <History size={13} /> Lotes Produzidos ({batches.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('PLAN')}
          className={`h-9 px-4 rounded-xl text-xs font-bold border cursor-pointer flex items-center gap-1.5 ${
            subTab === 'PLAN' ? 'bg-accent text-white border-accent shadow-sm' : 'bg-solid-card border-solid-border-strong text-ink-muted hover:text-ink'
          }`}
        >
          <Calculator size={13} /> Plano por Meta
        </button>
      </div>

      {actionError && (
        <div className="px-4 py-2.5 rounded-2xl bg-danger-soft border border-danger/30 text-danger text-xs font-bold shrink-0">
          {actionError}
        </div>
      )}

      {subTab === 'RECIPES' ? (
        <div
          {...recipesDrag.dragProps}
          className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-8 cursor-grab active:cursor-grabbing"
        >
          {loadingRecipes ? (
            <div className="py-12 flex justify-center"><Loader2 size={24} className="animate-spin text-accent" /></div>
          ) : recipes.length === 0 ? (
            <div className="py-14 text-center surface-solid rounded-3xl border border-dashed border-solid-border-strong flex flex-col items-center gap-3">
              <FlaskConical size={34} className="text-accent opacity-70" />
              <span className="text-sm font-bold text-ink">Nenhuma ficha técnica cadastrada ainda.</span>
              <span className="text-xs text-ink-muted max-w-md">
                Use <strong>Novo Preparo</strong> ou <strong>Nova Ficha de Drink</strong> no topo para cadastrar receitas com cálculo automático de volume, diluição, ABV e custo/dose.
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {recipes.map((r) => {
                const ev = r.evaluation || {};
                const cv = r.currentVersion || {};
                const isSub = r.kind === 'SUB_RECIPE';
                const isDraft = Boolean(r.isDraft);
                const productionBlocked = isDraft || Boolean(r.outputInventoryItemIsDraft);

                return (
                  <div
                    key={r.id}
                    className={`surface-solid rounded-3xl p-5 border flex flex-col gap-3.5 ${
                      isDraft ? 'border-warning/40 bg-warning-soft/5' : 'border-solid-border'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <strong className="text-base font-black text-ink truncate">
                            {r.name}{r.variantName ? ` · ${r.variantName}` : ''}
                          </strong>
                          <span className="px-2 py-0.5 rounded-md bg-accent-soft text-accent text-[10px] font-bold uppercase">
                            {KIND_LABELS[r.kind] || r.kind}
                          </span>
                          {isDraft && (
                            <span className="px-2 py-0.5 rounded-md bg-danger-soft text-danger border border-danger/30 text-[10px] font-bold uppercase flex items-center gap-1">
                              <FileEdit size={10} /> Rascunho
                            </span>
                          )}
                          <span className="text-[10.5px] font-bold text-ink-muted">v{cv.versionNumber || 1}</span>
                        </div>
                        <span className="text-xs text-ink-muted block mt-0.5">
                          Rend.: <strong>{cv.yieldQty} {cv.yieldUnit}</strong>
                          {r.productName ? ` · Cardápio: ${r.productName}` : ''}
                          {r.outputInventoryItemName ? ` · Gera estoque: ${r.outputInventoryItemName}` : ''}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {r.outputInventoryItemId && (
                          <button
                            type="button"
                            disabled={productionBlocked}
                            onClick={() => openProduceModal(r)}
                            className={`h-8 px-3 rounded-xl border text-[11px] font-bold flex items-center gap-1 transition-colors ${
                              productionBlocked
                                ? 'bg-solid-panel border-solid-border text-ink-muted opacity-45 cursor-not-allowed'
                                : 'bg-success-soft hover:bg-success text-success hover:text-white border-success/30 cursor-pointer'
                            }`}
                            title={
                              isDraft
                                ? 'Ficha em rascunho — finalize para liberar produção de lotes'
                                : r.outputInventoryItemIsDraft
                                  ? 'Item de saída em rascunho no estoque — confirme embalagem antes de produzir'
                                  : 'Produzir lote e gerar etiqueta de validade 8x5cm'
                            }
                          >
                            <Play size={12} /> Produzir
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditRecipe(r)}
                          className="w-8 h-8 rounded-xl bg-solid-panel hover:bg-accent hover:text-white border border-solid-border text-ink-muted flex items-center justify-center cursor-pointer"
                          title="Editar ficha (gera nova versão)"
                        >
                          <Edit2 size={13} />
                        </button>
                        {isManager && (
                          <button
                            type="button"
                            onClick={() => mutations.deleteRecipeMutation.mutate(r.id)}
                            className="w-8 h-8 rounded-xl bg-solid-panel hover:bg-danger hover:text-white border border-solid-border text-ink-muted flex items-center justify-center cursor-pointer"
                            title="Remover ficha"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-2 text-center">
                      <div className="p-2.5 rounded-2xl bg-solid-panel border border-solid-border">
                        <span className="text-[10px] font-bold text-ink-muted block uppercase">Vol. Líq.</span>
                        <strong className="text-xs font-black text-ink tabular-nums">{ev.finalVolumeMl || 0} ml</strong>
                      </div>
                      <div className="p-2.5 rounded-2xl bg-solid-panel border border-solid-border">
                        <span className="text-[10px] font-bold text-ink-muted block uppercase">ABV Est.</span>
                        <strong className="text-xs font-black text-ink tabular-nums">{ev.estimatedAbvPct || 0}%</strong>
                      </div>
                      <div className="p-2.5 rounded-2xl bg-solid-panel border border-solid-border">
                        <span className="text-[10px] font-bold text-ink-muted block uppercase">Custo/{cv.yieldUnit}</span>
                        <strong className="text-xs font-black text-accent tabular-nums">
                          {ev.hasUnpricedComponents || (ev.components || []).length === 0 ? 'Pendente' : formatCurrency(ev.costPerYield)}
                        </strong>
                      </div>
                      <div className="p-2.5 rounded-2xl bg-solid-panel border border-solid-border">
                        <span className="text-[10px] font-bold text-ink-muted block uppercase">
                          {isSub ? 'Validade' : 'CMV Atual'}
                        </span>
                        <strong className="text-xs font-black text-ink tabular-nums">
                          {isSub
                            ? (cv.shelfLifeDays ? `${cv.shelfLifeDays}d` : '—')
                            : (ev.cmvPct !== null ? `${ev.cmvPct}%` : '—')}
                        </strong>
                      </div>
                    </div>

                    {isDraft && (
                      <div className="text-[11px] font-semibold text-warning flex items-center gap-1.5">
                        <AlertTriangle size={12} /> Ficha salva como rascunho — bloqueada para produção e plano de compras até finalizar.
                      </div>
                    )}

                    {!isDraft && ev.hasUnpricedComponents && (
                      <div className="text-[11px] font-semibold text-warning flex items-center gap-1.5">
                        <AlertTriangle size={12} /> Um ou mais insumos estão sem custo médio cadastrado (CMV não simulado como 0%).
                      </div>
                    )}

                    <div className="flex flex-wrap gap-1.5 pt-1 border-t border-solid-border">
                      {(ev.components || []).length === 0 ? (
                        <span className="text-[11px] text-ink-muted">Sem componentes cadastrados ainda.</span>
                      ) : (ev.components || []).map((c) => (
                        <span key={c.id} className="px-2.5 py-1 rounded-lg bg-solid/70 border border-solid-border text-[11px] font-semibold text-ink">
                          {c.quantity} {c.baseUnit} {c.itemName}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : subTab === 'BATCHES' ? (
        <div
          {...batchesDrag.dragProps}
          className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-8 cursor-grab active:cursor-grabbing"
        >
          <div className="flex flex-col gap-2">
            {loadingBatches ? (
              <div className="py-12 flex justify-center"><Loader2 size={24} className="animate-spin text-accent" /></div>
            ) : batches.length === 0 ? (
              <div className="py-12 text-center text-sm text-ink-muted border border-dashed border-solid-border-strong rounded-2xl">
                Nenhum lote interno produzido ainda.
              </div>
            ) : batches.map((b) => (
              <div key={b.id} className="list-card shrink-0 px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <strong className="text-sm font-bold text-ink">{b.outputName}</strong>
                    <span className="px-2 py-0.5 rounded bg-solid-panel border border-solid-border font-mono text-[10.5px] font-bold">
                      {b.lotCode}
                    </span>
                  </div>
                  <span className="text-[11px] text-ink-muted block mt-0.5">
                    Ficha: {b.recipeName} ({b.multiplier}×) · Produzido: <strong>{b.producedQty} {b.unit}</strong> · Validade: {b.expiresAt ? formatLabelDateOnly(b.expiresAt) : '—'} · Por {b.producedByName}
                  </span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right tabular-nums">
                    <strong className="text-sm font-bold text-ink block">{formatCurrency(b.totalCost)}</strong>
                    <span className="text-[10.5px] text-ink-muted">{formatCurrency(b.unitCost)}/{b.unit}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-4 overflow-hidden">
          <div className="surface-solid rounded-3xl border border-solid-border p-5 flex flex-col gap-4 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-solid-border pb-3 shrink-0">
              <div>
                <h3 className="text-sm font-bold text-ink">Metas de Doses por Ficha</h3>
                <p className="text-[11px] text-ink-muted">Explode fichas finalizadas e sub-receitas aplicando a quebra uma única vez.</p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={planEventLabel}
                  onChange={(e) => setPlanEventLabel(e.target.value)}
                  className="pos-input h-9 w-36 text-xs font-semibold"
                  placeholder="Cenário"
                />
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={planWastePct}
                  onChange={(e) => setPlanWastePct(e.target.value)}
                  className="pos-input h-9 w-20 text-xs font-bold text-center tabular-nums"
                  title="Margem de quebra (%)"
                />
                <span className="text-xs font-bold text-ink-muted">%</span>
              </div>
            </div>

            <div
              {...planLeftDrag.dragProps}
              className="flex-1 min-h-0 overflow-y-auto no-scrollbar cursor-grab active:cursor-grabbing"
            >
              <div className="flex flex-col gap-2">
                {recipes.filter((r) => r.kind !== 'SUB_RECIPE' && !r.isDraft).map((r) => (
                  <div key={r.id} className="list-card shrink-0 px-4 py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <strong className="text-xs font-bold text-ink block truncate">
                        {r.name}{r.variantName ? ` · ${r.variantName}` : ''}
                      </strong>
                      <span className="text-[10.5px] text-ink-muted">Meta em {r.currentVersion?.yieldUnit || 'doses'}</span>
                    </div>
                    <input
                      type="number"
                      min="0"
                      value={planTargets[r.id] || ''}
                      onChange={(e) => setPlanTargets((prev) => ({ ...prev, [r.id]: e.target.value }))}
                      placeholder="0"
                      className="pos-input w-24 h-9 text-xs font-bold text-center tabular-nums"
                    />
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleRunPlan(false)}
              disabled={mutations.planProductionMutation.isPending}
              className="btn-primary h-10! rounded-xl! text-xs! font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <Calculator size={14} /> Simular Explosão de Insumos
            </button>
          </div>

          <div className="surface-solid rounded-3xl border border-solid-border p-5 flex flex-col gap-4 overflow-hidden">
            <div className="flex items-center justify-between border-b border-solid-border pb-3 shrink-0">
              <div>
                <h3 className="text-sm font-bold text-ink">Insumos Consolidados</h3>
                <p className="text-[11px] text-ink-muted">Saldo atual já descontado em unidade-base.</p>
              </div>
              {planPreview && planPreview.some((x) => x.netBaseToBuy > 0) && (
                <button
                  type="button"
                  onClick={() => handleRunPlan(true)}
                  disabled={mutations.planProductionMutation.isPending}
                  className="btn-primary h-9! px-3.5! rounded-xl! text-xs! font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles size={13} /> Enviar p/ Cotação
                </button>
              )}
            </div>

            <div
              {...planRightDrag.dragProps}
              className="flex-1 min-h-0 overflow-y-auto no-scrollbar cursor-grab active:cursor-grabbing"
            >
              <div className="flex flex-col gap-2">
                {!planPreview ? (
                  <div className="py-12 text-center text-xs text-ink-muted">
                    Informe as metas ao lado e clique em "Simular Explosão de Insumos".
                  </div>
                ) : planPreview.length === 0 ? (
                  <div className="py-12 text-center text-xs text-ink-muted">Nenhum insumo encontrado nas metas informadas.</div>
                ) : planPreview.map((row) => (
                  <div key={row.inventoryItemId} className="list-card shrink-0 px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <strong className="font-bold text-ink block truncate">{row.name}</strong>
                      <span className="text-[10.5px] text-ink-muted">
                        Necessário: {row.requiredBaseQty} {row.baseUnit} · Estoque: {row.currentStockBase} {row.baseUnit}
                      </span>
                    </div>
                    <div className="text-right shrink-0">
                      {row.netBaseToBuy > 0 ? (
                        <span className="font-black text-warning tabular-nums">
                          Comprar {row.netBaseToBuy} {row.baseUnit} ({row.estimatedPacks}× {row.packName})
                        </span>
                      ) : (
                        <span className="font-bold text-success">Coberto</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {editingRecipe && (
        <div
          className="fixed inset-0 z-80 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setEditingRecipe(null)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmitRecipe}
            className="surface-solid border border-solid-border-strong rounded-3xl p-6 w-full max-w-4xl max-h-[90vh] flex flex-col gap-4 shadow-2xl overflow-hidden"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-solid-border pb-3 shrink-0">
              <div>
                <h3 className="text-base font-black text-ink">
                  {editingRecipe.id ? 'Nova Versão da Ficha Técnica' : editingRecipe.kind === 'SUB_RECIPE' ? 'Novo Preparo' : 'Nova Ficha Técnica'}
                </h3>
                <p className="text-xs text-ink-muted">
                  Volume líquido soma apenas componentes em ml com "Vol." marcado.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 text-xs font-bold text-warning cursor-pointer px-3 py-1.5 rounded-xl bg-warning-soft/35 border border-warning/35">
                  <input
                    type="checkbox"
                    checked={Boolean(editingRecipe.isDraft)}
                    onChange={(e) => setEditingRecipe({ ...editingRecipe, isDraft: e.target.checked })}
                    className="w-4 h-4 accent-amber-500 cursor-pointer"
                  />
                  <span>Salvar como rascunho (bloqueia produção)</span>
                </label>
                <button type="button" onClick={() => setEditingRecipe(null)} className="w-8 h-8 rounded-full bg-solid-panel text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer">
                  <X size={15} />
                </button>
              </div>
            </div>

            <div
              {...modalDrag.dragProps}
              className="flex-1 min-h-0 overflow-y-auto no-scrollbar pr-1 cursor-grab active:cursor-grabbing"
            >
              <div className="flex flex-col gap-4">
                {editingRecipe.isDraft && (
                  <div className="px-4 py-3 rounded-2xl bg-warning-soft/45 border border-warning/35 text-xs font-semibold text-ink flex items-start gap-2.5">
                    <AlertTriangle size={15} className="text-warning shrink-0 mt-0.5" />
                    <span>
                      Em modo <strong>Rascunho</strong>, você pode salvar mesmo sem todos os componentes ou validações finalizadas. A produção de lotes e o plano por meta ficam bloqueados até desmarcar esta opção.
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div className="flex flex-col gap-1 md:col-span-2">
                    <label className="text-xs font-semibold text-ink-muted">Nome da Ficha *</label>
                    <input required type="text" value={editingRecipe.name} onChange={(e) => setEditingRecipe({ ...editingRecipe, name: e.target.value })} placeholder="Ex: Gin Tropical ou Base Cítrica" className="pos-input font-semibold" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-ink-muted">Variante (Opcional)</label>
                    <input type="text" value={editingRecipe.variantName} onChange={(e) => setEditingRecipe({ ...editingRecipe, variantName: e.target.value })} placeholder="Ex: Limão / Maracujá" className="pos-input font-semibold" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-ink-muted">Tipo</label>
                    <select value={editingRecipe.kind} onChange={(e) => setEditingRecipe({ ...editingRecipe, kind: e.target.value })} className="pos-input font-semibold">
                      <option value="DRINK">Drink / Coquetel</option>
                      <option value="SUB_RECIPE">Preparo / Pré-batch</option>
                      <option value="FOOD">Alimentação</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-ink-muted">Produto de Venda no Cardápio (Opcional)</label>
                    <select value={editingRecipe.productId} onChange={(e) => setEditingRecipe({ ...editingRecipe, productId: e.target.value })} className="pos-input font-semibold">
                      <option value="">Sem vínculo direto com PDV</option>
                      {menuProducts.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.price !== null && p.price !== undefined ? formatCurrency(p.price) : 'Sem preço'}{p.isDraft ? ' · Rascunho' : ''})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-ink-muted">Item Preparado Gerado no Estoque (p/ Produção & Etiqueta)</label>
                    <select value={editingRecipe.outputInventoryItemId} onChange={(e) => setEditingRecipe({ ...editingRecipe, outputInventoryItemId: e.target.value })} className="pos-input font-semibold">
                      <option value="">Nenhum (preparo na hora)</option>
                      {activeStockItems.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.sku ? `[${i.sku}] ` : ''}{i.name} ({i.unit}){i.isDraft ? ' · Rascunho' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-ink-muted">Rendimento</label>
                    <input type="number" step="any" min="0.01" value={editingRecipe.yieldQty} onChange={(e) => setEditingRecipe({ ...editingRecipe, yieldQty: e.target.value })} className="pos-input font-bold tabular-nums text-center" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-ink-muted">Unid. Rend.</label>
                    <input type="text" value={editingRecipe.yieldUnit} onChange={(e) => setEditingRecipe({ ...editingRecipe, yieldUnit: e.target.value })} placeholder="dose / ml" className="pos-input font-semibold text-center" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-ink-muted">Diluição %</label>
                    <input type="number" step="any" min="0" value={editingRecipe.dilutionPct} onChange={(e) => setEditingRecipe({ ...editingRecipe, dilutionPct: e.target.value })} className="pos-input font-bold tabular-nums text-center" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-ink-muted">CMV-Alvo %</label>
                    <input type="number" step="any" min="1" value={editingRecipe.targetCmvPct} onChange={(e) => setEditingRecipe({ ...editingRecipe, targetCmvPct: e.target.value })} className="pos-input font-bold tabular-nums text-center" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-ink-muted">Validade (dias)</label>
                    <input type="number" min="1" value={editingRecipe.shelfLifeDays} onChange={(e) => setEditingRecipe({ ...editingRecipe, shelfLifeDays: e.target.value })} placeholder="Ex: 5" className="pos-input font-bold tabular-nums text-center" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-ink-muted">Conservação</label>
                    <select value={editingRecipe.storageCondition} onChange={(e) => setEditingRecipe({ ...editingRecipe, storageCondition: e.target.value })} className="pos-input text-xs font-semibold">
                      {STORAGE_CONDITIONS.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-solid-panel border border-solid-border flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-ink">Componentes da Ficha</span>
                    <button type="button" onClick={addComponentRow} className="h-8 px-3 rounded-xl bg-accent-soft text-accent border border-accent/30 text-[11px] font-bold flex items-center gap-1 cursor-pointer">
                      <Plus size={12} /> Componente
                    </button>
                  </div>

                  {editingRecipe.components.map((comp) => (
                    <div key={comp.id} className="grid grid-cols-1 md:grid-cols-[2fr_1.1fr_80px_70px_70px_auto_36px] gap-2 items-center bg-solid-card p-2.5 rounded-xl border border-solid-border">
                      <select
                        value={comp.inventoryItemId}
                        onChange={(e) => handleComponentChange(comp.id, 'inventoryItemId', e.target.value)}
                        className="pos-input h-9 text-xs font-semibold"
                      >
                        <option value="">Insumo do estoque...</option>
                        {activeStockItems.map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.sku ? `[${i.sku}] ` : ''}{i.name}{i.isDraft ? ' · Rascunho' : ''}
                          </option>
                        ))}
                      </select>

                      <select
                        value={comp.stage}
                        onChange={(e) => handleComponentChange(comp.id, 'stage', e.target.value)}
                        className="pos-input h-9 text-xs font-semibold"
                      >
                        {STAGE_OPTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                      </select>

                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={comp.quantity}
                        onChange={(e) => handleComponentChange(comp.id, 'quantity', e.target.value)}
                        placeholder="Dose"
                        className="pos-input h-9 text-xs font-bold text-center tabular-nums"
                      />

                      <select
                        value={comp.baseUnit}
                        onChange={(e) => handleComponentChange(comp.id, 'baseUnit', e.target.value)}
                        className="pos-input h-9 text-xs font-bold"
                      >
                        <option value="ml">ml</option>
                        <option value="g">g</option>
                        <option value="un">un</option>
                      </select>

                      <input
                        type="number"
                        step="any"
                        min="0"
                        max="100"
                        value={comp.abvPct}
                        onChange={(e) => handleComponentChange(comp.id, 'abvPct', e.target.value)}
                        placeholder="ABV%"
                        className="pos-input h-9 text-xs font-bold text-center tabular-nums"
                      />

                      <label className="flex items-center gap-1.5 text-[11px] font-semibold text-ink-muted whitespace-nowrap px-1 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={comp.baseUnit !== 'ml'}
                          checked={comp.countsInVolume && comp.baseUnit === 'ml'}
                          onChange={(e) => handleComponentChange(comp.id, 'countsInVolume', e.target.checked)}
                        />
                        <span>Vol.</span>
                      </label>

                      <button
                        type="button"
                        onClick={() => removeComponentRow(comp.id)}
                        className="w-9 h-9 rounded-lg bg-danger-soft text-danger flex items-center justify-center cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  ))}

                  {subRecipesList.length > 0 && (
                    <span className="text-[10.5px] text-ink-muted">
                      Dica: para usar um pré-batch ou preparo interno como ingrediente de um drink, selecione o próprio item preparado no campo "Insumo do estoque" acima.
                    </span>
                  )}
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-ink-muted">Procedimento / Modo de Preparo no Balcão</label>
                  <textarea
                    rows={3}
                    value={editingRecipe.procedure}
                    onChange={(e) => setEditingRecipe({ ...editingRecipe, procedure: e.target.value })}
                    placeholder="Passo a passo operacional sincronizado com a dosagem..."
                    className="pos-input py-2.5 text-xs font-medium"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-3 border-t border-solid-border shrink-0">
              <button type="button" onClick={() => setEditingRecipe(null)} className="flex-1 h-11 rounded-xl bg-solid-panel border border-solid-border text-ink text-xs font-bold cursor-pointer">
                Cancelar
              </button>
              <button type="submit" disabled={mutations.saveRecipeMutation.isPending} className="flex-1 btn-primary h-11! rounded-xl! text-xs! font-bold cursor-pointer">
                {mutations.saveRecipeMutation.isPending
                  ? <Loader2 size={15} className="animate-spin" />
                  : editingRecipe.isDraft
                    ? 'Salvar Rascunho'
                    : 'Salvar Ficha Técnica'}
              </button>
            </div>
          </form>
        </div>
      )}

      {produceModalRecipe && (
        <div
          className="fixed inset-0 z-80 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setProduceModalRecipe(null)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmitProduce}
            className="surface-solid border border-solid-border-strong rounded-3xl p-6 w-full max-w-md flex flex-col gap-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-solid-border pb-3">
              <div>
                <h3 className="text-base font-bold text-ink">Produzir Lote & Gerar Etiqueta</h3>
                <p className="text-xs text-ink-muted">
                  {produceModalRecipe.name} → <strong>{produceModalRecipe.outputInventoryItemName}</strong>
                </p>
              </div>
              <button type="button" onClick={() => setProduceModalRecipe(null)} className="w-8 h-8 rounded-full bg-solid-panel text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer">
                <X size={15} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-ink-muted">Multiplicador de Receita</label>
                <input
                  required
                  type="number"
                  step="any"
                  min="0.1"
                  value={produceForm.multiplier}
                  onChange={(e) => setProduceForm({ ...produceForm, multiplier: e.target.value })}
                  className="pos-input font-black text-center tabular-nums"
                />
                <span className="text-[10.5px] text-ink-muted">
                  Gera ~{Number((Number(produceForm.multiplier || 0) * (produceModalRecipe.currentVersion?.yieldQty || 1)).toFixed(2))} {produceModalRecipe.currentVersion?.yieldUnit}
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-ink-muted">Validade (dias)</label>
                <input
                  required
                  type="number"
                  min="1"
                  max="1825"
                  value={produceForm.shelfLifeDays}
                  onChange={(e) => setProduceForm({ ...produceForm, shelfLifeDays: e.target.value })}
                  className="pos-input font-black text-center tabular-nums"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-ink-muted">Conservação</label>
              <select
                value={produceForm.storageCondition}
                onChange={(e) => setProduceForm({ ...produceForm, storageCondition: e.target.value })}
                className="pos-input font-semibold"
              >
                {STORAGE_CONDITIONS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            <div className="p-3 rounded-xl bg-accent-soft/35 border border-accent/25 text-[11px] font-semibold text-ink">
              Ao confirmar: baixa as matérias-primas, soma o saldo do preparado, registra o lote no controle de validade e abre a etiqueta 8×5cm para impressão.
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button type="button" onClick={() => setProduceModalRecipe(null)} className="flex-1 h-11 rounded-xl bg-solid-panel border border-solid-border text-ink text-xs font-bold cursor-pointer">
                Cancelar
              </button>
              <button type="submit" disabled={mutations.produceBatchMutation.isPending} className="flex-1 btn-primary h-11! rounded-xl! text-xs! font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                {mutations.produceBatchMutation.isPending ? <Loader2 size={15} className="animate-spin" /> : <Printer size={14} />}
                <span>Produzir & Etiquetar</span>
              </button>
            </div>
          </form>
        </div>
      )}

      <ValidityLabelModal
        lot={labelModalLot}
        onClose={() => setLabelModalLot(null)}
        onPrinted={(lotId) => mutations.markPrintedMutation.mutate(lotId)}
      />
    </div>
  );
}
