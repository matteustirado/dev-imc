import { Gift, Minus, Plus, Search, X } from 'lucide-react';
import { WristbandReplacement } from './WristbandReplacement';
import { formatCurrency } from '../checkin/useCheckIn';

const normalize = (value) => String(value || '').trim().normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function ConsumptionCanvas({ consumo, section, disabled }) {
  const { state, actions } = consumo;
  const additional = section === 'additional';
  const label = additional ? 'Buscar adicionais' : 'Buscar no Bar & Cozinha';
  const search = additional ? state.additionalSearch : state.consumptionSearch;
  const setSearch = additional ? actions.setAdditionalSearch : actions.setConsumptionSearch;
  const catalog = additional ? state.additionalCatalog : state.consumptionCatalog;
  const quantities = additional ? state.additionalQuantities : state.consumptionQuantities;
  const changeQty = additional ? actions.updateAdditionalQty : actions.updateConsumptionQty;
  const query = normalize(search);
  const tagProduct = additional ? catalog.find((item) => item.requiresNfcReplacement) : null;
  const showTag = tagProduct && (!query || normalize('TAG NFC pulseira troca').includes(query));
  const visible = additional && !query ? [] : catalog.filter((item) =>
    !item.requiresNfcReplacement && normalize([item.name, item.category, item.description].filter(Boolean).join(' ')).includes(query)
  );

  return (
    <section className="grid min-w-0 gap-2" aria-label={additional ? 'Adicionais' : 'Bar & Cozinha'}>
      <div className="history-search w-full">
        <Search size={16} aria-hidden="true" />
        <input className="history-search-input" type="search" value={search} aria-label={label} placeholder={label}
          onChange={(event) => setSearch(event.target.value)} />
        {search && <button type="button" className="history-clear" aria-label="Limpar busca" onClick={() => setSearch('')}>
          <X size={16} aria-hidden="true" />
        </button>}
      </div>
      {showTag && <WristbandReplacement consumo={consumo} product={tagProduct} disabled={disabled} />}
      {state.isLoadingMenu ? <p role="status" className="p-3 text-sm text-work-muted">Carregando itens…</p>
        : additional && !query ? <p className="p-3 text-sm text-work-muted">Busque um adicional pelo nome.</p>
        : !visible.length ? (showTag ? null : <p role="status" className="p-3 text-sm text-work-muted">Nenhum item encontrado.</p>)
        : <ul className="grid gap-2">
          {visible.map((item) => {
            const quantity = quantities[item.id] || 0;
            const free = state.freeAllowanceMap.get(item.id) || 0;
            const promo = !additional && actions.getProductAutoPromo(item);
            return (
              <li key={item.id} className="consumption-row surface-solid rounded-xl border border-solid-border p-2.5">
                <div className="flex min-w-0 gap-2 items-center">
                  <span className="lost-thumb">
                    {item.imageBase64 ? <img src={item.imageBase64} alt="" loading="lazy" draggable={false} />
                      : <Gift size={15} aria-hidden="true" />}
                  </span>
                  <div className="min-w-0">
                    <strong className="lost-ellipsis text-sm" title={item.name}>{item.name}</strong>
                    <small className="block tabular text-work-muted">{formatCurrency(actions.getEffectivePrice(item))}
                      {free > 0 && <span className="ml-1 text-success">· {free} cortesia</span>}
                      {promo && <span className="ml-1 text-warning-strong">· {promo.badgeLabel || 'Promoção'}</span>}
                    </small>
                    {item.allergyAlert && <small className="block text-warning-strong">{item.allergyAlert}</small>}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {quantity > 0 && <>
                    <button type="button" className="lost-icon" disabled={disabled} aria-label={'Retirar ' + item.name}
                      onClick={() => changeQty(item.id, -1)}><Minus size={15} aria-hidden="true" /></button>
                    <span className="tabular text-sm" aria-label="Quantidade">{quantity}</span>
                  </>}
                  <button type="button" className="lost-icon" aria-label={'Adicionar ' + item.name}
                    disabled={disabled || (item.availableUnits != null && quantity >= item.availableUnits)}
                    onClick={() => changeQty(item.id, 1)}><Plus size={15} aria-hidden="true" /></button>
                </div>
              </li>
            );
          })}
        </ul>}
    </section>
  );
}
