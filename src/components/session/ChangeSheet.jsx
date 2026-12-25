import { useState } from 'react';
import { OptionsSheet } from '../OptionsSheet';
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
  return (
    <OptionsSheet
      title={name} label={`Cambiar ${name}`} onClose={onClose}
      options={[
        { title: 'Hacer otro en su lugar', text: 'La máquina está ocupada o rota, o hoy prefieres otro', onClick: () => setPicking(true) },
        next && { title: 'Dejarlo para luego', text: `Pasa al final y sigues con ${next}`, onClick: onLater },
        { title: 'Saltarlo hoy', text: 'No cuenta como bajada: la próxima vez te toca igual', onClick: onSkip },
      ]}
    />
  );
}
