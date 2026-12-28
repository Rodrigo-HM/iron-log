import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CoachCard, useCoachMessages } from '../../src/components/Coach';
import { CoachView } from '../../src/components/CoachChat';
import { deloadWeek } from '../../src/domain/deload';
import { db, resetDb } from '../fakes/supabase';
import { isoDaysAgo, ROUTINE, same, session } from '../fakes/training';

vi.mock('@capacitor/core', () => import('../fakes/capacitor'));
vi.mock('../../src/adapters/supabase', () => import('../fakes/supabase'));

const msg = (over) => ({ kind: 'info', title: 'Hola', body: 'Texto.', status: null, read_at: '2026-01-01', created_at: '2026-01-05T08:00:00Z', ref_date: null, proposal_ref: null, response_note: null, responded_at: null, applied_note: null, ...over });
const PROPOSAL = msg({ kind: 'proposal', title: 'Subir el descanso', status: 'pending', proposal_ref: 'x-1' });
const NO_CHAT = { chat: null };
let toast, card;

function Screen() {
  const coach = useCoachMessages();
  if (card) return <CoachCard messages={coach.messages} chat={null} onOpen={card} />;
  return coach.messages.length || db.empty ? <CoachView {...coach} chat={NO_CHAT} start="read" data={{ sessions: SESSIONS, routine: ROUTINE, bodyWeight: 80 }} showToast={toast} onBack={() => {}} /> : null;
}
const SESSIONS = [session(isoDaysAgo(3), 0, { 'Press inclinado': same(3, 60, 9, 'hard') })];
const open = async (...messages) => { resetDb({ coach_messages: messages }); localStorage.clear(); const v = render(<Screen />); await act(async () => {}); return v; };
const click = async (name) => act(async () => { fireEvent.click(screen.getByRole('button', { name })); });
const row = (i = 0) => db.tables.coach_messages[i];
const status = () => document.querySelector('.coach-status').textContent;
beforeEach(() => { toast = vi.fn(); card = null; db.empty = false; });

describe('propuestas', () => {
  it('aceptar con un comentario lo guarda y lo deja dicho', async () => {
    await open(PROPOSAL);
    screen.getByText('Pendiente de tu respuesta');
    fireEvent.change(screen.getByPlaceholderText(/Comentario/), { target: { value: '  mejor 90 s ' } });
    await click('Aceptar');
    expect(row()).toMatchObject({ status: 'accepted', response_note: 'mejor 90 s' });
    expect(status()).toContain('Aceptada');
    expect(toast).toHaveBeenCalledWith(expect.stringContaining('Aceptada'));
  });

  it('se puede cambiar de idea', async () => {
    await open(PROPOSAL);
    await click('Aceptar');
    expect(screen.queryByRole('button', { name: 'Rechazar' })).toBeNull(); // contestada: ya no se piden cuentas
    await click('Cambiar mi respuesta');
    await click('Rechazar');
    expect(row().status).toBe('rejected');
    expect(status()).toBe('Rechazada');
    await click('Cambiar mi respuesta');
    await click('Aceptar');
    expect(row().status).toBe('accepted');
  });

  it('aceptar es el botón principal', async () => {
    await open(PROPOSAL);
    expect(screen.getByRole('button', { name: 'Aceptar' }).className).toBe('primary-btn');
    expect(screen.getByRole('button', { name: 'Rechazar' }).className).toBe('secondary-btn');
  });

  it('una descarga aceptada vale en el acto y también sin red', async () => {
    await open({ ...PROPOSAL, proposal_ref: `descarga-${isoDaysAgo(0)}` });
    await click('Aceptar');
    expect(deloadWeek(JSON.parse(localStorage.getItem('iron_log_coach_messages')))).not.toBeNull();
  });

  it('sin red avisa y sigue pendiente', async () => {
    await open(PROPOSAL);
    db.offline = true;
    await click('Aceptar');
    expect(toast).toHaveBeenCalledWith(expect.stringContaining('No se pudo guardar'));
    expect(status()).toBe('Pendiente de tu respuesta');
    expect(screen.getByRole('button', { name: 'Aceptar' }).disabled).toBe(false);
  });

  it('ya aplicada o caducada: dice qué se hizo y no se puede tocar', async () => {
    for (const s of ['applied', 'expired']) {
      const v = await open({ ...PROPOSAL, status: s, applied_note: 'Descanso a 90 s.' });
      expect(document.querySelector('.coach-applied').textContent).toBe('Descanso a 90 s.');
      expect(screen.queryByRole('button', { name: 'Aceptar' })).toBeNull();
      v.unmount();
    }
  });
});

