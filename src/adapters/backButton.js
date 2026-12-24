// El botón (o el gesto) de atrás de Android. Lo atiende lo último que se ha
// abierto: un panel antes que la pantalla de debajo. En la web no hace nada.

import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';

const waiting = [];
let listening = false;

function listen() {
  if (listening || !Capacitor.isNativePlatform()) return;
  listening = true;
  App.addListener('backButton', () => waiting[waiting.length - 1]?.fn()).catch(() => { listening = false; });
}

/** Atiende el atrás hasta que se llame a lo que devuelve. */
export function onBackButton(fn) {
  const entry = { fn };
  waiting.push(entry);
  listen();
  return () => { waiting.splice(waiting.indexOf(entry), 1); };
}
