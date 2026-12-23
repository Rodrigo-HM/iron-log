import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { Capacitor } from '@capacitor/core';
import App from './App.jsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import { startTheme } from './adapters/theme';
import { loadActiveSession } from './adapters/storage';
import { initNativeAuth } from './adapters/nativeAuth';

startTheme();

// En la app Android los archivos van dentro del APK: el service worker solo
// serviría versiones viejas tras actualizar, así que allí no se registra.
const isNativeApp = Capacitor.isNativePlatform();
if (isNativeApp && 'serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())).catch(() => {});
}
initNativeAuth();

const updateSW = isNativeApp ? () => {} : registerSW({
  onNeedRefresh() {
    const tryApply = () => {
      if (loadActiveSession()) return;
      updateSW(true);
    };
    tryApply();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') tryApply();
    });
  },
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);
