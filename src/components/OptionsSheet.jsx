import { useBack } from '../hooks/useBack';
import { useSheet } from '../hooks/useSheet';

/** Panel con unas pocas opciones, cada una con su explicación: [{ title, text, onClick, danger? }]. */
export function OptionsSheet({ title, label = title, options, onClose }) {
  const { panel, head } = useSheet(onClose);
  useBack(true, onClose);
  return (
    <div className="picker-overlay" onClick={onClose}>
      <div className="picker-sheet" role="dialog" aria-label={label} ref={panel} onClick={e => e.stopPropagation()}>
        <div className="sheet-head" {...head}><div className="sheet-grip" /></div>
        <h2 className="sheet-title">{title}</h2>
        <div className="change-options">
          {options.filter(Boolean).map(o => (
            <button key={o.title} className={`change-option ${o.danger ? 'danger' : ''}`} onClick={o.onClick}><b>{o.title}</b>{o.text && <span>{o.text}</span>}</button>
          ))}
          <button className="picker-cancel" onClick={onClose}>Cancelar</button>
        </div>
      </div>
    </div>
  );
}
