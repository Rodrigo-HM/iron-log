import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ProgressRules } from '../../src/components/settings/ProgressRules';
import { EFFORT_LEVELS } from '../../src/domain/effort';

const show = (tab, props) => {
  const { container } = render(<ProgressRules {...props} />);
  if (tab) fireEvent.click(screen.getByRole('tab', { name: tab }));
  return container.textContent;
};

describe('Cómo decide la app los pesos', () => {
  it('abre en Hoy y tiene tres pestañas', () => {
    show();
    expect(screen.getAllByRole('tab').map(t => [t.textContent, t.getAttribute('aria-selected')]))
      .toEqual([['Hoy', 'true'], ['Tras cada serie', 'false'], ['La semana', 'false']]);
  });
  it.each([
    ['Lo normal', '+1 rep'], ['Todas al tope', 'Sube'], ['Al tope, pero fallando', 'Repite'], ['Alguna bajo el mínimo', 'Reparte'],
    ['Subiste y no llegas', 'Vuelve'], ['4 sesiones parado', 'Te avisa'], ['Vuelves de un parón', 'Sin subir'],
  ])('Hoy: %s → %s', (title, verdict) => {
    show();
    expect(screen.getByText(title).parentElement.textContent).toBe(title + verdict);
  });
  it('los dibujos también se pueden oír', () => {
    show();
    expect(screen.getAllByRole('img', { name: '9, 8 y 8 reps con 60 kg' })).toHaveLength(1);
    expect(screen.getByRole('img', { name: '8, 8 y 8 reps con 62,5 kg' })).toBeTruthy();
  });
  it.each([['cut', '4 sesiones sin llegar'], ['bulk', '3 sesiones sin llegar']])('en %s, vuelve atrás tras %s', (phase, words) => {
    expect(show(null, { phase })).toContain(words);
  });
  it('Hoy: parones, kilos enteros y aproximación', () => {
    expect(show()).toMatch(/desde 14 días.*tras 28 días.*kilos enteros.*55 %.*75 %/);
  });
  it('Tras cada serie: los cuatro esfuerzos y qué pasa', () => {
    const text = show('Tras cada serie');
    for (const e of EFFORT_LEVELS) expect(text).toContain(e.label.split(' ')[1]);
    expect(text).toMatch(/\+30 s descanso/);
    expect(text).toMatch(/Fallar no se pide nunca/);
  });
  it('La semana: un círculo por día que entrena, su sí y la descarga', () => {
    const text = show('La semana', { days: 5 });
    expect(text).toMatch(/LMXJV/);
    expect(text).toMatch(/Aceptar.*Rechazar.*7 días.*90 %/);
  });
});