describe('mensajes', () => {
  it('al abrirlos quedan leídos', async () => {
    await open(msg({ read_at: null }), msg({ title: 'Otro', read_at: null, created_at: '2026-01-04' }));
    await waitFor(() => expect(db.tables.coach_messages.every(m => m.read_at)).toBe(true));
    await waitFor(() => expect(document.querySelectorAll('.coach-dot')).toHaveLength(0));
  });

  it('como en un chat: el último abajo y abierto; los demás, plegados', async () => {
    await open(msg({ title: 'Nuevo', created_at: '2026-01-06' }), msg({ title: 'Viejo', body: '### Press\n60×8 @9 · 60×7 @10\n- **Sube** el descanso' }));
    const items = [...document.querySelectorAll('.coach-msg-toggle')];
    expect(items.map(b => b.getAttribute('aria-expanded'))).toEqual(['false', 'true']);
    expect(items.map(b => b.querySelector('.coach-msg-title').textContent)).toEqual(['Viejo', 'Nuevo']);
    expect(document.body.textContent).not.toContain('Sube el descanso');
    fireEvent.click(items[0]);
    expect(items[0].getAttribute('aria-expanded')).toBe('true');
    expect(document.body.textContent).toContain('Sube el descanso');
  });

  it('las series salen como fichas con su esfuerzo; el resto, como texto', async () => {
    await open(msg({ kind: 'session', body: 'Buen día.\n\n### Press\n60×8 @9 · 57,5×7 @10 · 57,5×6 @fallo\n- Descansa más\n\nBase: consenso' }));
    expect([...document.querySelectorAll('.coach-set')].map(s => [s.className, s.textContent])).toEqual([
      ['coach-set effort-hard', '860 kgJusto'], ['coach-set effort-limit', '757,5 kgAl límite'], ['coach-set effort-fail', '657,5 kgFallo'],
    ]);
    expect(document.querySelector('.coach-finding-title').textContent).toBe('Press');
    expect(document.querySelector('.coach-base').textContent).toBe('Base: consenso');
  });

  it('el informe semanal lleva los gráficos entre el primer apartado y los demás', async () => {
    await open(msg({ kind: 'weekly', ref_date: isoDaysAgo(0), body: 'Semáforo: verde · vas bien\n**Resumen.** has entrenado.\n**Qué mirar.** el press.' }));
    expect([...document.querySelectorAll('.coach-finding-title')].map(t => t.textContent)).toEqual(['Resumen', 'Qué mirar']);
    expect(document.body.textContent).toContain('Has entrenado.');
    expect(document.body.textContent).toContain('vas bien');
  });

  it('el informe que sale antes del lunes lleva el día en que se escribió, no el lunes que cierra la semana', async () => {
    await open(msg({ kind: 'weekly', ref_date: '2026-01-12', created_at: '2026-01-09T19:00:00Z', body: '**Resumen.** has entrenado.' }));
    expect(document.querySelector('.coach-msg-meta').textContent).toMatch(/9 ene/);
  });

  it('sin red salen los últimos guardados', async () => {
    const v = await open(msg({ title: 'Guardado' }));
    v.unmount();
    db.offline = true;
    render(<Screen />);
    await act(async () => {});
    screen.getByText('Guardado');
  });

  it('sin mensajes lo explica', async () => {
    db.empty = true;
    await open();
    screen.getByText(/Aún no hay mensajes/);
  });
});

describe('tarjeta de Inicio', () => {
  it('cuenta los nuevos y las propuestas pendientes, y abre la pantalla', async () => {
    card = vi.fn();
    await open(msg({ title: 'Último', read_at: null, created_at: '2026-01-09' }), PROPOSAL, { ...PROPOSAL, read_at: null });
    const b = document.querySelector('.coach-card');
    expect(b.textContent).toContain('2 nuevos');
    expect(b.textContent).toContain('2 propuestas esperan');
    expect(b.querySelector('.coach-msg-title').textContent).toBe('Último');
    fireEvent.click(screen.getByRole('button', { name: /Leer y responder/ }));
    expect(card).toHaveBeenCalledWith('read');
  });
  it('enseña la primera frase y el primer consejo del último', async () => {
    card = vi.fn();
    await open(msg({ kind: 'session', body: 'Buen día.\n\n### Press\n60×8 @9 · 60×7 @10\nPara antes.' }));
    const b = document.querySelector('.coach-card');
    expect(b.textContent).toMatch(/Buen día\..*Press.*Para antes\./);
    expect(b.textContent).not.toMatch(/60×8/);
  });
  it('sin mensajes no sale', async () => { card = vi.fn(); await open(); expect(document.querySelector('.coach-card')).toBeNull(); });
});
