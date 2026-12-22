import { ModuleChatButton } from '../dashboard/WorkspaceNavigation';
import { useEffect, useId, useRef, useState } from 'react';
import { ArrowLeft, Plus, X } from 'lucide-react';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { MenuList } from './MenuList';
import { MenuForm } from './MenuForm';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../services/api';
import { useMenu, INITIAL_FORM, MENU_GROUPS } from './useMenu';
import { getMenuCategories, isNfcTagName, normalizeCategory } from './menuCategories';

export function MenuModal({ onClose }) {
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(null, onClose, { verticalInset: 0 });
  const { state, actions, mutations } = useMenu();
  const { viewMode, formData, error, menuItems = [], isLoading, isError, refetch } = state;
  const { data: savedCategories = [] } = useQuery({
    queryKey: ['menuCategories'],
    queryFn: async () => (await api.get('/catalog/categories')).data
  });
  const titleId = useId();
  const backRef = useRef(null);
  const [group, setGroup] = useState('Bebidas');
  const [category, setCategory] = useState('Todos');
  const isForm = viewMode === 'form';
  const saving = mutations.saveMutation.isPending;
  const filtered = menuItems.filter((item) => item.group === group && (category === 'Todos' || item.category === category));

  useEffect(() => {
    const opener = document.activeElement;
    backRef.current?.focus({ preventScroll: true });
    return () => { if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true }); };
  }, []);

  function back() {
    if (saving) return;
    actions.setError('');
    actions.setViewMode('list');
    backRef.current?.focus({ preventScroll: true });
  }

  function handleKey(event) {
    if (event.key === 'Escape' && isForm) {
      if (event.target instanceof Element && CSS.supports('selector(:open)') && event.target.matches('select:open')) return;
      event.preventDefault();
      event.stopPropagation();
      back();
    }
    if (event.key !== 'Tab') return;
    const controls = Array.from(modalRef.current?.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex="0"]') || [])
      .filter((element) => element.getClientRects().length);
    if (!controls.length || document.activeElement !== (event.shiftKey ? controls[0] : controls.at(-1))) return;
    event.preventDefault();
    (event.shiftKey ? controls.at(-1) : controls[0]).focus();
  }

  function edit(item) {
    actions.setError('');
    actions.setFormData(item ? {
      ...INITIAL_FORM, ...item,
      originalGroup: item.group,
      price: item.price?.toString() ?? '',
      vipPrice: item.vipPrice?.toString() ?? '',
      ingredients: item.ingredients?.length ? item.ingredients : [''],
      stockComponents: item.stockComponents || [],
      isAvailable: item.isDraft ? true : (item.manualAvailable ?? item.isAvailable)
    } : { ...INITIAL_FORM, group, category: category === 'Todos' ? '' : category });
    actions.setViewMode('form');
    backRef.current?.focus({ preventScroll: true });
  }

  function save(event) {
    event.preventDefault();
    if (saving) return;
    if (!formData.name?.trim()) return actions.setError('Informe o nome do produto.');
    if (isNfcTagName(formData.name) && formData.group !== 'Adicionais') return actions.setError('Cadastre a TAG NFC no grupo Adicionais.');
    const selectedCategory = normalizeCategory(formData.category);
    if (!selectedCategory && (!formData.id || !formData.originalGroup || formData.group !== formData.originalGroup)) {
      return actions.setError('Selecione ou crie uma categoria.');
    }
    if (selectedCategory.toLocaleLowerCase('pt-BR') === 'todos') return actions.setError('Escolha um nome diferente de Todos.');
    const categoryOptions = getMenuCategories([...savedCategories, ...menuItems], formData.group);
    const match = categoryOptions.find((option) => option.localeCompare(selectedCategory, 'pt-BR', { sensitivity: 'base' }) === 0);
    const { originalGroup, ...product } = formData;
    mutations.saveMutation.mutate({ ...product, category: match ?? selectedCategory }, {
      onSuccess: () => { setGroup(formData.group); setCategory('Todos'); backRef.current?.focus({ preventScroll: true }); }
    });
  }

  return (
    <div ref={backdropRef} className="operation-viewport fixed inset-0 z-50"
      onClick={(event) => { if (event.target === backdropRef.current && !saving) triggerClose(); }}>
      <div ref={modalRef} className="operation-window menu-window relative w-full min-w-0"
        role="dialog" aria-modal="true" aria-labelledby={titleId} onKeyDown={handleKey}>
        <div ref={contentRef} className="operation-shell" style={{ opacity: 0 }}>
          <header className="operation-header lost-header">
            <button ref={backRef} type="button" className="operation-close cursor-pointer" disabled={saving}
              aria-label={isForm ? 'Voltar para o cardápio' : 'Fechar Cardápio PDV'} onClick={isForm ? back : triggerClose}>
              {isForm ? <ArrowLeft size={18} aria-hidden="true" /> : <X size={18} aria-hidden="true" />}
            </button>
            <div className="min-w-0">
              <h1 id={titleId} className="operation-title">{isForm ? (formData.id ? 'Editar produto' : 'Novo produto') : 'Cardápio PDV'}</h1>
              {!isForm && <p className="operation-subtitle">Produtos, preços e ficha técnica</p>}
            </div>
            {!isForm && <button type="button" aria-label="Novo produto" title="Novo produto" className="btn-primary lost-new" onClick={() => edit(null)}>
              <Plus size={16} aria-hidden="true" /><span className="workspace-action-label">Novo produto</span>
            </button>}
            <ModuleChatButton />
          </header>

          <div className={isForm ? 'hidden' : 'lost-list-host'}>
            <MenuList items={filtered} allItems={menuItems} isLoading={isLoading} isError={isError} onRetry={refetch} error={error}
              activeGroup={group} setActiveGroup={(next) => { setGroup(next); setCategory('Todos'); }}
              activeCategory={category} setActiveCategory={setCategory}
              categories={getMenuCategories([...savedCategories, ...menuItems], group)}
              onEdit={edit} onToggleAvailability={(id) => mutations.toggleAvailabilityMutation.mutate(id)}
              isTogglePending={mutations.toggleAvailabilityMutation.isPending}
              onDelete={(id) => mutations.deleteMutation.mutate(id)}
              isDeletePending={mutations.deleteMutation.isPending} />
          </div>
          {isForm && <MenuForm formData={formData} setFormData={actions.setFormData}
            onSave={save} isPending={saving} error={error}
            categoryOptions={getMenuCategories([...savedCategories, ...menuItems], formData.group)} groupOptions={MENU_GROUPS}
            setGroup={(next) => actions.setFormData((previous) => ({
              ...previous, group: next, category: '',
              fulfillmentStation: next === 'Adicionais' || next === 'Serviços' ? 'NONE' : previous.fulfillmentStation === 'NONE' ? 'SOFT' : previous.fulfillmentStation
            }))} />}
        </div>
      </div>
    </div>
  );
}
