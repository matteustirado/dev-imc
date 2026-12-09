import { useState, useMemo, useEffect } from 'react';
import { X, ArrowLeft, Plus } from 'lucide-react';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { MenuList } from './MenuList';
import { MenuForm } from './MenuForm';
import { useMenu, INITIAL_FORM, MENU_GROUPS } from './useMenu';

export function MenuModal({ originRect, onClose }) {
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose);

  const { state, actions, mutations } = useMenu();
  const { viewMode, formData, error, menuItems, isLoading } = state;

  const [activeGroup, setActiveGroup] = useState('Bebidas');
  const [activeCategory, setActiveCategory] = useState('Todos');

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        if (viewMode === 'form') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          actions.setViewMode('list');
          actions.setFormData(INITIAL_FORM);
        } else {
          e.stopPropagation();
          triggerClose();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [viewMode, triggerClose, actions]);

  const filteredItems = useMemo(() => {
    if (!menuItems) return [];
    if (activeGroup === 'Descontos') {
      if (activeCategory === 'Todos') {
        return menuItems.filter((item) => item.promotions && item.promotions.length > 0);
      }
      return menuItems.filter((item) => item.promotions?.includes(activeCategory));
    }
    let filtered = menuItems.filter((item) => item.group === activeGroup);
    if (activeCategory !== 'Todos') {
      filtered = filtered.filter((item) => item.category === activeCategory);
    }
    return filtered;
  }, [menuItems, activeGroup, activeCategory]);

  const handleSave = (e) => {
    if (e?.preventDefault) e.preventDefault();
    actions.setError('');

    if (!formData.name || !formData.price) {
      actions.setError('Nome e Preço são obrigatórios.');
      return;
    }

    mutations.saveMutation.mutate(formData);
  };

  const handleEdit = (item) => {
    const isServiceOrAdd = item.group === 'Adicionais' || item.group === 'Serviços';
    actions.setFormData({
      id: item.id,
      name: item.name || '',
      description: item.description || '',
      ingredients: item.ingredients?.length > 0 ? item.ingredients : [''],
      stockComponents: item.stockComponents?.length > 0 ? item.stockComponents : [],
      allergyAlert: item.allergyAlert || '',
      group: item.group || 'Bebidas',
      category: item.category || 'Outros',
      fulfillmentStation: item.fulfillmentStation || (isServiceOrAdd ? 'NONE' : 'SOFT'),
      preparationMethod: item.preparationMethod || '',
      price: item.price?.toString() || '',
      vipPrice: item.vipPrice?.toString() || '',
      isAvailable: item.isAvailable,
      isActive: item.isActive,
      imageBase64: item.imageBase64 || null,
      promotions: item.promotions || []
    });
    actions.setError('');
    actions.setViewMode('form');
  };

  const handleAddNew = () => {
    actions.setFormData(INITIAL_FORM);
    actions.setError('');
    actions.setViewMode('form');
  };

  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/70 backdrop-blur-md"
      onClick={(e) => { if (e.target === backdropRef.current) triggerClose(); }}
    >
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="surface-glass-card relative w-full max-w-6xl h-[90vh] rounded-4xl flex flex-col overflow-hidden shadow-2xl"
      >
        <div ref={contentRef} className="flex-1 flex flex-col w-full h-full min-h-0 bg-[radial-gradient(circle_at_top_right,rgba(0,122,255,0.03)_0%,transparent_60%)] relative" style={{ opacity: 0 }}>

          <div className="flex justify-between items-center px-8 py-5 border-b border-current/10 bg-current/5 shrink-0">
            <div className="flex items-center gap-5">
              {viewMode === 'form' ? (
                <button type="button" onClick={() => actions.setViewMode('list')} className="btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer">
                  <ArrowLeft size={18} strokeWidth={2.5} />
                </button>
              ) : (
                <button type="button" onClick={triggerClose} className="btn-secondary w-10 h-10 p-0 rounded-full flex items-center justify-center cursor-pointer">
                  <X size={18} strokeWidth={2.5} />
                </button>
              )}

              <div>
                <h1 className="text-xl font-bold tracking-tight leading-tight">
                  {viewMode === 'list' ? 'Gestão de Cardápio' : (formData.id ? 'Editar Produto' : 'Novo Produto')}
                </h1>
                <p className="text-xs opacity-60 mt-0.5">
                  {viewMode === 'list' ? 'Controle de Preços, Disponibilidade e Descontos' : 'Ajuste valores, receita de preparo e visibilidade no PDV'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-6">
              {viewMode === 'list' && (
                <button
                  onClick={handleAddNew}
                  className="btn-primary h-10! px-5! rounded-xl! shadow-md text-[13px]! whitespace-nowrap"
                >
                  <Plus size={16} /> Novo Produto
                </button>
              )}
              <div className="hidden md:flex flex-col items-end border-l border-current/10 pl-6">
                <span className="text-xs font-semibold uppercase tracking-wider opacity-60">Operação</span>
                <span className="text-sm font-bold text-accent tabular">Catálogo Global</span>
              </div>
            </div>
          </div>

          <div className="flex-1 min-h-0 relative">
            <div className={`absolute inset-0 flex flex-col transition-all duration-300 ease-out p-8 ${viewMode === 'list' ? 'translate-x-0 opacity-100 z-10' : '-translate-x-8 opacity-0 pointer-events-none'}`}>
              <MenuList
                items={filteredItems}
                allItems={menuItems || []}
                isLoading={isLoading}
                activeGroup={activeGroup}
                setActiveGroup={(group) => { setActiveGroup(group); setActiveCategory('Todos'); }}
                activeCategory={activeCategory}
                setActiveCategory={setActiveCategory}
                menuGroups={MENU_GROUPS}
                onEdit={handleEdit}
                onToggleAvailability={(id) => mutations.toggleAvailabilityMutation.mutate(id)}
                isTogglePending={mutations.toggleAvailabilityMutation.isPending}
                onDelete={(id) => mutations.deleteMutation.mutate(id)}
                isDeletePending={mutations.deleteMutation.isPending}
                onAddPromo={(id, promo) => mutations.togglePromoMutation.mutate({ id, promo, action: 'add' })}
                onRemovePromo={(id, promo) => mutations.togglePromoMutation.mutate({ id, promo, action: 'remove' })}
              />
            </div>

            <div className={`absolute inset-0 flex flex-col transition-all duration-300 ease-out p-8 ${viewMode === 'form' ? 'translate-x-0 opacity-100 z-20' : 'translate-x-8 opacity-0 pointer-events-none'}`}>
              <MenuForm
                formData={formData}
                setFormData={actions.setFormData}
                onSave={handleSave}
                isPending={mutations.saveMutation.isPending}
                error={error}
                categoryOptions={MENU_GROUPS[formData.group] || []}
                setGroup={(group) => {
                  const defaultCat = MENU_GROUPS[group]?.[0] || 'Outros';
                  const isServiceOrAdd = group === 'Adicionais' || group === 'Serviços';
                  const nextStation = isServiceOrAdd
                    ? 'NONE'
                    : (formData.fulfillmentStation === 'NONE' ? 'SOFT' : formData.fulfillmentStation);
                  actions.setFormData({
                    ...formData,
                    group,
                    category: defaultCat,
                    fulfillmentStation: nextStation
                  });
                }}
                groupOptions={Object.keys(MENU_GROUPS).filter((g) => g !== 'Descontos')}
              />
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}