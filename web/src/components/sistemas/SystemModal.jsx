import { useEffect, useId, useRef, useState } from 'react';
import { X, Building2, Banknote, Power, Wallet, MonitorSmartphone, Save, Loader2, Music2, Settings2 } from 'lucide-react';
import { useSpatialMorph } from '../../hooks/useSpatialMorph';
import { QuickNavBar } from '../dashboard/QuickNavBar';
import { ModuleChatButton } from '../dashboard/WorkspaceNavigation';
import { useAuth } from '../../contexts/AuthContext';
import { DirectPrinterSettings } from '../common/DirectPrinterSettings';
import { getSavedThermalPaperWidth } from '../common/thermalPrinter';
import { useSystem } from './useSystem';
import { SystemSettings } from './SystemSettings';
import { useDjSettings } from './useDjSettings';
import { DjSystemSettings } from './DjSystemSettings';
import { validateSystemDraft } from './systemValidation';
import './system.css';

const modules = [
  { id: 'general', label: 'Unidade', icon: Building2 },
  { id: 'pricing', label: 'Tarifas', icon: Banknote },
  { id: 'operation', label: 'Operação', icon: Power },
  { id: 'finance', label: 'Financeiro', icon: Wallet },
  { id: 'terminals', label: 'Terminais', icon: MonitorSmartphone },
  { id: 'dj', label: 'DJ e Jukebox', icon: Music2 }
];
const DJ_FIELDS = ['djEnabled','jukeboxEnabled','jukeboxStartMinute','jukeboxEndMinute','jukeboxProductId','trackCooldownMin','artistCooldownMin','maxRequestsPerWindow','requestWindowMin','screenBannerEnabled','screenBannerUrl','screenBannerPosition'];
const equal = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const withoutVisibility = ({ publicPricingVisible, ...rest }) => rest;

function useSettingsDraft(source) {
  const [draft, setDraft] = useState(null);
  const [baseline, setBaseline] = useState(null);
  useEffect(() => {
    if (source && (!baseline || equal(draft, baseline))) {
      setDraft(source); setBaseline(source);
    }
  }, [source]); // new server state only replaces a clean draft
  return { draft, setDraft, baseline, dirty: !!draft && !equal(draft, baseline), accept: value => { setDraft(value); setBaseline(value); } };
}
function TerminalContent() {
  const { user } = useAuth();
  return <DirectPrinterSettings user={user} paperWidth={getSavedThermalPaperWidth()} compact={false} />;
}

