import { useRef, useState } from 'react';
import {
  Music2,
  Clock,
  ShieldCheck,
  Image as ImageIcon,
  Upload,
  Trash2,
  ShoppingBag,
  AlertTriangle,
  CheckCircle2
} from 'lucide-react';
import { useDragToScroll } from '../../hooks/useDragToScroll';

function minutesToTimeInput(minutes) {
  if (minutes === null || minutes === undefined || Number.isNaN(Number(minutes))) return '';
  const total = Math.max(0, Math.min(1439, Number(minutes)));
  const hh = String(Math.floor(total / 60)).padStart(2, '0');
  const mm = String(total % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

function timeInputToMinutes(value) {
  const clean = String(value || '').trim();
  if (!clean) return null;
  const match = clean.match(/^(\d{2}):(\d{2})$/);
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

function formatCurrency(val) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  }).format(Number(val || 0));
}

function ToggleRow({ label, description, checked, onChange }) {
  return (
    <div className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-solid-panel border border-solid-border">
      <div className="min-w-0">
        <strong className="text-xs font-bold text-ink block">{label}</strong>
        <span className="text-[11px] text-ink-muted block mt-0.5 leading-snug">{description}</span>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 cursor-pointer ${
          checked ? 'bg-accent' : 'bg-white/15'
        }`}
      >
        <span
          className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}

export function DjSystemSettings({
  formData,
  setFormData,
  products = [],
  saveError = '',
  saveSuccess = ''
}) {
  const fileInputRef = useRef(null);
  const [uploadError, setUploadError] = useState('');
  const contentDrag = useDragToScroll('y');

  if (!formData) return null;

  const updateField = (key, value) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const handleBannerSelect = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const validTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
    if (!validTypes.includes(file.type)) {
      setUploadError('Formato inválido. Use PNG, JPG, WebP ou GIF.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setUploadError('O banner excede o limite máximo de 5 MB.');
      return;
    }

    setUploadError('');
    const reader = new FileReader();
    reader.onload = () => {
      updateField('screenBannerUrl', String(reader.result || ''));
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      {...contentDrag.dragProps}
      className="h-full overflow-y-auto no-scrollbar pr-1 pb-8 flex flex-col gap-5 cursor-grab active:cursor-grabbing"
    >
      {saveError && (
        <div className="px-4 py-3 rounded-2xl bg-danger-soft border border-danger/40 text-danger text-xs font-bold flex items-center gap-2 shrink-0">
          <AlertTriangle size={15} className="shrink-0" />
          <span>{saveError}</span>
        </div>
      )}

      {saveSuccess && (
        <div className="px-4 py-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-success text-xs font-bold flex items-center gap-2 shrink-0">
          <CheckCircle2 size={15} className="shrink-0" />
          <span>{saveSuccess}</span>
        </div>
      )}

      <div className="surface-solid rounded-3xl p-6 border border-solid-border-strong flex flex-col gap-4">
        <div className="flex items-center gap-2.5 border-b border-solid-border pb-3">
          <Music2 size={17} className="text-accent" />
          <div>
            <h3 className="text-sm font-bold text-ink">Operação do Modo DJ & Jukebox</h3>
            <p className="text-[11px] text-ink-muted">
              Controle geral de ativação da programação musical e dos pedidos no totem.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <ToggleRow
            label="Modo DJ Ativo"
            description="Ativa o Maestro, controle do DJ e reprodução conectada ao Telão de Clipes."
            checked={Boolean(formData.djEnabled)}
            onChange={(val) => updateField('djEnabled', val)}
          />
          <ToggleRow
            label="Jukebox Liberada para Clientes"
            description="Permite pedidos via pulseira/comanda. Quando desativada, o totem entra em Modo Descanso."
            checked={Boolean(formData.jukeboxEnabled)}
            onChange={(val) => updateField('jukeboxEnabled', val)}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="surface-solid rounded-3xl p-6 border border-solid-border-strong flex flex-col gap-4">
          <div className="flex items-center gap-2.5 border-b border-solid-border pb-3">
            <Clock size={17} className="text-accent" />
            <div>
              <h3 className="text-sm font-bold text-ink">Horário da Jukebox</h3>
              <p className="text-[11px] text-ink-muted">
                Fora da janela configurada o totem exibe o Modo Descanso. Deixe vazio para 24h.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-ink-muted">Início (Brasília)</label>
              <input
                type="time"
                value={minutesToTimeInput(formData.jukeboxStartMinute)}
                onChange={(e) => updateField('jukeboxStartMinute', timeInputToMinutes(e.target.value))}
                className="pos-input font-bold"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-ink-muted">Término (Brasília)</label>
              <input
                type="time"
                value={minutesToTimeInput(formData.jukeboxEndMinute)}
                onChange={(e) => updateField('jukeboxEndMinute', timeInputToMinutes(e.target.value))}
                className="pos-input font-bold"
              />
            </div>
          </div>

          {(formData.jukeboxStartMinute !== null || formData.jukeboxEndMinute !== null) && (
            <button
              type="button"
              onClick={() => {
                setFormData((prev) => ({
                  ...prev,
                  jukeboxStartMinute: null,
                  jukeboxEndMinute: null
                }));
              }}
              className="self-start text-[11px] font-bold text-ink-muted hover:text-ink underline cursor-pointer"
            >
              Limpar horário (operar 24h)
            </button>
          )}
        </div>

        <div className="surface-solid rounded-3xl p-6 border border-solid-border-strong flex flex-col gap-4">
          <div className="flex items-center gap-2.5 border-b border-solid-border pb-3">
            <ShoppingBag size={17} className="text-accent" />
            <div>
              <h3 className="text-sm font-bold text-ink">Item na Comanda (&ldquo;Pedido de Música&rdquo;)</h3>
              <p className="text-[11px] text-ink-muted">
                Lançado automaticamente na comanda do cliente e estornado se o pedido for vetado ou falhar.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-ink-muted">Produto do Catálogo</label>
            <select
              value={formData.jukeboxProductId || ''}
              onChange={(e) => updateField('jukeboxProductId', e.target.value || null)}
              className="pos-input font-semibold"
            >
              <option value="">Não lançar item na comanda</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.categoryName}) · {p.isFree || p.price === 0 ? 'R$ 0,00' : formatCurrency(p.price)}
                </option>
              ))}
            </select>
            <span className="text-[11px] text-ink-muted mt-1">
              Cadastre o item &ldquo;Pedido de Música&rdquo; no Cardápio (com valor R$ 0,00 ou pago) e selecione acima.
            </span>
          </div>
        </div>
      </div>

      <div className="surface-solid rounded-3xl p-6 border border-solid-border-strong flex flex-col gap-4">
        <div className="flex items-center gap-2.5 border-b border-solid-border pb-3">
          <ShieldCheck size={17} className="text-accent" />
          <div>
            <h3 className="text-sm font-bold text-ink">Travas Anti-Spam da Jukebox</h3>
            <p className="text-[11px] text-ink-muted">
              Regras validadas exclusivamente no servidor antes de aceitar um pedido na fila.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-ink-muted">Cooldown mesma música (min)</label>
            <input
              type="number"
              min={0}
              max={240}
              value={formData.trackCooldownMin ?? 10}
              onChange={(e) => updateField('trackCooldownMin', Math.max(0, Number(e.target.value) || 0))}
              className="pos-input font-bold"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-ink-muted">Cooldown mesmo artista (min)</label>
            <input
              type="number"
              min={0}
              max={240}
              value={formData.artistCooldownMin ?? 10}
              onChange={(e) => updateField('artistCooldownMin', Math.max(0, Number(e.target.value) || 0))}
              className="pos-input font-bold"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-ink-muted">Máx. pedidos / pulseira</label>
            <input
              type="number"
              min={1}
              max={50}
              value={formData.maxRequestsPerWindow ?? 5}
              onChange={(e) => updateField('maxRequestsPerWindow', Math.max(1, Number(e.target.value) || 1))}
              className="pos-input font-bold"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-ink-muted">Janela de limite (min)</label>
            <input
              type="number"
              min={5}
              max={360}
              value={formData.requestWindowMin ?? 30}
              onChange={(e) => updateField('requestWindowMin', Math.max(5, Number(e.target.value) || 5))}
              className="pos-input font-bold"
            />
          </div>
        </div>
      </div>

      <div className="surface-solid rounded-3xl p-6 border border-solid-border-strong flex flex-col gap-4">
        <div className="flex items-center gap-2.5 border-b border-solid-border pb-3">
          <ImageIcon size={17} className="text-accent" />
          <div>
            <h3 className="text-sm font-bold text-ink">Banner Sobreposto no Telão de Clipes</h3>
            <p className="text-[11px] text-ink-muted">
              Imagem armazenada no Cloudflare R2 e exibida em tempo real sobre os clipes no Electron.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <ToggleRow
            label="Exibir Banner no Telão"
            description="Ativa ou oculta o banner promocional instantaneamente sem reiniciar o player."
            checked={Boolean(formData.screenBannerEnabled)}
            onChange={(val) => updateField('screenBannerEnabled', val)}
          />

          <div className="p-4 rounded-2xl bg-solid-panel border border-solid-border flex flex-col justify-center gap-1.5">
            <label className="text-xs font-semibold text-ink-muted">Posição do Banner</label>
            <select
              value={formData.screenBannerPosition || 'bottom'}
              onChange={(e) => updateField('screenBannerPosition', e.target.value)}
              className="pos-input font-semibold"
            >
              <option value="bottom">Rodapé (sobre a barra inferior)</option>
              <option value="top">Topo (sobre o cabeçalho)</option>
            </select>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={handleBannerSelect}
          className="hidden"
        />

        {uploadError && (
          <div className="px-3.5 py-2.5 rounded-xl bg-danger-soft border border-danger/40 text-danger text-xs font-semibold">
            {uploadError}
          </div>
        )}

        <div className="rounded-2xl bg-solid-panel border border-dashed border-solid-border-strong p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          {formData.screenBannerUrl ? (
            <div className="flex items-center gap-4 min-w-0 flex-1">
              <img
                src={formData.screenBannerUrl}
                alt="Prévia do banner do telão"
                className="h-16 max-w-56 rounded-xl object-contain bg-black/40 border border-white/10 p-1 shrink-0"
              />
              <span className="text-xs text-ink-muted truncate">Banner pronto para exibição no telão.</span>
            </div>
          ) : (
            <span className="text-xs text-ink-muted">
              Nenhum banner selecionado. Recomendado PNG/WebP transparente em proporção larga (máx. 5 MB).
            </span>
          )}

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-10 px-4 rounded-xl bg-solid border border-solid-border-strong hover:border-accent text-xs font-bold text-ink flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Upload size={14} />
              <span>{formData.screenBannerUrl ? 'Trocar Banner' : 'Enviar Banner'}</span>
            </button>

            {formData.screenBannerUrl && (
              <button
                type="button"
                onClick={() => updateField('screenBannerUrl', null)}
                className="h-10 px-3 rounded-xl bg-danger-soft border border-danger/30 text-danger hover:bg-danger hover:text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                title="Remover banner"
              >
                <Trash2 size={14} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
