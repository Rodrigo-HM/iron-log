import { createRoot } from 'react-dom/client';
import { ConfirmModal } from './ConfirmModal';

/**
 * Pregunta y espera la respuesta: `if (!await ask({ title, text, yes })) return;`.
 * En lugar de `confirm()`, que en el móvil saca la ventana de Android. Atrás o tocar fuera es que no.
 */
export function ask({ title, text, yes, no, danger }) {
  document.activeElement?.blur(); // con el teclado abierto no se vería entera
  const box = document.body.appendChild(document.createElement('div'));
  const root = createRoot(box);
  return new Promise(resolve => {
    const answer = (value) => { root.unmount(); box.remove(); resolve(value); };
    root.render(<ConfirmModal title={title} message={text} yes={yes} no={no} danger={danger} onConfirm={() => answer(true)} onCancel={() => answer(false)} />);
  });
}
