import { useState } from 'react';
import { Truck, Plus, Edit2, MapPin, Phone, Clock, Wallet, X, Loader2 } from 'lucide-react';
import { useDragToScroll } from '../../hooks/useDragToScroll';
import { formatCurrency } from '../checkin/useCheckIn';

const INITIAL_SUPPLIER = {
  id: null,
  name: '',
  branchName: '',
  taxId: '',
  contactName: '',
  whatsapp: '',
  email: '',
  paymentTerms: '',
  minOrderValue: '',
  leadTimeDays: '',
  pickupAddress: '',
  notes: ''
};

export function ProcurementSuppliersTab({ suppliers = [], isLoading, onSave, isSaving, error }) {
  const [editing, setEditing] = useState(null);
  const listDrag = useDragToScroll('y');
  const modalDrag = useDragToScroll('y');

  const handleOpenNew = () => setEditing(INITIAL_SUPPLIER);

  const handleOpenEdit = (sup) => {
    setEditing({
      id: sup.id,
      name: sup.name || '',
      branchName: sup.branchName || '',
      taxId: sup.taxId || '',
      contactName: sup.contactName || '',
      whatsapp: sup.whatsapp || '',
      email: sup.email || '',
      paymentTerms: sup.paymentTerms || '',
      minOrderValue: sup.minOrderValue !== null && sup.minOrderValue !== undefined ? String(sup.minOrderValue) : '',
      leadTimeDays: sup.leadTimeDays !== null && sup.leadTimeDays !== undefined ? String(sup.leadTimeDays) : '',
      pickupAddress: sup.pickupAddress || '',
      notes: sup.notes || ''
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!editing?.name?.trim()) return;
    onSave(editing, {
      onSuccess: () => setEditing(null)
    });
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 gap-4">
      <div className="flex items-center justify-between gap-3 shrink-0">
        <div>
          <h3 className="text-sm font-bold text-ink">Fornecedores & Filiais de Retirada</h3>
          <p className="text-xs text-ink-muted">
            Condições comerciais, pedido mínimo, prazo de entrega e endereço de retirada utilizados no comparador.
          </p>
        </div>
        <button
          type="button"
          onClick={handleOpenNew}
          className="btn-primary h-10! px-4! rounded-xl! text-xs! font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <Plus size={15} /> Novo Fornecedor
        </button>
      </div>

      <div
        {...listDrag.dragProps}
        className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-8 cursor-grab active:cursor-grabbing"
      >
        {isLoading ? (
          <div className="py-12 flex justify-center"><Loader2 size={24} className="animate-spin text-accent" /></div>
        ) : suppliers.length === 0 ? (
          <div className="py-12 text-center text-sm text-ink-muted border border-dashed border-solid-border-strong rounded-2xl">
            Nenhum fornecedor cadastrado ainda.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {suppliers.map((sup) => (
              <div key={sup.id} className="surface-solid rounded-3xl p-5 border border-solid-border flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
                      <Truck size={18} />
                    </div>
                    <div className="min-w-0">
                      <strong className="text-sm font-bold text-ink block truncate">{sup.name}</strong>
                      <span className="text-[11px] text-ink-muted block truncate">
                        {sup.branchName || sup.taxId || 'Fornecedor cadastrado'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(sup)}
                    className="w-8 h-8 rounded-lg bg-solid-panel hover:bg-accent hover:text-white border border-solid-border text-ink-muted flex items-center justify-center cursor-pointer transition-colors shrink-0"
                    title="Editar fornecedor"
                  >
                    <Edit2 size={13} />
                  </button>
                </div>

                <div className="flex flex-wrap gap-2 text-[11px] font-semibold text-ink-muted">
                  {sup.minOrderValue !== null && sup.minOrderValue !== undefined && Number(sup.minOrderValue) > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-solid-panel border border-solid-border flex items-center gap-1">
                      <Wallet size={11} className="text-accent" /> Mín. {formatCurrency(sup.minOrderValue)}
                    </span>
                  )}
                  {sup.leadTimeDays !== null && sup.leadTimeDays !== undefined && (
                    <span className="px-2.5 py-1 rounded-lg bg-solid-panel border border-solid-border flex items-center gap-1">
                      <Clock size={11} className="text-warning" /> {sup.leadTimeDays}d prazo
                    </span>
                  )}
                  {sup.whatsapp && (
                    <span className="px-2.5 py-1 rounded-lg bg-solid-panel border border-solid-border flex items-center gap-1">
                      <Phone size={11} className="text-success" /> {sup.whatsapp}
                    </span>
                  )}
                </div>

                {sup.pickupAddress && (
                  <span className="text-[11px] text-ink-muted flex items-start gap-1.5 leading-snug">
                    <MapPin size={12} className="shrink-0 mt-0.5 text-ink-muted" />
                    <span className="line-clamp-2">{sup.pickupAddress}</span>
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {editing && (
        <div
          className="fixed inset-0 z-80 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setEditing(null)}
        >
          <form
            {...modalDrag.dragProps}
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmit}
            className="surface-solid border border-solid-border-strong rounded-3xl p-6 w-full max-w-2xl max-h-[85vh] overflow-y-auto no-scrollbar flex flex-col gap-4 shadow-2xl cursor-grab active:cursor-grabbing"
          >
            <div className="flex items-center justify-between border-b border-solid-border pb-3">
              <h3 className="text-base font-bold text-ink">
                {editing.id ? 'Editar Fornecedor' : 'Novo Fornecedor'}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="w-8 h-8 rounded-full bg-solid-panel text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-ink-muted">Nome / Razão Social *</label>
                <input required type="text" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="Ex: GRF Distribuidora" className="pos-input font-semibold" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-ink-muted">Filial / Unidade</label>
                <input type="text" value={editing.branchName} onChange={(e) => setEditing({ ...editing, branchName: e.target.value })} placeholder="Ex: Barra / Zona Sul" className="pos-input font-semibold" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-ink-muted">CNPJ</label>
                <input type="text" value={editing.taxId} onChange={(e) => setEditing({ ...editing, taxId: e.target.value })} placeholder="00.000.000/0001-00" className="pos-input font-semibold tabular-nums" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-ink-muted">Contato / Vendedor</label>
                <input type="text" value={editing.contactName} onChange={(e) => setEditing({ ...editing, contactName: e.target.value })} placeholder="Nome do representante" className="pos-input font-semibold" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-ink-muted">WhatsApp</label>
                <input type="text" value={editing.whatsapp} onChange={(e) => setEditing({ ...editing, whatsapp: e.target.value })} placeholder="(21) 99999-9999" className="pos-input font-semibold" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-ink-muted">Condição de Pagamento</label>
                <input type="text" value={editing.paymentTerms} onChange={(e) => setEditing({ ...editing, paymentTerms: e.target.value })} placeholder="Ex: PIX à vista / Boleto 14d" className="pos-input font-semibold" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-ink-muted">Pedido Mínimo (R$)</label>
                <input type="text" inputMode="decimal" value={editing.minOrderValue} onChange={(e) => setEditing({ ...editing, minOrderValue: e.target.value.replace(',', '.').replace(/[^0-9.]/g, '') })} placeholder="0.00" className="pos-input font-bold tabular-nums text-right" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-ink-muted">Prazo de Entrega (dias)</label>
                <input type="number" min="0" max="365" value={editing.leadTimeDays} onChange={(e) => setEditing({ ...editing, leadTimeDays: e.target.value })} placeholder="Ex: 2" className="pos-input font-bold tabular-nums" />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-ink-muted">Endereço / Rota de Retirada (Referência)</label>
              <input type="text" value={editing.pickupAddress} onChange={(e) => setEditing({ ...editing, pickupAddress: e.target.value })} placeholder="Ex: Av. das Américas, km 12 - Galpão 4" className="pos-input font-semibold" />
            </div>

            {error && (
              <div className="text-xs font-bold text-danger bg-danger-soft border border-danger/30 px-3.5 py-2.5 rounded-xl">
                {error}
              </div>
            )}

            <div className="flex items-center gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="flex-1 h-11 rounded-xl bg-solid-panel border border-solid-border text-ink text-xs font-bold cursor-pointer">
                Cancelar
              </button>
              <button type="submit" disabled={isSaving} className="flex-1 btn-primary h-11! rounded-xl! text-xs! font-bold cursor-pointer">
                {isSaving ? <Loader2 size={15} className="animate-spin" /> : 'Salvar Fornecedor'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
