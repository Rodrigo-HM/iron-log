import { afterEach } from 'vitest';

process.env.TZ = 'Europe/Madrid';

afterEach(async () => {
  if (typeof document === 'undefined') return;
  (await import('@testing-library/react')).cleanup();
  localStorage.clear();
  document.documentElement.removeAttribute('style');
});
