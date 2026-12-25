import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { canAnimate } from '../../src/adapters/motion';
import { CountUp } from '../../src/components/CountUp';
import { SessionDone } from '../../src/components/SessionDone';
import { Sheet } from '../../src/components/Sheet';

vi.mock('../../src/adapters/supabase', () => import('../fakes/supabase'));
const reduced = (yes) => { window.matchMedia = (q) => ({ matches: yes && q.includes('reduce') }); };
/** jsdom no sabe animar: se le enseña lo justo. Lo que se despide se queda hasta `end()`. */
function browser() {
  const running = [];
  Element.prototype.animate = vi.fn(() => { const a = {}; a.finished = new Promise(r => { a.end = r; }); running.push(a); return a; });
  return { end: async () => { running.forEach(a => a.end()); await new Promise(r => setTimeout(r)); } };
}
const ghosts = () => document.querySelectorAll('.ghost');

afterEach(() => { cleanup(); ghosts().forEach(g => g.remove()); delete Element.prototype.animate; delete window.matchMedia; });

describe('movimiento', () => {
  it('no se anima si el navegador no sabe o si se han quitado las animaciones en el móvil', () => {
    expect(canAnimate()).toBe(false);
    browser(); reduced(false);
    expect(canAnimate()).toBe(true);
    reduced(true);
    expect(canAnimate()).toBe(false);
  });

  it('un panel se cierra al momento; lo que baja es una copia que no se toca ni se lee', async () => {
    const { end } = browser(); reduced(false);
    const { unmount } = render(<Sheet title="Altura" onClose={() => {}}>hola</Sheet>);
    unmount();
    await Promise.resolve();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(ghosts().length).toBe(1);
    expect(ghosts()[0].getAttribute('aria-hidden')).toBe('true');
    expect(ghosts()[0].hasAttribute('inert')).toBe(true);
    await end();
    expect(ghosts().length).toBe(0);
  });

  it('un panel sigue bajando desde donde estaba (cerrado arrastrándolo, no vuelve a aparecer)', async () => {
    browser(); reduced(false);
    render(<Sheet title="Altura" onClose={() => {}}>hola</Sheet>).unmount();
    await Promise.resolve();
    const frames = Element.prototype.animate.mock.calls.map(([f]) => f);
    expect(frames).toEqual([[{ transform: 'translateY(100%)' }], [{ opacity: 0 }]]);
  });

  it('si se cierran dos a la vez, solo se despide el de encima', async () => {
    browser(); reduced(false);
    render(<Sheet title="Debajo" onClose={() => {}}><Sheet title="Encima" onClose={() => {}}>hola</Sheet></Sheet>).unmount();
    await Promise.resolve();
    expect(ghosts().length).toBe(1);
    expect(ghosts()[0].textContent).toContain('Encima');
    expect(ghosts()[0].textContent).not.toContain('Debajo');
  });

  it('al terminar el entreno se ve desde arriba, aunque se estuviera abajo del todo', () => {
    window.scrollTo = vi.fn();
    render(<SessionDone sessions={[]} onExit={() => {}} data={{ todo: { date: '2026-12-01', workoutId: 0, dayName: 'Torso' }, totalVolume: 480, totalSets: 1, totalReps: 8, durationSeconds: 60, prs: [] }} />);
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it('sin animaciones no queda copia', async () => {
    browser(); reduced(true);
    render(<Sheet title="Altura" onClose={() => {}}>hola</Sheet>).unmount();
    await Promise.resolve();
    expect(ghosts().length).toBe(0);
  });

  it('un número que cuenta acaba en el suyo exacto, y sin animaciones sale ya', async () => {
    const { container, rerender } = render(<CountUp value={360} from={0} />);
    expect(container.textContent).toBe('360');
    browser(); reduced(false);
    rerender(<CountUp value={75.6} from={0} format={v => v.toFixed(1)} ms={40} />);
    await vi.waitFor(() => expect(container.textContent).toBe('75.6'));
  });

  it('todo el movimiento nuevo se apaga con las animaciones quitadas', () => {
    const css = readFileSync('src/styles/motion.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').trim();
    const outside = css.slice(0, css.indexOf('@media (prefers-reduced-motion: no-preference)'));
    expect(outside).not.toMatch(/animation:(?! none)|transition:(?! none)/);
    expect(css.endsWith('}')).toBe(true);
  });

  it('nada de lo que se toca a menudo dura más de 300 ms', () => {
    const css = readFileSync('src/styles/motion.css', 'utf8');
    const ms = (name) => Number(css.match(new RegExp(`--${name}: (\\d+)ms`))[1]);
    expect(ms('quick')).toBeLessThanOrEqual(150);
    expect(ms('normal')).toBeLessThanOrEqual(300);
  });
});
