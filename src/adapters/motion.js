// Si el móvil puede y quiere animaciones. Quien las tiene quitadas en los ajustes
// del teléfono no ve ninguna: todo aparece y desaparece al momento.
export const canAnimate = () => typeof Element.prototype.animate === 'function'
  && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
