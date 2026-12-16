import { useState, useEffect, useMemo } from 'react';
import { Save, Loader2, Plus, Trash2, Check, Layers, Wine, Link2, Sparkles } from 'lucide-react';
import { useDragToScroll } from '../../hooks/useDragToScroll';
import { useMenu } from '../cardapio/useMenu';
import { MarketingModalHeaderActions } from './MarketingSectionModal';
import { LocalizedInput } from './LocalizedInput';
import { SiteImageField } from './SiteImageField';

const SPACE_TABS = [
  { id: 'space-1', label: 'Espaço 01 (Saunas & Piscina)', icon: Layers },
  { id: 'space-2', label: 'Espaço 02 (Lounge & Bar)', icon: Layers },
  { id: 'drinks', label: 'Nossos Drinks', icon: Wine }
];

export function MarketingSpacesTab({ config, saveConfigMutation, initialSpaceId = 'space-1' }) {
  const [activeSpaceId, setActiveSpaceId] = useState(initialSpaceId);
  const [spacesDraft, setSpacesDraft] = useState([]);
  const [savedNotice, setSavedNotice] = useState('');
  const [saveError, setSaveError] = useState('');

  const { state: menuState } = useMenu();
  const catalogDrinkOptions = useMemo(() => {
    const items = menuState.menuItems || [];
    return items
      .filter((item) => item.kind !== 'ADDITIONAL' && item.group !== 'Adicionais' && item.group !== 'Serviços')
      .sort((a, b) => {
        const aIsDrink = a.group === 'Bebidas' ? 0 : 1;
        const bIsDrink = b.group === 'Bebidas' ? 0 : 1;
        if (aIsDrink !== bIsDrink) return aIsDrink - bIsDrink;
        return String(a.name || '').localeCompare(String(b.name || ''));
      });
  }, [menuState.menuItems]);

  const catalogById = useMemo(
    () => new Map(catalogDrinkOptions.map((item) => [item.id, item])),
    [catalogDrinkOptions]
  );

  const tabsDrag = useDragToScroll('x');
  const contentDrag = useDragToScroll('y');

  useEffect(() => {
    setActiveSpaceId(initialSpaceId || 'space-1');
  }, [initialSpaceId]);

  useEffect(() => {
    if (!config?.spaces) return;
    setSpacesDraft(JSON.parse(JSON.stringify(config.spaces)));
  }, [config]);

  const currentIndex = spacesDraft.findIndex((s) => s.id === activeSpaceId);
  const currentSpace = currentIndex >= 0 ? spacesDraft[currentIndex] : null;

  if (!currentSpace) return null;

  const isDrinks = currentSpace.id === 'drinks';

  const updateCurrentSpace = (updater) => {
    setSpacesDraft((prev) =>
      prev.map((space, idx) => (idx === currentIndex ? updater(space) : space))
    );
  };

  const handleSave = () => {
    setSaveError('');
    setSavedNotice('');
    saveConfigMutation.mutate(
      { spaces: spacesDraft },
      {
        onSuccess: () => {
          setSavedNotice('Espaços e carta de drinks atualizados no site.');
          setTimeout(() => setSavedNotice(''), 3500);
        },
        onError: (err) => {
          setSaveError(err.response?.data?.error || 'Erro ao salvar espaços.');
        }
      }
    );
  };

  const addOverviewTag = () => {
    updateCurrentSpace((s) => ({
      ...s,
      overview: {
        ...s.overview,
        tags: [...(s.overview?.tags || []), { pt: '', en: '', es: '' }]
      }
    }));
  };

  const addZone = () => {
    updateCurrentSpace((s) => ({
      ...s,
      zones: [
        ...(s.zones || []),
        {
          id: `zone-${Date.now()}`,
          shortLabel: { pt: '', en: '', es: '' },
          title: { pt: '', en: '', es: '' },
          description: { pt: '', en: '', es: '' },
          atmosphere: { pt: '', en: '', es: '' },
          tags: [],
          imageUrl: '',
          imageAlt: { pt: '', en: '', es: '' }
        }
      ]
    }));
  };

  const addDrink = () => {
    updateCurrentSpace((s) => ({
      ...s,
      items: [
        ...(s.items || []),
        {
          id: `drink-${Date.now()}`,
          type: 'signature',
          catalogProductId: '',
          name: { pt: '', en: '', es: '' },
          ingredients: { pt: '', en: '', es: '' },
          imageUrl: '',
          imageAlt: { pt: '', en: '', es: '' }
        }
      ]
    }));
  };

  const applyCatalogInfoToDrink = (idx, product) => {
    if (!product) return;
    const ingText = Array.isArray(product.ingredients) && product.ingredients.length > 0
      ? product.ingredients.join(', ')
      : (product.description || '');

    updateCurrentSpace((s) => ({
      ...s,
      items: s.items.map((d, i) => {
        if (i !== idx) return d;
        return {
          ...d,
          name: {
            ...(d.name || { pt: '', en: '', es: '' }),
            pt: d.name?.pt || product.name
          },
          ingredients: {
            ...(d.ingredients || { pt: '', en: '', es: '' }),
            pt: ingText || d.ingredients?.pt || ''
          }
        };
      })
    }));
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 gap-5">
      <MarketingModalHeaderActions>
        <button
          type="button"
          disabled={saveConfigMutation.isPending}
          onClick={handleSave}
          className="btn-primary h-10! px-4! rounded-xl! shadow-md text-[13px]! font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap"
        >
          {saveConfigMutation.isPending ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
          <span>Publicar Alterações</span>
        </button>
      </MarketingModalHeaderActions>

      <div className="bg-solid-panel border border-solid-border-strong rounded-3xl p-3 shrink-0 shadow-sm">
        <div
          {...tabsDrag.dragProps}
          className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5 cursor-grab active:cursor-grabbing"
        >
          {SPACE_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeSpaceId === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSpaceId(tab.id)}
                className={`h-10 px-4 rounded-xl text-[13px] font-bold flex items-center gap-2 shrink-0 border transition-all cursor-pointer ${
                  isActive
                    ? 'bg-(--color-ink)! text-(--color-solid)! border-(--color-ink)! shadow-md'
                    : 'bg-(--color-solid-card)! border-(--color-solid-border-strong)! text-(--color-ink-muted)! hover:text-(--color-ink)! hover:border-(--color-ink)!'
                }`}
              >
                <Icon size={15} strokeWidth={isActive ? 2.5 : 2} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {saveError && (
        <div className="px-4 py-3 rounded-2xl bg-danger-soft border border-danger/30 text-danger text-xs font-bold shrink-0">
          {saveError}
        </div>
      )}

      {savedNotice && (
        <div className="px-4 py-3 rounded-2xl bg-success-soft border border-success/30 text-success text-xs font-bold flex items-center gap-2 shrink-0">
          <Check size={14} />
          <span>{savedNotice}</span>
        </div>
      )}

      <div
        {...contentDrag.dragProps}
        className="flex-1 min-h-0 overflow-y-auto no-scrollbar pr-1 pb-12 flex flex-col gap-6 cursor-grab active:cursor-grabbing"
      >

        <div className="surface-solid rounded-3xl p-6 border border-solid-border-strong flex flex-col gap-5 shadow-sm">
          <div className="border-b border-solid-border pb-4">
            <h3 className="text-sm font-bold text-ink">Capa do Capítulo & Identificação</h3>
            <p className="text-xs text-ink-muted mt-1">
              Alterar o nome curto atualiza automaticamente o menu, a barra de capítulos e as abas do tour no site.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <LocalizedInput
              label="Nome Curto (Menu & Barra)"
              value={currentSpace.shortName}
              onChange={(val) => updateCurrentSpace((s) => ({ ...s, shortName: val }))}
            />
            <LocalizedInput
              label="Nome Mobile"
              value={currentSpace.mobileShortName}
              onChange={(val) => updateCurrentSpace((s) => ({ ...s, mobileShortName: val }))}
            />

            {!isDrinks ? (
              <>
                <LocalizedInput
                  label="Área (m²)"
                  value={currentSpace.areaSqm}
                  onChange={(val) => updateCurrentSpace((s) => ({ ...s, areaSqm: val }))}
                />
                <LocalizedInput
                  label="Funcionamento"
                  value={currentSpace.hours}
                  onChange={(val) => updateCurrentSpace((s) => ({ ...s, hours: val }))}
                />
              </>
            ) : (
              <>
                <LocalizedInput
                  label="Título do Modal da Carta"
                  value={currentSpace.detailTitle}
                  onChange={(val) => updateCurrentSpace((s) => ({ ...s, detailTitle: val }))}
                />
                <LocalizedInput
                  label="Subtítulo da Carta"
                  value={currentSpace.detailDescription}
                  onChange={(val) => updateCurrentSpace((s) => ({ ...s, detailDescription: val }))}
                />
              </>
            )}

            <LocalizedInput
              label="Eyebrow da Capa"
              value={currentSpace.overview?.eyebrow}
              onChange={(val) => updateCurrentSpace((s) => ({ ...s, overview: { ...s.overview, eyebrow: val } }))}
            />
            <LocalizedInput
              label="Título da Capa"
              value={currentSpace.overview?.title}
              onChange={(val) => updateCurrentSpace((s) => ({ ...s, overview: { ...s.overview, title: val } }))}
            />
          </div>

          <LocalizedInput
            label="Descrição da Capa"
            multiline
            rows={3}
            value={currentSpace.overview?.description}
            onChange={(val) => updateCurrentSpace((s) => ({ ...s, overview: { ...s.overview, description: val } }))}
          />

          <LocalizedInput
            label="Texto do Botão (CTA)"
            value={currentSpace.overview?.ctaLabel}
            onChange={(val) => updateCurrentSpace((s) => ({ ...s, overview: { ...s.overview, ctaLabel: val } }))}
          />

          <div className="flex flex-col gap-3.5 pt-4 border-t border-solid-border">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                Tags de Destaque ({(currentSpace.overview?.tags || []).length})
              </span>
              <button
                type="button"
                onClick={addOverviewTag}
                className="btn-secondary h-9! px-3.5! rounded-xl! text-xs! font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus size={13} /> Adicionar Tag
              </button>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {(currentSpace.overview?.tags || []).map((tag, idx) => (
                <div key={idx} className="p-4 rounded-2xl bg-solid-panel border border-solid-border flex flex-col gap-2.5">
                  <div className="flex justify-between items-center">
                    <span className="text-[11px] font-bold uppercase text-ink-muted">Tag #{idx + 1}</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateCurrentSpace((s) => ({
                          ...s,
                          overview: {
                            ...s.overview,
                            tags: (s.overview?.tags || []).filter((_, i) => i !== idx)
                          }
                        }))
                      }
                      className="text-xs font-bold text-danger hover:underline cursor-pointer"
                    >
                      Remover
                    </button>
                  </div>
                  <LocalizedInput
                    value={tag}
                    onChange={(val) =>
                      updateCurrentSpace((s) => ({
                        ...s,
                        overview: {
                          ...s.overview,
                          tags: (s.overview?.tags || []).map((t, i) => (i === idx ? val : t))
                        }
                      }))
                    }
                  />
                </div>
              ))}
            </div>
          </div>
        </div>

        {!isDrinks ? (
          <div className="surface-solid rounded-3xl p-6 border border-solid-border-strong flex flex-col gap-5 shadow-sm">
            <div className="flex items-center justify-between gap-4 border-b border-solid-border pb-4">
              <div>
                <h3 className="text-sm font-bold text-ink">
                  Ambientes / Zonas do Tour ({currentSpace.zones?.length || 0})
                </h3>
                <p className="text-xs text-ink-muted mt-1">
                  Quantidade livre de zonas com foto e descrição multilíngue.
                </p>
              </div>
              <button
                type="button"
                onClick={addZone}
                className="btn-secondary h-9! px-4! rounded-xl! text-xs! font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Plus size={14} /> Adicionar Zona
              </button>
            </div>

            {(!currentSpace.zones || currentSpace.zones.length === 0) ? (
              <div className="py-10 text-center text-xs font-semibold text-ink-muted border border-dashed border-solid-border-strong rounded-2xl">
                Nenhuma zona cadastrada neste espaço. Clique em Adicionar Zona para começar.
              </div>
            ) : (
              <div className="flex flex-col gap-5">
                {currentSpace.zones.map((zone, idx) => (
                  <div key={zone.id || idx} className="p-5 rounded-2xl bg-solid-panel border border-solid-border flex flex-col gap-4">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-black uppercase tracking-wider text-accent">
                        Zona #{idx + 1} · {zone.shortLabel?.pt || zone.title?.pt || 'Nova Zona'}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateCurrentSpace((s) => ({
                            ...s,
                            zones: s.zones.filter((_, i) => i !== idx)
                          }))
                        }
                        className="text-xs font-bold text-danger hover:underline flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 size={13} /> Remover
                      </button>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      <LocalizedInput
                        label="Aba Curta"
                        value={zone.shortLabel}
                        onChange={(val) =>
                          updateCurrentSpace((s) => ({
                            ...s,
                            zones: s.zones.map((z, i) => (i === idx ? { ...z, shortLabel: val } : z))
                          }))
                        }
                      />
                      <LocalizedInput
                        label="Título da Zona"
                        value={zone.title}
                        onChange={(val) =>
                          updateCurrentSpace((s) => ({
                            ...s,
                            zones: s.zones.map((z, i) => (i === idx ? { ...z, title: val } : z))
                          }))
                        }
                      />
                    </div>

                    <LocalizedInput
                      label="Descrição"
                      multiline
                      rows={3}
                      value={zone.description}
                      onChange={(val) =>
                        updateCurrentSpace((s) => ({
                          ...s,
                          zones: s.zones.map((z, i) => (i === idx ? { ...z, description: val } : z))
                        }))
                      }
                    />

                    <LocalizedInput
                      label="Clima / Atmosfera"
                      value={zone.atmosphere}
                      onChange={(val) =>
                        updateCurrentSpace((s) => ({
                          ...s,
                          zones: s.zones.map((z, i) => (i === idx ? { ...z, atmosphere: val } : z))
                        }))
                      }
                      placeholder="Ex: Água morna · Luz subaquática · 24h"
                    />

                    <SiteImageField
                      label="Foto da Zona"
                      value={zone.imageUrl}
                      onChange={(url) =>
                        updateCurrentSpace((s) => ({
                          ...s,
                          zones: s.zones.map((z, i) => (i === idx ? { ...z, imageUrl: url } : z))
                        }))
                      }
                    />

                    <LocalizedInput
                      label="Texto Alternativo da Foto (Acessibilidade)"
                      value={zone.imageAlt}
                      onChange={(val) =>
                        updateCurrentSpace((s) => ({
                          ...s,
                          zones: s.zones.map((z, i) => (i === idx ? { ...z, imageAlt: val } : z))
                        }))
                      }
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="surface-solid rounded-3xl p-6 border border-solid-border-strong flex flex-col gap-5 shadow-sm">
            <div className="flex items-center justify-between gap-4 border-b border-solid-border pb-4">
              <div>
                <h3 className="text-sm font-bold text-ink">
                  Drinks da Carta ({currentSpace.items?.length || 0})
                </h3>
                <p className="text-xs text-ink-muted mt-1">
                  Exibição editorial sem preços. Vincule cada drink ao Cardápio do Vórtice para puxar os ingredientes automaticamente no detalhe do site.
                </p>
              </div>
              <button
                type="button"
                onClick={addDrink}
                className="btn-secondary h-9! px-4! rounded-xl! text-xs! font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Plus size={14} /> Adicionar Drink
              </button>
            </div>

            {(!currentSpace.items || currentSpace.items.length === 0) ? (
              <div className="py-10 text-center text-xs font-semibold text-ink-muted border border-dashed border-solid-border-strong rounded-2xl">
                Nenhum drink cadastrado na carta do site ainda.
              </div>
            ) : (
              <div className="flex flex-col gap-5">
                {currentSpace.items.map((drink, idx) => {
                  const linkedProduct = drink.catalogProductId
                    ? catalogById.get(drink.catalogProductId)
                    : null;

                  return (
                    <div key={drink.id || idx} className="p-5 rounded-2xl bg-solid-panel border border-solid-border flex flex-col gap-4">
                      <div className="flex items-center justify-between gap-3 flex-wrap">
                        <div className="flex items-center gap-3">
                          <span className="text-xs font-black uppercase text-accent">
                            Drink #{idx + 1}
                          </span>
                          <div className="flex items-center gap-1 bg-solid-card border border-solid-border-strong rounded-xl p-1">
                            <button
                              type="button"
                              onClick={() =>
                                updateCurrentSpace((s) => ({
                                  ...s,
                                  items: s.items.map((d, i) => (i === idx ? { ...d, type: 'signature' } : d))
                                }))
                              }
                              className={`h-7 px-3 rounded-lg text-[11px] font-bold border cursor-pointer transition-all ${
                                drink.type !== 'classic'
                                  ? 'bg-(--color-ink)! text-(--color-solid)! border-(--color-ink)! shadow-sm'
                                  : 'bg-transparent border-transparent text-(--color-ink-muted)! hover:text-(--color-ink)!'
                              }`}
                            >
                              Autoral
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateCurrentSpace((s) => ({
                                  ...s,
                                  items: s.items.map((d, i) => (i === idx ? { ...d, type: 'classic' } : d))
                                }))
                              }
                              className={`h-7 px-3 rounded-lg text-[11px] font-bold border cursor-pointer transition-all ${
                                drink.type === 'classic'
                                  ? 'bg-(--color-ink)! text-(--color-solid)! border-(--color-ink)! shadow-sm'
                                  : 'bg-transparent border-transparent text-(--color-ink-muted)! hover:text-(--color-ink)!'
                              }`}
                            >
                              Clássico
                            </button>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            updateCurrentSpace((s) => ({
                              ...s,
                              items: s.items.filter((_, i) => i !== idx)
                            }))
                          }
                          className="text-xs font-bold text-danger hover:underline flex items-center gap-1.5 cursor-pointer"
                        >
                          <Trash2 size={13} /> Remover
                        </button>
                      </div>

                      <div className="p-3.5 rounded-xl bg-solid-card border border-solid-border-strong flex flex-col gap-2.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <label className="text-[11px] font-bold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
                            <Link2 size={13} className="text-accent" />
                            <span>Vincular ao Cardápio do Vórtice (Opcional)</span>
                          </label>
                          {linkedProduct && (
                            <button
                              type="button"
                              onClick={() => applyCatalogInfoToDrink(idx, linkedProduct)}
                              className="text-[11px] font-bold text-accent hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              <Sparkles size={12} /> Copiar dados do Cardápio
                            </button>
                          )}
                        </div>

                        <select
                          value={drink.catalogProductId || ''}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            updateCurrentSpace((s) => ({
                              ...s,
                              items: s.items.map((d, i) =>
                                i === idx ? { ...d, catalogProductId: nextId } : d
                              )
                            }));
                          }}
                          className="pos-input h-10 text-xs font-semibold cursor-pointer"
                        >
                          <option value="">Sem vínculo com o Cardápio</option>
                          {catalogDrinkOptions.map((prod) => (
                            <option key={prod.id} value={prod.id}>
                              {prod.name} {prod.category ? `(${prod.category})` : ''}
                            </option>
                          ))}
                        </select>

                        {linkedProduct && (
                          <div className="text-[11px] text-ink-muted leading-relaxed flex flex-col gap-1 pt-1 border-t border-solid-border">
                            {linkedProduct.ingredients?.length > 0 ? (
                              <span>
                                <strong className="text-ink">Ingredientes puxados no site:</strong>{' '}
                                {linkedProduct.ingredients.join(', ')}
                              </span>
                            ) : (
                              <span>Este produto ainda não possui ingredientes cadastrados no Cardápio.</span>
                            )}
                            {linkedProduct.allergyAlert && (
                              <span className="text-warning font-semibold">
                                Alerta de alergia: {linkedProduct.allergyAlert}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <LocalizedInput
                        label="Nome do Drink"
                        value={drink.name}
                        onChange={(val) =>
                          updateCurrentSpace((s) => ({
                            ...s,
                            items: s.items.map((d, i) => (i === idx ? { ...d, name: val } : d))
                          }))
                        }
                      />

                      <LocalizedInput
                        label="Ingredientes & Notas"
                        multiline
                        rows={2}
                        value={drink.ingredients}
                        onChange={(val) =>
                          updateCurrentSpace((s) => ({
                            ...s,
                            items: s.items.map((d, i) => (i === idx ? { ...d, ingredients: val } : d))
                          }))
                        }
                      />

                      <SiteImageField
                        label="Foto do Drink"
                        value={drink.imageUrl}
                        onChange={(url) =>
                          updateCurrentSpace((s) => ({
                            ...s,
                            items: s.items.map((d, i) => (i === idx ? { ...d, imageUrl: url } : d))
                          }))
                        }
                      />

                      <LocalizedInput
                        label="Texto Alternativo da Foto"
                        value={drink.imageAlt}
                        onChange={(val) =>
                          updateCurrentSpace((s) => ({
                            ...s,
                            items: s.items.map((d, i) => (i === idx ? { ...d, imageAlt: val } : d))
                          }))
                        }
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
