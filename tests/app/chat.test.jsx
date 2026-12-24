import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { CoachCard, useCoachMessages } from '../../src/components/Coach';
import { CoachView, useCoachChat } from '../../src/components/CoachChat';
import { LOCAL_COPIES } from '../../src/adapters/storage';
import { db, resetDb, supabase, USER } from '../fakes/supabase';

vi.mock('@capacitor/core', () => import('../fakes/capacitor'));
vi.mock('../../src/adapters/supabase', () => import('../fakes/supabase'));

const minutesAgo = (n) => new Date(Date.now() - n * 60000).toISOString();
const comment = (over) => ({ kind: 'session', title: 'Buen Push', body: 'Subes en press.', status: null, read_at: '2026-01-01', created_at: minutesAgo(600), ref_date: '2026-01-05', proposal_ref: null, response_note: null, responded_at: null, applied_note: null, ...over });
const talk = (over) => ({ question: '¿Qué hago hoy?', answer: null, note: null, status: 'waiting', created_at: minutesAgo(1), asked_at: minutesAgo(1), read_at: null, ...over });
const answered = (over) => talk({ status: 'answered', answer: 'Haz **Pull**.', read_at: '2026-01-01', ...over });
let toast, opened;

function Screen({ start = 'chat', card }) {
  const coach = useCoachMessages();
  const chat = useCoachChat(coach.refresh);
  return card
    ? <CoachCard messages={coach.messages} chat={chat.chat} onOpen={opened} />
    : <CoachView {...coach} chat={chat} start={start} data={{}} showToast={toast} onBack={() => {}} />;
}
const settle = () => act(async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); });
async function open({ messages = [comment()], chat = [], ...props } = {}) {
  resetDb({ coach_messages: messages, coach_chat: chat });
  localStorage.clear();
  const v = render(<Screen {...props} />);
  await settle();
  return v;
}
const field = () => screen.queryByLabelText('Mensaje para tu entrenador');
const write = (value) => fireEvent.change(field(), { target: { value } });
const click = async (name) => { fireEvent.click(screen.getByRole('button', { name })); await settle(); };
const rows = () => db.tables.coach_chat;
const reply = (i, over) => Object.assign(rows()[i], { status: 'answered', answer: 'Haz **Pull**.', ...over });
const later = async (ms) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };

beforeEach(() => {
  toast = vi.fn();
  opened = vi.fn();
  vi.useFakeTimers({ now: Date.now() });
  return () => vi.useRealTimers();
});

describe('preguntar', () => {
  it('se envía, se ve que piensa y la respuesta llega sola', async () => {
    await open();
    write('  ¿Qué hago hoy?  ');
    await click('Enviar');
    expect(rows()[0]).toMatchObject({ user_id: USER.id, question: '¿Qué hago hoy?' });
    expect(field().value).toBe('');
    screen.getByText('¿Qué hago hoy?');
    screen.getByText('Mirando tus entrenos…');
    reply(0);
    await later(3100);
    expect(screen.queryByText('Mirando tus entrenos…')).toBeNull();
    expect(screen.getByText('Pull').tagName).toBe('STRONG');
    expect(rows()[0].read_at).toBeTruthy();
  });

  it('vacío no se envía', async () => {
    await open();
    write('   ');
    expect(screen.getByRole('button', { name: 'Enviar' }).disabled).toBe(true);
  });

  it('sin red avisa y no pierde lo escrito', async () => {
    await open();
    db.offline = true;
    write('¿Qué hago hoy?');
    await click('Enviar');
    expect(toast).toHaveBeenCalledWith(expect.stringContaining('No se pudo enviar'));
    expect(field().value).toBe('¿Qué hago hoy?');
  });

  it('una lectura que empezó antes de enviar no borra la pregunta', async () => {
    await open({ chat: [talk({ question: 'Otra' })] });
    let arrive;
    const { from } = supabase;
    supabase.from = (name) => {
      supabase.from = from;
      const q = from(name);
      const read = q.then;
      q.then = (ok, ko) => read(rows => new Promise(go => { arrive = () => go(rows); }).then(ok), ko);
      return q;
    };
    await later(3100); // empieza a leer y tarda
    write('¿Qué hago hoy?');
    await click('Enviar');
    arrive();
    await settle();
    screen.getByText('Otra');
    screen.getByText('¿Qué hago hoy?');
  });

  it('si falla o tarda demasiado, se puede reintentar', async () => {
    for (const bad of [{ status: 'failed' }, { asked_at: minutesAgo(10) }]) {
      const v = await open({ chat: [talk(bad)] });
      await click('Reintentar');
      expect(rows()[0].status).toBe('waiting');
      expect(Date.now() - Date.parse(rows()[0].asked_at)).toBeLessThan(2000);
      screen.getByText('Mirando tus entrenos…');
      v.unmount();
    }
  });
});

