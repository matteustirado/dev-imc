import { useId, useState } from 'react';
import { useScrollGrab } from '../../hooks/useScrollGrab';
import { Sparkles } from 'lucide-react';
import { analyzeVoucherPrompt, VOUCHER_PROMPT_PRESETS } from './voucherPrompt';

export function VoucherSmartMode({ menuItems, onApply }) {
  const labelId = useId();
  const presetsGrab = useScrollGrab({ axis: 'x' });
  const [prompt, setPrompt] = useState('');
  const [answers, setAnswers] = useState({});
  const [reply, setReply] = useState('');
  const [step, setStep] = useState(null);
  const [applied, setApplied] = useState(false);
  const question = step?.question;
  const ready = Boolean(step && !question && step.progress === 100);
  const options = question?.options ?? [];

  const restart = (text = prompt) => {
    setPrompt(text);
    setAnswers({});
    setReply('');
    setStep(null);
    setApplied(false);
  };

  const analyze = () => {
    if (!prompt.trim()) return;
    setApplied(false);
    setStep(analyzeVoucherPrompt(prompt, answers, menuItems));
  };

  const answer = () => {
    if (!question || !reply.trim()) return;
    const updated = { ...answers, [question.id]: reply.trim() };
    setAnswers(updated);
    setReply('');
    setStep(analyzeVoucherPrompt(prompt, updated, menuItems));
  };

  const populate = () => {
    if (!ready) return;
    onApply(step.draft);
    setApplied(true);
  };

  return (
    <section className="voucher-smart voucher-work" aria-labelledby={labelId}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={labelId} className="flex items-center gap-2 font-bold">
          <Sparkles size={17} className="voucher-smart-icon" aria-hidden="true" /> Modo Inteligente
        </h2>
        <div className="text-xs text-work-muted" role="status">
          {applied ? 'Rascunho preenchido. Revise abaixo antes de criar.' : ready ? 'Pronto para preencher o voucher.' : ''}
        </div>
      </div>

      <div className="voucher-smart-progress">
        {step && (
          <progress
            value={step.progress}
            max={100}
            aria-label="Informações do voucher preenchidas"
            className="voucher-progress-line"
          />
        )}
      </div>

      <div className="voucher-smart-field">
        {!question ? (
          <textarea
            aria-label="Descreva o voucher"
            placeholder="Descreva o benefício, quem pode usar, quando vale e como é ativado."
            value={prompt}
            maxLength={1800}
            onChange={(event) => restart(event.target.value)}
            className="voucher-smart-textarea pos-input"
          />
        ) : (
          <div className="voucher-question" aria-live="polite">
            <label htmlFor={`${labelId}-answer`} className="font-bold">{question.label}</label>
            {options.length ? (
              <select
                id={`${labelId}-answer`}
                key={question.id}
                value={reply}
                onChange={(event) => setReply(event.target.value)}
                className="pos-input glass-select w-full"
              >
                <option value="">Selecione uma opção</option>
                {options.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
              </select>
            ) : (
              <input
                id={`${labelId}-answer`}
                key={question.id}
                type="text"
                value={reply}
                maxLength={500}
                placeholder={question.placeholder}
                onChange={(event) => setReply(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    answer();
                  }
                }}
                className="pos-input w-full"
              />
            )}
          </div>
        )}
      </div>

      <div className="voucher-smart-actions">
        {question || ready ? (
          <button type="button" className="voucher-secondary" onClick={() => restart()}>Editar prompt</button>
        ) : null}
        {question ? (
          <button type="button" className="btn-primary" disabled={!reply.trim()} onClick={answer}>Responder</button>
        ) : ready ? (
          <button type="button" className="btn-primary" disabled={applied} onClick={populate}>Preencher voucher</button>
        ) : (
          <button type="button" className="btn-primary" disabled={!prompt.trim()} onClick={analyze}>Analisar descrição</button>
        )}
      </div>

      <details className="voucher-examples">
        <summary>Modelos de prompt</summary>
        <div {...presetsGrab} className="voucher-presets" tabIndex={0} aria-label="Modelos de prompt rápidos">
          {VOUCHER_PROMPT_PRESETS.map((preset) => (
            <button key={preset.id} type="button" data-grab-option className="voucher-secondary" onClick={() => restart(preset.prompt)}>
              {preset.label}
            </button>
          ))}
        </div>
      </details>
    </section>
  );
}
