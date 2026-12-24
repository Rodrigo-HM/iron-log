// Dictar con el reconocimiento de voz del móvil (VoicePlugin.java). Solo en la
// app: el navegador del móvil ya lo tiene en el teclado.

import { Capacitor, registerPlugin } from '@capacitor/core';
import { addText } from '../domain/chat';

const Voice = registerPlugin('Voice');
const SILENCES = 2; // seguidos, y deja de escuchar
let listening = false;

export const canDictate = () => Capacitor.isNativePlatform();

/**
 * Escucha hasta `stopDictation()` o hasta que se quede callado. El móvil corta
 * en cada pausa: se vuelve a escuchar y se junta. `onText` recibe todo lo dicho.
 */
export async function dictate(onText) {
  let said = '';
  let silences = 0;
  listening = true;
  const words = await Voice.addListener('words', ({ text }) => onText(addText(said, text)));
  try {
    while (listening && silences < SILENCES) {
      const { text, end } = await Voice.listen();
      silences = text ? 0 : silences + 1;
      if (text) onText(said = addText(said, text));
      if (end) break; // ha salido de la app
    }
  } finally {
    listening = false;
    words.remove();
  }
}

export function stopDictation() {
  if (!listening) return;
  listening = false;
  Voice.stop().catch(() => {});
}
