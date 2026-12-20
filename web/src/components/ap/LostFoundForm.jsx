import { useEffect, useId, useRef, useState } from 'react';
import { Camera, Glasses, IdCard, Loader2, X } from 'lucide-react';
import { useScrollGrab } from '../../hooks/useScrollGrab';
import { GlassDatePicker } from '../common/GlassDatePicker';
import { DOC_TYPES } from './useLostFound';

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const photoTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

export function LostFoundForm({ formData, setFormData, onSave, isPending, error }) {
  const prefix = useId();
  const grab = useScrollGrab();
  const fileRef = useRef(null);
  const readerRef = useRef(null);
  const [photoError, setPhotoError] = useState('');
  const [reading, setReading] = useState(false);
  const isDoc = formData.type === 'document';
  const set = (name, value) => setFormData((previous) => ({ ...previous, [name]: value }));
  const valid = Boolean(formData.dateFound && (isDoc
    ? formData.docName?.trim() && formData.docType
    : formData.objName?.trim() && formData.objColor?.trim()));

  useEffect(() => () => {
    if (readerRef.current?.readyState === FileReader.LOADING) readerRef.current.abort();
  }, []);

  function selectPhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setPhotoError('');
    if (!photoTypes.includes(file.type)) {
      setPhotoError('Use uma foto JPEG, PNG, WebP ou GIF.');
      return;
    }
    if (!file.size || file.size > MAX_PHOTO_BYTES) {
      setPhotoError('Escolha uma foto de até 5 MB.');
      return;
    }
    readerRef.current?.abort();
    const reader = new FileReader();
    readerRef.current = reader;
    setReading(true);
    reader.onload = () => { set('imageBase64', reader.result); setReading(false); };
    reader.onerror = () => { setReading(false); setPhotoError('Não foi possível abrir esta foto.'); };
    reader.readAsDataURL(file);
  }

  function textField(name, label, placeholder, required = false) {
    const id = prefix + name;
    return <label className="lost-field" htmlFor={id}>
      <span>{label}</span>
      <input id={id} type="text" required={required} value={formData[name] || ''}
        onChange={(event) => set(name, event.target.value)} placeholder={placeholder} className="pos-input" />
    </label>;
  }

  return (
    <form className="lost-form" onSubmit={(event) => {
      if (!valid || reading || isPending) { event.preventDefault(); return; }
      onSave(event);
    }}>
      <div {...grab} className="lost-form-scroll" tabIndex={0} role="region" aria-label="Dados do achado">
        <div className="lost-kind" role="group" aria-label="Tipo de achado">
          <button type="button" className="history-filter" aria-pressed={!isDoc} onClick={() => set('type', 'object')}>
            <Glasses size={17} aria-hidden="true" /> Objeto
          </button>
          <button type="button" className="history-filter" aria-pressed={isDoc} onClick={() => set('type', 'document')}>
            <IdCard size={17} aria-hidden="true" /> Documento
          </button>
        </div>

        <section className="lost-work" aria-label="Identificação do achado">
          <div className="lost-photo">
            <input type="file" hidden ref={fileRef} accept={photoTypes.join(',')} onChange={selectPhoto} />
            {formData.imageBase64 ? <>
              <img src={formData.imageBase64} alt="Foto do item" />
              <div className="lost-photo-actions">
                <button type="button" className="voucher-secondary" disabled={reading || isPending}
                  onClick={() => fileRef.current?.click()}>Trocar foto</button>
                <button type="button" className="operation-close" aria-label="Remover foto" disabled={reading || isPending}
                  onClick={() => { setPhotoError(''); set('imageBase64', null); }}>
                  <X size={18} aria-hidden="true" />
                </button>
              </div>
            </> : <button type="button" className="lost-photo-placeholder" disabled={reading || isPending}
              onClick={() => fileRef.current?.click()}>
              <Camera size={24} aria-hidden="true" />
              <span>Anexar foto</span>
            </button>}
            {photoError && <p className="lost-error" role="alert">{photoError}</p>}
          </div>
          <div className="lost-fields">
            {isDoc ? <>
              {textField('docName', 'Nome no documento', 'Ex.: Maria Oliveira', true)}
              <label className="lost-field">
                <span>Tipo de documento</span>
                <select className="pos-input glass-select" value={formData.docType || ''} required
                  onChange={(event) => set('docType', event.target.value)}>
                  {DOC_TYPES.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              {textField('docNumber', 'Referência do documento', 'Ex.: final 4821')}
            </> : <>
              {textField('objName', 'Nome do objeto', 'Ex.: Óculos de sol', true)}
              {textField('objColor', 'Cor e detalhes', 'Ex.: Preto com armação dourada', true)}
            </>}
            <GlassDatePicker label="Data em que foi encontrado" value={formData.dateFound} required
              disabled={isPending} onChange={(value) => set('dateFound', value)} />
            {textField('foundBy', 'Quem encontrou', 'Opcional')}
          </div>

        </section>
        {error && <p className="lost-error" role="alert">{error}</p>}
      </div>
      <button type="submit" className="btn-primary modal-confirm-float"
        disabled={!valid || reading || isPending} aria-busy={isPending}>
        {isPending && <Loader2 size={17} className="motion-safe:animate-spin" aria-hidden="true" />}
        {formData.id ? 'Salvar alterações' : 'Registrar achado'}
      </button>
    </form>
  );
}