export function SystemWorkspace({ originRect, onClose, unit, dj, terminalContent }) {
  const titleId = useId();
  const { backdropRef, modalRef, contentRef, triggerClose } = useSpatialMorph(originRect, onClose, { verticalInset: 0 });
  const [activeTab, setActiveTab] = useState('general');
  const [confirm, setConfirm] = useState(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const focusRef = useRef(null);
  const isDj = activeTab === 'dj';
  const active = isDj ? dj : unit;
  const dirty = active.dirty;
  const anyDirty = unit.dirty || dj.dirty;
  const busy = unit.saving || dj.saving;
  const selectTab = id => { if (!busy && !confirm) { setActiveTab(id); setStatus(''); setError(''); } };
  const close = () => { if (busy) return; if (anyDirty) setConfirm('discard'); else triggerClose(); };
  useEffect(() => { focusRef.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    const escape = event => {
      if (event.key !== 'Escape') return;
      if (event.target instanceof Element && (event.target.closest('.glass-date-panel') || (CSS.supports('selector(:open)') && event.target.matches('.glass-select:open')))) return;
      event.preventDefault(); event.stopPropagation();
      if (busy) return;
      if (confirm) setConfirm(null);
      else close();
    };
    document.addEventListener('keydown', escape, true);
    return () => document.removeEventListener('keydown', escape, true);
  }, [confirm, busy, anyDirty, triggerClose]);
  async function apply() {
    if (busy) return;
    if (confirm === 'discard') { setConfirm(null); triggerClose(); return; }
    setError(''); setStatus('');
    try {
      await active.save();
      setConfirm(null); setStatus('Configurações salvas.');
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Não foi possível salvar as configurações.');
      setConfirm(null);
    }
  }
  return <>
    <div ref={backdropRef} className="operation-viewport fixed inset-0 z-50" onClick={e => { if (e.target === backdropRef.current) close(); }}>
      <div ref={modalRef} role="dialog" aria-modal="true" aria-labelledby={titleId} className="operation-window voucher-window system-window relative w-full min-w-0">
        <div ref={contentRef} className="system-shell" style={{ opacity: 0 }}>
          <header className="operation-header system-header">
            <button ref={focusRef} type="button" className="operation-close" onClick={close} aria-label="Fechar sistema"><X size={19} /></button>
            <h1 className="operation-title" id={titleId}>Sistema</h1>
            <ModuleChatButton />
          </header>
          <div className="system-section-head"><h2>{modules.find(m => m.id === activeTab).label}</h2>{((status && !dirty) || error) && <span role={error ? 'alert' : 'status'} className={error ? 'text-danger' : 'text-success'}>{error || status}</span>}</div>
          <div className="system-content" key={activeTab}>
            {!active.draft ? <div className="system-loading">{active.failed ? <p role="alert">Não foi possível carregar as configurações.</p> : <><Loader2 className="animate-spin" size={26} /><span>Carregando configurações...</span></>}</div> :
              isDj ? <DjSystemSettings formData={active.draft} setFormData={active.setDraft} products={dj.products} /> :
                <SystemSettings formData={active.draft} setFormData={active.setDraft} activeTab={activeTab} terminalContent={terminalContent} />}
          </div>
          <footer className="system-save-dock">{dirty && <small>Alterações não salvas</small>}<button type="button" className="btn-primary system-save" disabled={!dirty || busy || !active.draft} onClick={() => setConfirm('save')}>{busy ? <Loader2 size={17} className="animate-spin" /> : <Save size={17} />} Salvar</button></footer>
          {confirm && <div className="system-confirm-overlay" onClick={() => { if (!busy) setConfirm(null); }}><section role="alertdialog" aria-modal="true" aria-label={confirm === 'discard' ? 'Descartar alterações?' : 'Aplicar configurações?'} className="voucher-work system-confirm" onClick={e => e.stopPropagation()}>
            <Settings2 size={26} /><h3>{confirm === 'discard' ? 'Descartar alterações?' : 'Aplicar configurações?'}</h3>
            <p>{confirm === 'discard' ? 'As alterações não salvas serão perdidas.' : isDj ? 'As alterações de DJ e Jukebox serão sincronizadas com os terminais.' : unit.visibilityOnly ? 'A tabela pública será atualizada sem alterar as tarifas internas.' : 'As alterações serão aplicadas às configurações da unidade.'}</p>
            <div className="system-confirm-actions"><button type="button" className="voucher-secondary" disabled={busy} onClick={() => setConfirm(null)}>Revisar</button><button type="button" className="btn-primary" disabled={busy} onClick={apply}>{busy ? 'Salvando...' : 'Confirmar'}</button></div>
          </section></div>}
        </div>
      </div>
    </div>
    {!confirm && <div className="system-subnav"><QuickNavBar activeGroup="system-settings" activeModule={activeTab} modules={modules} showPresence={false} onSwitch={selectTab} /></div>}
  </>;
}

export function SystemModal({ originRect, onClose }) {
  const { state, mutations } = useSystem();
  const djQuery = useDjSettings(true);
  const unit = useSettingsDraft(state.settings);
  const djSource = djQuery.settings ? Object.fromEntries(DJ_FIELDS.map(key => [key, djQuery.settings[key]])) : null;
  const dj = useSettingsDraft(useStableObject(djSource));
  const visibilityOnly = !!unit.dirty && equal(withoutVisibility(unit.draft), withoutVisibility(unit.baseline));
  return <SystemWorkspace originRect={originRect} onClose={onClose} terminalContent={<TerminalContent />}
    unit={{ ...unit, visibilityOnly, failed: state.isError, saving: mutations.saveMutation.isPending, save: async () => {
      const value = unit.draft;
      const changedVisibility = value.publicPricingVisible !== unit.baseline.publicPricingVisible;
      const rulesUnchanged = ['scheduleRules','holidayWindows','holidayDates'].every(key => equal(value[key], unit.baseline[key]));
      const validation = validateSystemDraft(value, unit.baseline, rulesUnchanged);
      if (validation) throw new Error(validation);
      const payload = { ...(changedVisibility ? value : withoutVisibility(value)), preservePriceRules: rulesUnchanged };
      for (const key of ['singlePriceEnabled','debitCardFeeRate','creditCardFeeRate','cashDrawerLimitActive','cashDrawerLimitValue']) {
        if (value[key] === unit.baseline[key]) delete payload[key];
      }
      await mutations.saveMutation.mutateAsync({ payload, visibilityOnly });
      unit.accept(value);
    } }}
    dj={{ ...dj, failed: djQuery.isError, products: djQuery.products, saving: djQuery.saveMutation.isPending, save: async () => {
      const updated = await djQuery.saveMutation.mutateAsync(dj.draft);
      dj.accept(Object.fromEntries(DJ_FIELDS.map(key => [key, updated[key]])));
    } }} />;
}
function useStableObject(value) {
  const saved = useRef(value);
  if (!equal(saved.current, value)) saved.current = value;
  return saved.current;
}
