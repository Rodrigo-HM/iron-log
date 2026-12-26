import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DiaryTodoCard } from '../../src/components/DiaryTodo';
import { SessionDone } from '../../src/components/SessionDone';
import { addDiaryTodo, loadDiaryTodos, queuePendingSession } from '../../src/adapters/storage';
import { db, resetDb } from '../fakes/supabase';
import { isoDaysAgo, session } from '../fakes/training';

vi.mock('../../src/adapters/supabase', () => import('../fakes/supabase'));

const DATE = isoDaysAgo(1);
const TODO = { date: DATE, workoutId: 0, dayName: 'Empuje', mainExercise: 'Press inclinado', showHunger: true };
const DONE = session(DATE, 0, { 'Press inclinado': [[60, 8]] });
const click = (name) => fireEvent.click(screen.getByRole('button', { name }));
const saved = () => db.tables.sessions[0]?.checkin;
const toast = vi.fn();
const uploaded = () => resetDb({ sessions: [{ date: DATE, workout_id: 0, exercises: DONE.exercises, checkin: null }] });
beforeEach(() => { uploaded(); toast.mockClear(); });

describe('diario pendiente en Inicio', () => {
  const card = (sessions = [DONE]) => { const onSaved = vi.fn(); render(<DiaryTodoCard sessions={sessions} showToast={toast} onSaved={onSaved} />); return onSaved; };
  const pending = () => document.querySelectorAll('.diary-todo').length;

  it('se responde, se guarda en su entreno y desaparece', async () => {
    addDiaryTodo(TODO);
    const onSaved = card();
    click('Responder');
    expect(screen.getByRole('button', { name: 'Guardar diario' }).disabled).toBe(true);
    screen.getByText('Última serie de Press inclinado: ¿cuántas reps te dejaste?');
    click('Dura');
    click('0 (fallo)');
    fireEvent.change(screen.getByPlaceholderText('Dónde y con qué ejercicio'), { target: { value: ' rodilla ' } });
    click('Guardar diario');
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Diario guardado ✓'));
    expect(saved()).toEqual({ dureza: 'dura', rir_ultima: '0', molestia: 'rodilla' });
    expect([pending(), onSaved.mock.calls.length]).toEqual([0, 1]);
  });
  it('tocar otra vez una respuesta la quita', () => {
    addDiaryTodo(TODO);
    card();
    click('Responder');
    click('Dura');
    click('Dura');
    expect(screen.getByRole('button', { name: 'Guardar diario' }).disabled).toBe(true);
  });
  it('sin dieta no pregunta por el hambre', () => {
    addDiaryTodo({ ...TODO, showHunger: false });
    card();
    click('Responder');
    expect(screen.queryByText('Hambre de la dieta')).toBeNull();
  });
  it('cancelar lo deja pendiente; la × lo quita', () => {
    addDiaryTodo(TODO);
    card();
    click('Responder');
    click('Cancelar');
    expect(pending()).toBe(1);
    click('×');
    expect([pending(), loadDiaryTodos()]).toEqual([0, []]);
    expect(saved()).toBeNull();
  });
  it('si ya se respondió en otro sitio o tiene más de 14 días, no sale', () => {
    addDiaryTodo(TODO);
    addDiaryTodo({ ...TODO, date: isoDaysAgo(20) });
    card([{ ...DONE, checkin: { sueno: 'bien' } }]);
    expect(pending()).toBe(0);
  });
});

describe('diario al terminar', () => {
  const done = () => {
    const exit = vi.fn();
    render(<SessionDone sessions={[]} onExit={exit} data={{ todo: TODO, totalVolume: 480, totalSets: 1, totalReps: 8, durationSeconds: 60, prs: [] }} />);
    return exit;
  };
  it('responder ahora', async () => {
    addDiaryTodo(TODO);
    done();
    click('Responder ahora');
    click('Fácil');
    click('Guardar diario');
    await screen.findByText(/Diario guardado en tu cuenta/);
    expect(saved()).toEqual({ dureza: 'facil' });
    expect(loadDiaryTodos()).toEqual([]);
  });
  it('sin red: queda en el móvil y va dentro del entreno que falta por subir', async () => {
    resetDb();
    db.offline = true;
    queuePendingSession(DONE);
    done();
    screen.getByText(/subiendo/);
    click('Responder ahora');
    click('Fácil');
    click('Guardar diario');
    await screen.findByText(/en el móvil \(se subirá solo\)/);
    expect(JSON.parse(localStorage.getItem('iron_log_pending_sessions'))[0].checkin).toEqual({ dureza: 'facil' });
  });
  it('sin conexión lo dice y no se queda en «subiendo…»; al subir, también', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    queuePendingSession(DONE);
    done();
    screen.getByText('Guardado en el móvil. Se subirá solo cuando haya conexión.');
    online.mockReturnValue(true);
    act(() => { window.dispatchEvent(new Event('online')); });
    screen.getByText(/subiendo/);
    localStorage.removeItem('iron_log_pending_sessions');
    await screen.findByText('✓ Guardado en tu cuenta', {}, { timeout: 2500 });
    online.mockRestore();
  });
  it('sin entrenador: el comentario del entreno, que se rehace con el diario guardado', async () => {
    addDiaryTodo(TODO);
    const commentOf = s => ({ title: s.checkin ? 'Con diario' : 'Sin diario', body: 'Texto.' });
    render(<SessionDone sessions={[]} onExit={() => {}} commentOf={commentOf} data={{ filtered: DONE, todo: TODO, totalVolume: 480, totalSets: 1, totalReps: 8, durationSeconds: 60, prs: [] }} />);
    screen.getByText('Sin diario');
    expect(document.body.textContent).not.toMatch(/entrenador|contarle/);
    click('Responder ahora');
    expect(document.body.textContent).not.toMatch(/entrenador|contarle/);
    click('Fácil');
    click('Guardar diario');
    await screen.findByText('Con diario');
  });
  it('más tarde: sigue pendiente', () => {
    addDiaryTodo(TODO);
    const exit = done();
    click('Más tarde');
    expect(exit).toHaveBeenCalled();
    expect(loadDiaryTodos()).toHaveLength(1);
  });
});
