import { useRef, useState } from 'react';
import { Camera, Plus, X, Eye, EyeOff, Monitor, Printer, LockKeyhole, Link2 } from 'lucide-react';
import { GlassDatePicker } from '../common/GlassDatePicker';
import { useScrollGrab } from '../../hooks/useScrollGrab';
import { WEEK_DAYS } from './useSystem';

function Card({ title, action, children }) {
  return <section className="system-card voucher-work"><div className="system-card-head"><h3>{title}</h3>{action}</div>{children}</section>;
}
function Field({ label, value, onChange, type = 'text', numeric = false, ...props }) {
  return <label className="system-field"><span>{label}</span><input {...props} className="pos-input" type={type} inputMode={numeric ? 'decimal' : undefined} value={value ?? ''} onChange={e => onChange(numeric ? e.target.value.replace(/[^0-9.,]/g, '') : e.target.value)} /></label>;
}
function Switch({ label, description, checked, onChange }) {
  return <div className="system-switch-row"><div><strong>{label}</strong>{description && <small>{description}</small>}</div><button type="button" role="switch" aria-label={label} aria-checked={Boolean(checked)} className="system-switch" onClick={() => onChange(!checked)}><span /></button></div>;
}
function Add({ label, onClick }) {
  return <button type="button" className="voucher-secondary system-add" onClick={onClick}><Plus size={16} aria-hidden="true" />{label}</button>;
}
function Remove({ label, onClick }) {
  return <button type="button" className="voucher-secondary system-remove text-danger" aria-label={label} title={label} onClick={onClick}><X size={17} aria-hidden="true" /></button>;
}
function Logo({ value, onChange }) {
  const input = useRef(null);
  const revision = useRef(0);
  const [error, setError] = useState('');
  async function handleFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const request = ++revision.current;
    setError('');
    if (!/^image\/(png|jpe?g|webp|gif)$/i.test(file.type) || !file.size || file.size > 5 * 1024 * 1024) {
      setError('Escolha um PNG, JPG, WebP ou GIF de até 5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => { if (revision.current === request) setError('Não foi possível ler a imagem.'); };
    reader.onload = async () => {
      try {
        const image = new Image();
        image.src = String(reader.result);
        await image.decode();
        if (revision.current === request) onChange(String(reader.result));
      } catch {
        if (revision.current === request) setError('Não foi possível abrir a imagem.');
      }
    };
    reader.readAsDataURL(file);
  }
  return <><div className="system-logo-row"><button className="system-logo" type="button" aria-label="Selecionar logo" onClick={() => input.current?.click()}>{value ? <img src={value} alt="Logo da unidade" /> : <Camera size={25} />}</button><div className="system-logo-label"><strong>Logotipo</strong><small>Usado nos comprovantes e recibos.</small></div><button className="voucher-secondary" type="button" onClick={() => input.current?.click()}>{value ? 'Substituir' : 'Selecionar'}</button>{value && <Remove label="Remover logo" onClick={() => { revision.current++; onChange(null); }} />}<input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={handleFile} /></div>{error && <p role="alert" className="text-danger text-xs">{error}</p>}</>;
}
const newId = prefix => prefix + '-' + crypto.randomUUID();
const isOvernight = (start, end) => start && end && start > end;
export function SystemSettings({ formData, setFormData, activeTab, terminalContent }) {
  const drag = useScrollGrab({ axis: 'y', allowButtons: true });
  const set = (key, value) => setFormData(old => ({ ...old, [key]: value }));
  const changeRule = (list, id, field, value) => setFormData(old => ({ ...old, [list]: (old[list] || []).map(rule => rule.id === id ? { ...rule, [field]: value } : rule) }));
  const addRule = (list, item) => setFormData(old => ({ ...old, [list]: [...(old[list] || []), item] }));
  const removeRule = (list, id) => setFormData(old => ({ ...old, [list]: (old[list] || []).filter(rule => rule.id !== id) }));
  const field = (key, label, props = {}) => <Field key={key} label={label} value={formData[key]} onChange={value => set(key, value)} {...props} />;
  const toggle = (key, label, description) => <Switch key={key} label={label} description={description} checked={formData[key]} onChange={value => set(key, value)} />;
  const priceVisible = formData.publicPricingVisible === true;
  const singlePrice = formData.singlePriceEnabled === true;
  const renderWindow = (rule, list, weekly) => <article key={rule.id} className="system-rule">
    {weekly && <div className="system-rule-days"><div className="system-day-grid">{WEEK_DAYS.map(day => <button key={day.key} type="button" className="voucher-secondary" aria-label={day.label} aria-pressed={(rule.weekdays || []).includes(day.key)} onClick={() => changeRule(list, rule.id, 'weekdays', (rule.weekdays || []).includes(day.key) ? rule.weekdays.filter(d => d !== day.key) : [...(rule.weekdays || []), day.key])}>{day.short}</button>)}</div><Remove label="Remover regra semanal" onClick={() => removeRule(list, rule.id)} /></div>}
    <div className={weekly ? 'system-rule-fields weekly' : 'system-rule-fields holiday'}>
      {weekly && <Field label="Nome da regra (opcional)" value={rule.name} onChange={v => changeRule(list, rule.id, 'name', v)} />}
      <Field label="Início" type="time" value={rule.start} onChange={v => changeRule(list, rule.id, 'start', v)} />
      <Field label="Fim" type="time" value={rule.end} onChange={v => changeRule(list, rule.id, 'end', v)} />
      <Field label="Valor (R$)" numeric value={rule.price} onChange={v => changeRule(list, rule.id, 'price', v)} placeholder="0,00" />
      {!weekly && <Remove label="Remover faixa de feriado" onClick={() => removeRule(list, rule.id)} />}
    </div>{isOvernight(rule.start, rule.end) && <small className="system-muted">Inclui madrugada</small>}
  </article>;
  return <div className="system-scroll" {...drag}>
    {activeTab === 'general' && <>
      <Card title="Identidade da unidade"><div className="system-fields">{field('companyName', 'Nome da empresa')}{field('cnpj', 'CNPJ')}<label className="system-field"><span>Endereço</span><textarea className="pos-input system-address" rows={2} value={formData.address || ''} onChange={e => set('address', e.target.value)} /></label>{field('contactPhone', 'Telefone')}</div></Card>
      <Card title="Identidade dos comprovantes"><Logo value={formData.companyLogoBase64} onChange={value => set('companyLogoBase64', value)} /></Card>
      <Card title="Integrações"><div className="system-info-row"><Link2 size={17} /><span>Sólides RH e DP</span><small>Gestão de Pessoas</small></div><div className="system-info-row"><Link2 size={17} /><span>Site institucional</span><small>Marketing</small></div></Card>
    </>}
    {activeTab === 'pricing' && <>
      <Card title="Publicação no site"><div className="system-public-policy"><span className="system-policy-icon">{priceVisible ? <Eye size={21} /> : <EyeOff size={21} />}</span><div><strong>{priceVisible ? 'Preços publicados' : 'Em breve'}</strong><small>{priceVisible ? (singlePrice ? 'O site exibe o preço único.' : 'A tabela pública exibe as tarifas vigentes.') : (singlePrice ? 'O card de preço único exibe Em breve.' : 'Dias e períodos continuam visíveis, sem valores.')}</small></div></div>{toggle('publicPricingVisible', 'Publicar preços no site', 'Desative para retirar apenas os valores do site. As tarifas internas não serão alteradas.')}</Card>
      <Card title="Entrada e desconto">{toggle('singlePriceEnabled', 'Preço único', 'Usa um valor para todos os dias e horários, preservando a tabela semanal e de feriados.')}<div className="system-fields">{field('basePrice', singlePrice ? 'Preço único (R$)' : 'Tarifa base (R$)', { numeric: true, placeholder: '0,00' })}<div className="system-note">{singlePrice ? 'Válido todos os dias, inclusive feriados.' : 'Usada quando nenhuma regra tarifária se aplica.'}</div></div>{toggle('immediateDiscountActive', 'Desconto imediato', 'Aplica redução percentual à tarifa vigente.')}{formData.immediateDiscountActive && field('immediateDiscountValue', 'Desconto (%)', { type: 'number', min: 0, max: 100 })}</Card>
      {!singlePrice && <><Card title="Tabela semanal" action={<Add label="Nova regra" onClick={() => addRule('scheduleRules', { id: newId('rule'), name: '', weekdays: ['SEG', 'TER', 'QUA'], start: '06:00', end: '14:59', price: '' })} />}><p className="system-muted system-desktop-note">Faixas seguem o dia atual a partir de 00h; horários cruzando a meia-noite cobrem a madrugada do próprio dia.</p>{(formData.scheduleRules || []).length ? formData.scheduleRules.map(rule => renderWindow(rule, 'scheduleRules', true)) : <p className="system-empty">Nenhuma regra cadastrada.</p>}</Card>
      <Card title="Faixas de feriados" action={<Add label="Nova faixa" onClick={() => addRule('holidayWindows', { id: newId('holiday'), start: '06:00', end: '14:59', price: '' })} />}><p className="system-muted system-desktop-note">As tarifas de feriado têm prioridade sobre a tabela semanal.</p>{(formData.holidayWindows || []).length ? formData.holidayWindows.map(rule => renderWindow(rule, 'holidayWindows', false)) : <p className="system-empty">Nenhuma faixa de feriado cadastrada.</p>}</Card>
      <Card title="Datas especiais" action={<Add label="Nova data" onClick={() => addRule('holidayDates', { id: newId('date'), date: '', name: '' })} />}>{(formData.holidayDates || []).length ? formData.holidayDates.map(item => <article key={item.id} className="system-rule system-date-rule"><GlassDatePicker label="Data" value={item.date || ''} onChange={v => changeRule('holidayDates', item.id, 'date', v)} /><Field label="Feriado ou evento" value={item.name} onChange={v => changeRule('holidayDates', item.id, 'name', v)} /><Remove label="Remover data especial" onClick={() => removeRule('holidayDates', item.id)} /></article>) : <p className="system-empty">Nenhuma data especial cadastrada.</p>}</Card></>}
    </>}
    {activeTab === 'operation' && <>
      <Card title="Identificação">{toggle('nfcEnabled', 'Leitor NFC', 'Quando desativado, os terminais autorizados solicitam identificação manual.')}{toggle('lostCardFeeActive', 'Taxa por perda de pulseira')}{formData.lostCardFeeActive && field('lostCardFeeValue', 'Valor da taxa (R$)', { numeric: true })}</Card>
      <Card title="Consumo e retorno">{toggle('consumptionLimitActive', 'Limite de consumo')}{formData.consumptionLimitActive && field('consumptionLimitValue', 'Limite por comanda (R$)', { numeric: true })}{toggle('returnsEnabled', 'Permitir retornos')}{formData.returnsEnabled && field('returnTimeLimit', 'Tempo máximo de retorno (min)', { type: 'number', min: 0 })}</Card>
    </>}
    {activeTab === 'finance' && <>
      <Card title="Sangria">{toggle('cashDrawerLimitActive', 'Limite de dinheiro em caixa', 'Avisa o operador e a gerência quando o saldo em dinheiro atinge o limite.')}{formData.cashDrawerLimitActive && field('cashDrawerLimitValue', 'Valor máximo em caixa (R$)', { numeric: true, placeholder: '0,00' })}</Card>
      <Card title="Taxas de cartão"><div className="system-fields">{field('debitCardFeeRate', 'Débito (%)', { numeric: true, placeholder: 'Não definida' })}{field('creditCardFeeRate', 'Crédito (%)', { numeric: true, placeholder: 'Não definida' })}</div><p className="system-muted">Usadas para estimar a despesa da operadora nos relatórios. Não alteram a cobrança do cliente.</p></Card>
    </>}
    {activeTab === 'terminals' && <>
      <Card title="Autoatendimento">{toggle('selfServiceEnabled', 'Totem de autoatendimento')}<div className="system-info-row"><LockKeyhole size={16} /><span>Retorno automático</span><small>10 segundos</small></div></Card>
      <Card title="Estações de impressão"><p className="system-muted">A impressora vinculada a este PC recebe os comprovantes automaticamente. Sem impressora local disponível, o envio vai para a estação principal configurada.</p>{terminalContent}</Card>
      <Card title="Dispositivos"><div className="system-info-row"><Monitor size={18} /><span>Tela PDV</span><small>Exclusiva do monitor 2</small></div><div className="system-info-row"><Printer size={17} /><span>Etiqueta de validade</span><small>80 × 50 mm</small></div></Card>
    </>}
  </div>;
}
