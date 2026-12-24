import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Las pruebas van en tests/ (no en src/): cambiar solo una prueba no compila un APK.
// Lo que toca el navegador (adapters, app) corre con jsdom; las reglas, sin él.
const project = (name, environment, include) => ({ extends: true, test: { name, environment, include } });

export default defineConfig({
  plugins: [react()],
  test: {
    setupFiles: ['tests/setup.js'],
    restoreMocks: true,
    projects: [
      project('reglas', 'node', ['tests/*.test.js', 'tests/domain/**/*.test.js']),
      project('app', 'jsdom', ['tests/{adapters,app}/**/*.test.{js,jsx}']),
    ],
  },
});
