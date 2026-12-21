export function MenuCustomSelect({ label, value, options, onChange }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="text-xs font-semibold text-work-muted">{label}</span>
      <select className="pos-input glass-select w-full" value={value} onChange={(event) => onChange(event.target.value)}>
        {!options.includes(value) && <option value={value}>{value || 'Selecione'}</option>}
        {options.map((option) => <option key={option}>{option}</option>)}
      </select>
    </label>
  );
}
