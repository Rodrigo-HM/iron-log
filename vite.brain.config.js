import { defineConfig } from 'vite';

// Las cuentas del entreno (src/domain/watchBrain.js) en un solo archivo, sin nada
// del navegador: Android las ejecuta con la app cerrada (WatchBrain.java).
export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    lib: { entry: 'src/domain/watchBrain.js', name: 'ironLogBrain', formats: ['iife'], fileName: () => 'watch-brain.js' },
  },
});
