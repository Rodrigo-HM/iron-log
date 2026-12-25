import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { canAnimate } from '../../src/adapters/motion';
import { CountUp } from '../../src/components/CountUp';
import { SessionDone } from '../../src/components/SessionDone';
import { Fold } from '../../src/components/Fold';
import { WeekCard } from '../../src/components/home/WeekCard';
import { CheckInForm } from '../../src/components/CheckInForm';
import { TrendTabs } from '../../src/components/Trends';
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

  it('lo plegable: abierto de entrada no se mueve; al cerrarse se va plegando sin poder tocarse, y desaparece', async () => {
    browser(); reduced(false);
    const { container, rerender } = render(<Fold open><button>Serie</button></Fold>);
    const fold = () => container.querySelector('.fold');
    expect(fold().className).toBe('fold');
    rerender(<Fold open={false}><button>Otra cosa</button></Fold>);
    expect([fold().className, fold().hasAttribute('inert'), fold().textContent]).toEqual(['fold closing', true, 'Serie']);
    await vi.waitFor(() => expect(fold()).toBeNull());
    rerender(<Fold open><button>Serie</button></Fold>);
    expect(fold().className).toBe('fold opening');
  });

  it('lo plegable, sin animaciones, sale y se va al momento', () => {
    const { container, rerender } = render(<Fold open>hola</Fold>);
    rerender(<Fold open={false}>hola</Fold>);
    expect(container.textContent).toBe('');
  });

  it('tu semana: el día recién entrenado se marca una vez; al volver a mirar ya está', () => {
    localStorage.clear();
    const routine = { days: [{ name: 'A' }, { name: 'B' }] };
    const week = (...dates) => <WeekCard sessions={dates.map((date, workoutId) => ({ date, workoutId, exercises: [] }))} routine={routine} goal={2} today="2026-03-04" />;
    const just = () => [...document.querySelectorAll('.home-day.just small')].map(x => x.textContent);
    render(week('2026-03-02')).unmount();
    const v = render(week('2026-03-02', '2026-03-04'));
    expect(just()).toEqual(['B']);
    expect(document.querySelector('.home-week').className).toContain('whole'); // semana cumplida
    v.unmount();
    render(week('2026-03-02', '2026-03-04'));
    expect(just()).toEqual([]);
    expect(document.querySelector('.home-week').className).not.toContain('whole');
  });

  it('la pastilla está en el elegido, y no sale si no hay ninguno', () => {
    const { container, rerender } = render(<TrendTabs rows={[]} status="same" onStatus={() => {}} />);
    const pill = () => container.querySelector('.slide-pill');
    expect([pill().style.getPropertyValue('--at'), pill().style.getPropertyValue('--of')]).toEqual(['1', '3']);
    rerender(<TrendTabs rows={[]} status={null} onStatus={() => {}} />);
    expect(pill().hidden).toBe(true);
  });

  it('el diario dice cuántas llevas', () => {
    render(<CheckInForm values={{ dureza: 'dura' }} onChange={() => {}} mainExercise="Press" />);
    expect(screen.getByRole('img', { name: '1 de 7 contestadas' })).toBeTruthy();
  });
});
