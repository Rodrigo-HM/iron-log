import { Capacitor, registerPlugin } from '@capacitor/core';

const FileSaver = registerPlugin('FileSaver');

/**
 * Guarda un archivo de texto en Descargas. En Android lo hace el plugin
 * (FileSaverPlugin.java): allí la app no puede descargar como un navegador.
 */
export async function saveTextFile(name, text, type = 'application/json') {
  if (Capacitor.isNativePlatform()) {
    await FileSaver.save({ name, text, type });
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
