import { useState } from 'react';
import { useBack } from '../../hooks/useBack';
import { useSheet } from '../../hooks/useSheet';
import { ExercisePicker } from '../routine/ExercisePicker';

/**
 * Qué hacer con un ejercicio del entreno en marcha. `suggested`: los grupos que se
 * enseñan antes de buscar; `next`: el que toca si se deja para luego (null: no se puede).
 */
export function ChangeSheet({ name, next, suggested, exclude, onSwap, onLater, onSkip, onClose }) {
  const [picking, setPicking] = useState(false);
  if (picking) {
    return <ExercisePicker title={`En vez de ${name}`} suggested={suggested} exclude={exclude} onSelect={onSwap} onCancel={onClose} />;
  }
  return <Options name={name} next={next} onPick={() => setPicking(true)} onLater={onLater} onSkip={onSkip} onClose={onClose} />;
}

function Options({ name, next, onPick, onLater, onSkip, onClose }) {
  const { panel, head } = useSheet(onClose);
  useBack(true, onClose);
  const option = (title, text, onClick) => (
    <button className="change-option" onClick={onClick}><b>{title}</b><span>{text}</span></button>
  );
  return (
    <div className="picker-overlay" onClick={onClose}>
      <div className="picker-sheet" role="dialog" aria-label={`Cambiar ${name}`} ref={panel} onClick={e => e.stopPropagation()}>
        <div className="sheet-head" {...head}><div className="sheet-grip" /></div>
        <h2 className="sheet-title">{name}</h2>
        <div className="change-options">
          {option('Hacer otro en su lugar', 'La máquina está ocupada o rota, o hoy prefieres otro', onPick)}
          {next && option('Dejarlo para luego', `Pasa al final y sigues con ${next}`, onLater)}
          {option('Saltarlo hoy', 'No cuenta como bajada: la próxima vez te toca igual', onSkip)}
          <button className="picker-cancel" onClick={onClose}>Cancelar</button>
        </div>
      </div>
    </div>
  );
}
