import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { HistoryView } from '../../src/views/HistoryView';
import { isoDaysAgo, same, session } from '../fakes/training';

// Pantalla de Progreso: lista de ejercicios y detalle de cada uno.
vi.mock('react-chartjs-2', () => ({ Line: () => null, Bar: () => null, Doughnut: () => null }));

const ex = (name) => ({ name, type: 'compound', loadType: 'bar', sets: 3, reps: [6, 8] });
const ROUTINE = { days: [{ name: 'Tirón', exercises: [ex('Dominadas lastradas')] }, { name: 'Pierna', exercises: [ex('Hack squat')] }] };
const weeks = (name, from, n, kg) => Array.from({ length: n }, (_, i) => session(isoDaysAgo(from + 7 * i), 0, { [name]: same(3, kg, 8) }));

beforeEach(() => { window.scrollTo = vi.fn(); });
const open = (sessions, routine = ROUTINE) => render(<HistoryView sessions={sessions} routine={routine} settings={{}} />);
const listed = () => [...document.querySelectorAll('.exercise-list-name')].map(x => x.textContent);
const enter = (name) => fireEvent.click(screen.getByText(name, { selector: '.exercise-list-name' }));
const past = () => document.querySelectorAll('.history-item');

describe('lista de ejercicios', () => {
  it('primero los de la rutina y aparte los que ya no se hacen, del más reciente al más antiguo', () => {
    open([...weeks('Hack squat', 1, 2, 80), ...weeks('Sentadilla', 300, 40, 90), ...weeks('Prensa', 200, 3, 150)]);
    expect(listed()).toEqual(['Hack squat', 'Prensa', 'Sentadilla']);
    const titles = [...document.querySelectorAll('.section-label')].map(x => x.textContent);
    expect(titles).toEqual(expect.arrayContaining(['Los de tu rutina', 'Los que ya no haces']));
  });

  it('busca sin tildes', () => {
    open([...weeks('Jalón máquina', 1, 1, 60), ...weeks('Hack squat', 1, 1, 80)]);
    fireEvent.change(screen.getByPlaceholderText('Buscar ejercicio...'), { target: { value: 'jalon' } });
    expect(listed()).toEqual(['Jalón máquina']);
  });

  it('un ejercicio que cambió de nombre sale una vez, con todas sus sesiones', () => {
    open([...weeks('Dominadas lastradas', 1, 3, 10), ...weeks('Dominadas', 200, 4, 5)]);
    expect(listed()).toEqual(['Dominadas lastradas']);
    enter('Dominadas lastradas');
    expect(past()).toHaveLength(7);
  });
});

describe('detalle de un ejercicio', () => {
  it('se ven los dibujos y se abre cómo se hace', () => {
    open(weeks('Hack squat', 1, 2, 80));
    enter('Hack squat');
    const button = screen.getByRole('button', { name: /Cómo se hace/ });
    expect(button.querySelectorAll('img')).toHaveLength(2);
    fireEvent.click(button);
    expect(within(screen.getByRole('dialog', { name: 'Hack squat' })).getAllByRole('listitem').length).toBeGreaterThan(2);
  });

  it('un dibujo nuestro no se cita como de RepDB', () => {
    open([...weeks('Hack squat', 1, 1, 80), ...weeks('Press inclinado máquina', 1, 1, 25)]);
    const credit = (name) => { enter(name); fireEvent.click(screen.getByRole('button', { name: /Cómo se hace/ })); return document.querySelector('.guide-credit').textContent; };
    expect(credit('Press inclinado máquina')).not.toMatch(/RepDB/);
    cleanup();
    open(weeks('Hack squat', 1, 1, 80));
    expect(credit('Hack squat')).toMatch(/RepDB/);
  });

  it('uno propio, sin ficha, no lo enseña', () => {
    open(weeks('Mi máquina rara', 1, 2, 80));
    enter('Mi máquina rara');
    expect(screen.queryByRole('button', { name: /Cómo se hace/ })).toBeNull();
  });

  it('el historial no se corta sin avisar', () => {
    open(weeks('Hack squat', 1, 45, 80));
    enter('Hack squat');
    expect(past()).toHaveLength(20);
    fireEvent.click(screen.getByRole('button', { name: 'Ver 25 más antiguas' }));
    expect(past()).toHaveLength(45);
  });

  it('cada sesión lleva el día de la semana y el año', () => {
    open([session('2025-04-28', 0, { 'Hack squat': same(3, 80, 8) }), session('2026-06-02', 0, { 'Hack squat': same(3, 80, 8) })]);
    enter('Hack squat');
    const [now, old] = [...document.querySelectorAll('.history-date')].map(x => x.textContent);
    expect(old).toMatch(/lun.*28.*abr.*2025/);
    expect(now).toMatch(/mar.*2.*jun.*2026/);
  });

  // Con el nombre cortado, «Press inclinado máquina» y «Press inclinado mancuernas» parecían el mismo.
  it('el nombre del ejercicio se lee entero, sin puntos suspensivos', () => {
    open(weeks('Hack squat', 1, 1, 80));
    enter('Hack squat');
    const title = screen.getByRole('heading', { name: 'Hack squat' });
    const css = readFileSync('src/styles/styles.css', 'utf8');
    for (const name of title.classList) {
      const rule = css.match(new RegExp(`\\.${name} \\{[^}]*\\}`))?.[0] ?? '';
      expect(rule).not.toMatch(/ellipsis|nowrap/);
    }
  });
});
