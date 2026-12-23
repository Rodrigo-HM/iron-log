import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Las pruebas van en tests/ (no en src/): cambiar solo una prueba no compila un APK.
// Lo que toca el navegador (adapters, app) corre con jsdom; las reglas, sin él.
export default defineConfig({
  plugins: [react()],
  test: {
    include: ['tests/**/*.test.{js,jsx}'],
    environment: 'node',
    environmentMatchGlobs: [['tests/{adapters,app}/**', 'jsdom']],
    setupFiles: ['tests/setup.js'],
    restoreMocks: true,
  },
});