describe('lo que recuerda', () => {
  it('lo dice y se puede borrar', async () => {
    await open({ chat: [answered({ note: 'El viernes descansa por festivo.' })] });
    expect(document.querySelector('.chat-saved').textContent).toContain('El viernes descansa por festivo.');
    await click('Borrar');
    expect(rows()[0].note).toBeNull();
    expect(document.querySelector('.chat-saved')).toBeNull();
    screen.getByText('Pull');
  });
  it('sin red no se borra y avisa', async () => {
    await open({ chat: [answered({ note: 'Algo.' })] });
    db.offline = true;
    await click('Borrar');
    expect(document.querySelector('.chat-saved')).not.toBeNull();
    expect(toast).toHaveBeenCalledWith(expect.stringContaining('No se pudo borrar'));
  });
});

describe('propuestas', () => {
  it('llega con la respuesta y se acepta ahí mismo', async () => {
    await open({ chat: [talk({ id: 7 })] });
    db.tables.coach_messages.push(comment({ id: 50, user_id: USER.id, kind: 'proposal', title: 'Dos series', body: 'Una menos.', status: 'pending', proposal_ref: 'chat-7', created_at: minutesAgo(0) }));
    reply(0);
    await later(3100);
    expect(document.querySelectorAll('.is-proposal')).toHaveLength(1);
    await click('Aceptar');
    expect(db.tables.coach_messages.find(m => m.id === 50).status).toBe('accepted');
  });
});

describe('la pantalla', () => {
  it('la primera vez da ideas, que se escriben pero no se envían solas', async () => {
    await open();
    await click('¿Qué me recomiendas hacer hoy?');
    expect(field().value).toBe('¿Qué me recomiendas hacer hoy?');
    expect(rows()).toEqual([]);
  });
  it('con conversación ya no salen las ideas', async () => {
    await open({ chat: [answered()] });
    expect(screen.queryByText('¿Qué tienes en la cabeza?')).toBeNull();
  });
  it('sin chat en la base de datos, se leen los mensajes y no hay dónde escribir', async () => {
    resetDb({ coach_messages: [comment()] });
    localStorage.clear();
    db.fail = (table) => table === 'coach_chat' && { code: 'PGRST205', message: 'no existe' };
    render(<Screen start="read" />);
    await settle();
    screen.getByText('Buen Push');
    expect(field()).toBeNull();
    expect(screen.queryByText('¿Qué tienes en la cabeza?')).toBeNull();
  });
  it('sin red sale lo último guardado, que se borra al cambiar de cuenta', async () => {
    const v = await open({ chat: [answered()] });
    v.unmount();
    expect(LOCAL_COPIES.some(k => localStorage.getItem(k)?.includes('¿Qué hago hoy?'))).toBe(true);
    db.offline = true;
    render(<Screen />);
    await settle();
    screen.getByText('¿Qué hago hoy?');
  });
});

describe('la tarjeta de Inicio', () => {
  const ask = () => document.querySelector('.coach-ask');
  it('invita a preguntar y abre el chat para escribir', async () => {
    await open({ card: true });
    expect(ask().textContent).toBe('Pregúntame lo que quieras');
    fireEvent.click(ask());
    expect(opened).toHaveBeenCalledWith('ask');
  });
  it('dice si está pensando y si ya ha contestado', async () => {
    await open({ card: true, chat: [talk()] });
    expect(ask().textContent).toBe('Mirando tus entrenos…');
    reply(0);
    await later(3100);
    expect(ask().textContent).toBe('Te ha contestado');
    fireEvent.click(ask());
    expect(opened).toHaveBeenCalledWith('chat');
  });
  it('sin chat en la base de datos no sale el campo', async () => {
    resetDb({ coach_messages: [comment()] });
    localStorage.clear();
    db.fail = (table) => table === 'coach_chat' && { code: '42P01', message: 'no existe' };
    render(<Screen card />);
    await settle();
    expect(ask()).toBeNull();
  });
});
